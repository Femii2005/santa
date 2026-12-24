import {Connection, PublicKey, Transaction, VersionedTransaction, SystemProgram} from '@solana/web3.js'
import {TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID,NATIVE_MINT,unpackMint} from '@solana/spl-token'
import {createRequire} from 'node:module'
import {MAINNET,PUBLIC_RPC} from './config.mjs'
import {holders,checkShares,pot} from './core.mjs'
import bs58 from 'bs58'
import assert from 'node:assert/strict'
const pump=createRequire(import.meta.url)('@pump-fun/pump-sdk')
const {PUMP_SDK,OnlinePumpSdk,bondingCurvePda,feeSharingConfigPda,PUMP_PROGRAM_ID,PUMP_FEE_PROGRAM_ID,PUMP_AMM_PROGRAM_ID}=pump
const HELIUS_MAINNET='https://mainnet.helius-rpc.com/'
export function configuredChain(env,mint,signer){
  const key=env.HELIUS_API_KEY
  if(key){
    assert(!env.SOLANA_RPC_URL,'Configure only one of HELIUS_API_KEY and SOLANA_RPC_URL')
    assert(/^[A-Za-z0-9._-]+$/.test(key),'HELIUS_API_KEY should contain only the key')
    return chain(HELIUS_MAINNET,mint,signer,key,env.EXPECTED_DEV)
  }
  return chain(env.SOLANA_RPC_URL||PUBLIC_RPC,mint,signer,undefined,env.EXPECTED_DEV)
}
export function chain(endpoint,mintString,signer,heliusKey,dev){
  if(heliusKey)assert(endpoint===HELIUS_MAINNET,'Helius keys must only be sent to Helius mainnet')
  if(new URL(endpoint).protocol!=='https:') throw Error('HTTPS RPC required')
  const rpc=new Connection(endpoint,{commitment:'finalized',disableRetryOnRateLimit:true,
    httpHeaders:heliusKey?{'X-Api-Key':heliusKey}:undefined,
    fetch:(url,opts)=>fetch(url,{...opts,signal:AbortSignal.timeout(30000),redirect:'error'})})
  const sdk=new OnlinePumpSdk(rpc)
  const mint=mintString?new PublicKey(mintString):null
  const payer=signer?.publicKey
  const mainnet=async()=>{assert.equal(await rpc.getGenesisHash(),MAINNET,'Wrong chain')}
  async function inspect(requireShares=true){
    await mainnet()
    const configKey=feeSharingConfigPda(mint)
    const {context,value:[info,curveInfo,shareInfo]}=await rpc.getMultipleAccountsInfoAndContext([mint,bondingCurvePda(mint),configKey])
    assert(info && [TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID].some(p=>p.equals(info.owner)),'Mint not found')
    const decoded=unpackMint(mint,info,info.owner)
    assert(decoded.isInitialized && curveInfo?.owner.equals(PUMP_PROGRAM_ID),'Not a Pump mint')
    const curve=PUMP_SDK.decodeBondingCurve(curveInfo)
    assert(!curve.quoteMint || curve.quoteMint.equals(PublicKey.default) || curve.quoteMint.equals(NATIVE_MINT),'SOL quote required')
    if(requireShares){
      assert(payer && shareInfo?.owner.equals(PUMP_FEE_PROGRAM_ID) && curve.creator.equals(configKey),'Pump sharing not active')
      checkShares(PUMP_SDK.decodeSharingConfig(shareInfo),mintString,payer.toBase58(),dev)
    }
    return {program:info.owner,decoded,slot:context.slot,verifiedDev:requireShares?dev:null}
  }
  async function snapshot(requireShares=true){
    const {program,decoded,slot,verifiedDev}=await inspect(requireShares)
    const token22=program.equals(TOKEN_2022_PROGRAM_ID)
    const filters=[{memcmp:{offset:0,bytes:mintString}}]
    if(!token22) filters.push({dataSize:165})
    const {context,value}=await rpc.getProgramAccounts(program,{filters,withContext:true,commitment:'finalized',minContextSlot:slot,dataSlice:{offset:0,length:166}})
    const accounts=holders(value,mint,decoded.supply,decoded.decimals,token22)
    const t=await rpc.getBlockTime(context.slot)
    assert(t && Math.abs(Date.now()-t*1000)<90000,'Stale RPC snapshot')
    return {accounts,snapshotSlot:context.slot,decimals:decoded.decimals,verifiedDev}
  }
  async function balance(){return payer?await rpc.getBalance(payer,'finalized'):0}
  async function drawBlock(target){
    const tip=await rpc.getSlot('finalized')
    if(tip<target) return null
    const [slot]=await rpc.getBlocks(target,Math.min(tip,target+511),'finalized')
    if(!slot) return null
    const block=await rpc.getBlock(slot,{transactionDetails:'none',rewards:false,maxSupportedTransactionVersion:0,commitment:'finalized'})
    return block?{slot,blockhash:block.blockhash}:null
  }
  async function claim(){
    const {verifiedDev}=await inspect()
    const fees=await sdk.getMinimumDistributableFee(mint,payer)
    if(!fees.canDistribute) return null
    const {instructions}=await sdk.buildDistributeCreatorFeesInstructions(mint,{payer})
    assert(instructions.length && instructions.every(i=>[PUMP_PROGRAM_ID,PUMP_AMM_PROGRAM_ID].some(a=>a.equals(i.programId))))
    const last=instructions.at(-1)
    assert(last.programId.equals(PUMP_PROGRAM_ID) && last.data.equals(Buffer.from([165,114,103,0,121,206,247,81])))
    assert.deepEqual(last.keys.slice(-2).map(k=>k.pubkey.toBase58()).sort(),[payer.toBase58(),verifiedDev].sort())
    return await prepare(instructions,'claim')
  }
  async function payout(winner,amount){
    await inspect()
    const dest=new PublicKey(winner)
    assert(PublicKey.isOnCurve(dest.toBytes()) && !dest.equals(payer))
    assert(amount>0 && amount<=pot(await balance()))
    return await prepare([SystemProgram.transfer({fromPubkey:payer,toPubkey:dest,lamports:amount})],'pay')
  }
  async function prepare(instructions,kind){
    const latest=await rpc.getLatestBlockhash('confirmed')
    const tx=new Transaction({feePayer:payer,...latest}).add(...instructions)
    const fee=(await rpc.getFeeForMessage(tx.compileMessage(),'confirmed')).value
    assert(fee!==null && fee<=100000)
    tx.sign(signer)
    const sim=await rpc.simulateTransaction(VersionedTransaction.deserialize(tx.serialize()),{sigVerify:true,commitment:"confirmed"})
    assert(!sim.value.err,'Simulation failed')
    // Persist before sending. Only this exact signed message may be rebroadcast.
    return {kind,wire:tx.serialize().toString('base64'),signature:bs58.encode(tx.signature),expiry:latest.lastValidBlockHeight}
  }
  async function sendOrCheck(pending){
    await mainnet()
    const {signature,wire,expiry}=pending
    const [state]=(await rpc.getSignatureStatuses([signature],{searchTransactionHistory:true})).value
    if(state?.err) return 'failed'
    if(state?.confirmationStatus==='finalized') return 'finalized'
    if(state) return 'waiting'
    if(await rpc.getBlockHeight('finalized')>expiry) return 'unknown'
    const sig=await rpc.sendRawTransaction(Buffer.from(wire,'base64'),{maxRetries:2,skipPreflight:false,preflightCommitment:'confirmed'})
    assert.equal(sig,signature)
    return 'waiting'
  }
  return {mainnet,inspect,balance,snapshot,claim,payout,drawBlock,sendOrCheck,tip:()=>rpc.getSlot('processed'),
    rent:()=>rpc.getMinimumBalanceForRentExemption(0)}
}
