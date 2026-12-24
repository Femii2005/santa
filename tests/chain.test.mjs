import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {Keypair,PublicKey,SystemInstruction,Transaction} from '@solana/web3.js'
import {TOKEN_2022_PROGRAM_ID} from '@solana/spl-token'
import {chain,configuredChain} from '../src/chain.mjs'
import {MAINNET,RESERVE} from '../src/config.mjs'
const {PUMP_SDK,PUMP_FEE_PROGRAM_ID,PUMP_PROGRAM_ID,feeSharingConfigPda}=createRequire(import.meta.url)('@pump-fun/pump-sdk')
test('Helius key only goes to the mainnet header, with redirects disabled', async()=>{
 const original=global.fetch
 const key='test-only-santa'
 try{
  global.fetch=async(url,options)=>{
   assert.equal(String(url),'https://mainnet.helius-rpc.com/')
   assert.equal(new Headers(options.headers).get('x-api-key'),key)
   assert.equal(options.redirect,'error')
   assert(!options.body.includes(key))
   return Response.json({jsonrpc:'2.0',id:JSON.parse(options.body).id,result:MAINNET})
  }
  await configuredChain({HELIUS_API_KEY:key}).mainnet()
 }finally{global.fetch=original}
})
test('Helius setup rejects conflicting providers, pasted URLs, and wrong hosts',()=>{
 assert.throws(()=>configuredChain({HELIUS_API_KEY:'test',SOLANA_RPC_URL:'https://example.invalid/'}))
 assert.throws(()=>configuredChain({HELIUS_API_KEY:'https://example.invalid/'}))
 assert.throws(()=>chain('https://example.invalid/',null,null,'test'))
})
test('SDK decodes a Token-2022 holder snapshot, checks Pump distribution and simulates one exact transfer without broadcasting',async()=>{
 const original=global.fetch
 const bot=Keypair.generate(),mint=Keypair.generate().publicKey,winner=Keypair.generate().publicKey
 const sharing=feeSharingConfigPda(mint)
 const dev=Keypair.generate().publicKey
 const cfg={bump:1,version:1,status:{active:{}},mint,admin:dev,adminRevoked:false,
   shareholders:[{address:bot.publicKey,shareBps:8000},{address:dev,shareBps:2000}]}
 const curve=Buffer.alloc(200)
 Buffer.from([23,183,248,55,96,216,172,96]).copy(curve);sharing.toBuffer().copy(curve,49)
 const mintData=Buffer.alloc(82)
 mintData.writeBigUInt64LE(100000000000n,36);mintData[44]=6;mintData[45]=1
 const token=Buffer.alloc(166)
 mint.toBuffer().copy(token);winner.toBuffer().copy(token,32);token.writeBigUInt64LE(100000000000n,64)
 token[108]=1;token[165]=2
 const account=(data,owner)=>({executable:false,owner:owner.toBase58(),lamports:10000000,data:[data.toString('base64'),'base64'],rentEpoch:0})
 const context={slot:1234}, response=value=>({context,value})
 let simulated=0
 const replies={
  getGenesisHash:()=>MAINNET,
  getMultipleAccounts:async params=>{
    const sharingState=account(await PUMP_SDK.offlinePumpFeeProgram.coder.accounts.encode('sharingConfig',cfg),PUMP_FEE_PROGRAM_ID)
    if(params[0].length===4){
      assert.equal(params[0][0],sharing.toBase58())
      return response([sharingState,null,null,account(curve,PUMP_PROGRAM_ID)])
    }
    return response([
   account(mintData,TOKEN_2022_PROGRAM_ID),account(curve,PUMP_PROGRAM_ID),
   sharingState])},
  getProgramAccounts:()=>response([{account:account(token,TOKEN_2022_PROGRAM_ID),pubkey:Keypair.generate().publicKey.toBase58()}]),
  getBlockTime:()=>Math.floor(Date.now()/1000),
  getBalance:()=>response(RESERVE+3000000),
  getLatestBlockhash:()=>response({blockhash:Keypair.generate().publicKey.toBase58(),lastValidBlockHeight:5555}),
  getFeeForMessage:()=>response(5000),
  simulateTransaction:params=>{
    if(!params[1].sigVerify){
      const data=Buffer.alloc(17)
      data.writeBigUInt64LE(1000000n,0);data.writeBigUInt64LE(3000000n,8);data[16]=1
      return response({err:null,logs:[],returnData:{programId:PUMP_PROGRAM_ID.toBase58(),data:[data.toString('base64'),'base64']}})
    }
    simulated++
    return response({err:null,logs:[]})
  }
 }
 try{
  global.fetch=async(_,opts)=>{
   const {id,method,params}=JSON.parse(opts.body)
   assert(Object.hasOwn(replies,method),'Unexpected RPC method '+method)
   return Response.json({jsonrpc:'2.0',id,result:await replies[method](params)})
  }
  const unconfigured=chain('https://example.invalid',mint.toBase58(),bot)
  await assert.rejects(unconfigured.claim(),/EXPECTED_DEV/)
  await assert.rejects(unconfigured.payout(winner.toBase58(),3000000),/EXPECTED_DEV/)
  assert.equal((await unconfigured.snapshot(false)).verifiedDev,null)
  const c=configuredChain({HELIUS_API_KEY:'fake',EXPECTED_DEV:dev.toBase58()},mint.toBase58(),bot)
  const snap=await c.snapshot()
  assert.equal(snap.verifiedDev,dev.toBase58())
  assert.deepEqual(snap.accounts,[winner.toBase58()])
  const claim=await c.claim()
  const dist=Transaction.from(Buffer.from(claim.wire,'base64'))
  assert(dist.verifySignatures());assert.equal(claim.kind,'claim')
  assert(dist.instructions.at(-1).programId.equals(PUMP_PROGRAM_ID))
  assert.deepEqual(dist.instructions.at(-1).keys.slice(-2).map(k=>k.pubkey.toBase58()),[bot.publicKey.toBase58(),dev.toBase58()])
  const pending=await c.payout(snap.accounts[0],3000000)
  const tx=Transaction.from(Buffer.from(pending.wire,'base64'))
  assert.equal(tx.instructions.length,1);assert(tx.verifySignatures())
  const data=SystemInstruction.decodeTransfer(tx.instructions[0])
  assert(data.toPubkey.equals(winner));assert.equal(data.lamports,3000000n)
  cfg.status={paused:{}}
  await assert.rejects(c.inspect(),/paused/)
  cfg.status={active:{}};cfg.shareholders[1].address=winner;cfg.admin=winner
  await assert.rejects(c.inspect(),/share mismatch/)
  await assert.rejects(c.claim(),/share mismatch/)
  await assert.rejects(c.payout(winner.toBase58(),3000000),/share mismatch/)
  assert.equal(simulated,2)
 }finally{global.fetch=original}
})
