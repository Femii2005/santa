import {createServer} from 'node:http'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {configuredChain} from './src/chain.mjs'
import {wallet} from './src/core.mjs'
import {ledger,createEngine} from './src/engine.mjs'
import {handler} from './src/api.mjs'
import {RESERVE} from './src/config.mjs'
import {assets} from './dist/assets.mjs'
const env=process.env, check=process.argv.includes('--check')
const mint=env.SANTA_MINT||null, signer=wallet(env.BOT_SECRET),bot=signer?.publicKey.toBase58()??null
const dev=env.EXPECTED_DEV||null
const rules=env.RULES_URL||null,live=!check&&env.PAYOUTS==='enabled'
if(rules)assert(new URL(rules).protocol==='https:')
const rpc=configuredChain(env,mint,signer)
if(check){
  await rpc.mainnet()
  console.log('Solana mainnet verified. Bot',bot??'not generated')
  if(mint){
    const snapshot=await rpc.snapshot(!!bot)
    if(snapshot.verifiedDev) console.log('Pump.fun split verified. 80% bot',bot,'20% dev',snapshot.verifiedDev)
    else console.log('Split unverified. Bot wallet missing.')
    console.log('Holder scan verified at slot',snapshot.snapshotSlot,'Eligible:',snapshot.accounts.length)
  }else console.log('Pump mint not provided. Holder scan and split verification pending.')
  if(bot) console.log('Bot balance (lamports):',await rpc.balance())
  process.exit(0)
}
if(live){
  assert(mint && bot && dev && rules && env.DATA_DIR && (env.HELIUS_API_KEY||env.SOLANA_RPC_URL) && env.EXPECTED_BOT===bot,
    'Set the mint, EXPECTED_DEV, pinned bot, rules URL, persistent disk, and mainnet RPC before enabling.')
  await rpc.inspect()
  assert(await rpc.balance()>=RESERVE-1000000,'Fund the bot fee reserve first')
}
const dir=resolve(env.DATA_DIR||'./.data')
mkdirSync(dir,{recursive:true,mode:0o700})
const db=ledger(resolve(dir,'santa.sqlite'),{bot,mint,dev:live?dev:null})
const engine=createEngine({db,rpc,bot,mint,dev,live,rules})
const serve=handler(assets,engine,env.X_HANDLE)
const server=createServer(async(req,res)=>{
  try{
    const response=await serve(new Request('http://localhost'+req.url,{method:req.method}))
    res.writeHead(response.status,Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  }catch{res.writeHead(500);res.end('Unavailable')}
})
server.listen(Number(env.PORT??3000),env.HOST||'0.0.0.0',()=>console.log('Santa · mainnet ·',live?'enabled':'paused','· bot',bot??'not generated'))
await engine.tick()
setInterval(()=>engine.tick(),5000)
