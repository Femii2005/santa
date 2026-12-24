import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Keypair,PublicKey} from '@solana/web3.js'
import {MIN_PRIZE,RESERVE,INTERVAL,initialState} from '../src/config.mjs'
import {checkShares,choose,holders,pot,wallet} from '../src/core.mjs'
import {createEngine,ledger} from '../src/engine.mjs'
import {handler} from '../src/api.mjs'
import {chain} from '../src/chain.mjs'
const key=()=>Keypair.generate().publicKey
const mint=key(), bot=key(), who=key(), two=key(), units=1_000_000n
const id={bot:bot.toBase58(),mint:mint.toBase58()}
function row(owner,amount){
  const data=Buffer.alloc(165)
  mint.toBuffer().copy(data);owner.toBuffer().copy(data,32);data.writeBigUInt64LE(amount,64);data[108]=1
  return {pubkey:key(),account:{data}}
}
test('exact 100k across accounts qualifies once, one raw unit short does not',()=>{
  const rows=[row(who,20000n*units),row(who,80000n*units),row(two,100000n*units-1n)]
  assert.deepEqual(holders(rows,mint,200000n*units-1n,6),[who.toBase58()])
})
test('bad scan fails closed including duplicates or missing supply',()=>{
  const r=row(who,10n)
  assert.throws(()=>holders([r],mint,11n,6))
  assert.throws(()=>holders([r,r],mint,20n,6))
  assert.throws(()=>holders([r],key(),10n,6))
})
test('program vault counts towards supply but is not an individual wallet',()=>{
  const [vault]=PublicKey.findProgramAddressSync([mint.toBuffer()],key())
  assert.deepEqual(holders([row(vault,200000n)],mint,200000n,0),[])
})
test('winner gets full bot balance less reserve, no second 20% split',()=>{
 assert.equal(pot(RESERVE+MIN_PRIZE-1),0)
 assert.equal(pot(RESERVE+MIN_PRIZE),MIN_PRIZE)
 assert.equal(pot(RESERVE+800000000),800000000)
 assert.throws(()=>pot(-1))
})
test('only the pinned dev and bot can receive the Pump.fun split in either order',()=>{
 const shareholders=[{address:bot,shareBps:8000},{address:who,shareBps:2000}]
 const check=dev=>checkShares({mint,shareholders,status:{active:{}}},id.mint,id.bot,dev)
 const dev=who.toBase58()
 check(dev)
 shareholders.reverse();check(dev)
 for(const invalid of [null,undefined,'',id.bot,id.mint,PublicKey.default.toBase58(),two.toBase58()]){
   assert.throws(()=>check(invalid))
 }
 shareholders.push({address:two,shareBps:0});assert.throws(()=>check(dev))
 shareholders.pop();shareholders[0].shareBps=1000;shareholders[1].shareBps=9000
 assert.throws(()=>check(dev))
 shareholders[0].shareBps=2000;shareholders[1].shareBps=8000
 shareholders[0].address=bot;assert.throws(()=>check(dev))
})
test('the site only shows a dev address after the paused bot verifies the split',async()=>{
 assert.equal(initialState().creator,null)
 const r=rig(),dev=who.toBase58()
 const e=createEngine({...id,dev,db:r.db,rpc:r.rpc,live:false})
 assert.equal(e.state().creator,null)
 let verified=false
 r.rpc.snapshot=async check=>{verified=check;return {accounts:[],snapshotSlot:100,verifiedDev:check?dev:null}}
 await e.tick()
 assert.equal(verified,true)
 assert.equal(e.state().creator,dev)
 assert.equal(r.db.latest(),null)
 r.db.close()
})
test('wallet derivation stable across restarts',()=>{
 const seed='a'.repeat(64)
 assert.equal(wallet(seed).publicKey.toBase58(),wallet(seed).publicKey.toBase58())
 assert.throws(()=>wallet('bad'))
 assert.equal(wallet(null),null)
})
test('block proof is reproducible and refuses an early block',()=>{
 const s={mint:id.mint,round:1,snapshotSlot:101,target:170,accounts:[who.toBase58(),two.toBase58()].sort()}
 assert.deepEqual(choose(s,171,'block'),choose(s,171,'block'))
 assert.throws(()=>choose(s,169,'block'))
})
function rig(){
 const db=ledger(':memory:',id)
 let now=1800000000000,prepared=0,checks=[]
 const rpc={
   mainnet:async()=>{},balance:async()=>RESERVE+20000000,tip:async()=>151,
   snapshot:async()=>({accounts:[who.toBase58()],snapshotSlot:100}),
   claim:async()=>({kind:'claim',signature:'share',wire:'signed-claim'}),
   drawBlock:async target=>({slot:target,blockhash:'block'}),
   payout:async (addr,amount)=>{assert.equal(addr,who.toBase58());assert.equal(amount,20000000);prepared++;return {kind:'pay',wire:'signed',signature:'paid'}},
   sendOrCheck:async p=>{checks.push(p.signature);return 'finalized'}
 }
 const boot=(live=true)=>createEngine({...id,db,rpc,clock:()=>now,live})
 return {db,rpc,boot,checks,advance:()=>now+=INTERVAL,count:()=>prepared}
}
test('five-minute draw survives a restart, waits for finality, publishes no raw wire',async()=>{
 const r=rig();let e=r.boot();await e.tick();r.advance()
 await Promise.all([e.tick(),e.tick()])
 for(let i=0;i<4;i++)await e.tick()
 assert.equal(r.db.latest().phase,'sending')
 const round=r.db.latest().round
 assert(!JSON.stringify(e.proof(round)).includes('signed'))
 assert.equal(e.state().history.length,0)
 e=r.boot();await e.tick();await e.tick()
 assert.equal(e.state().history[0].signature,'paid')
 assert.equal(e.state().gifted,'20000000')
 assert.equal(r.count(),1);assert.deepEqual(r.checks,['share','paid'])
 r.db.close()
})
test('unknown submission never creates a replacement',async()=>{
 const r=rig(),e=r.boot();r.advance();r.rpc.sendOrCheck=async p=>p.kind==='pay'?'unknown':'finalized'
 for(let i=0;i<10;i++)await e.tick()
 r.advance();await r.boot().tick()
 assert.equal(r.db.latest().phase,'review')
 assert.equal(r.count(),1)
})
test('no wallet or no funding, no transfer',async()=>{
 for(const empty of [true,false]){
  const r=rig(),e=r.boot()
  if(empty)r.rpc.snapshot=async()=>({accounts:[],snapshotSlot:100})
  else r.rpc.balance=async()=>RESERVE
  r.advance()
  for(let i=0;i<8;i++)await e.tick()
  assert.equal(r.db.latest().phase,empty?'empty':'unfunded')
  assert.equal(r.count(),0)
 }
})
test('paused mode never pays, published API is read-only',async()=>{
 const r=rig(),e=r.boot(false)
 r.advance();await e.tick()
 assert.equal(r.db.latest(),null)
 const get=handler({},e)
 assert.equal((await get(new Request('https://example.com/api/state',{method:'POST'}))).status,405)
 assert.equal((await get(new Request('https://example.com/api/admin'))).status,404)
 const reply=await get(new Request('https://example.com/api/wallet/'+who.toBase58()))
 assert.equal((await reply.json()).eligible,true)
})
test('official X account accepts a handle only, independently of the token mint',async()=>{
 const request=new Request('https://example.com/api/state')
 const engine={state:()=>({mint:id.mint})}
 for(const [value,expected] of [[undefined,null],['@Santa_Test','Santa_Test'],['Santa_Test','Santa_Test'],['bad/path',null],['https://bad.example',null]]){
   const data=await (await handler({},engine,value)(request)).json()
   assert.deepEqual(data,{mint:id.mint,xHandle:expected})
 }
})
test('mainnet guard refuses a different genesis hash',async()=>{
 const original=global.fetch
 try{
  global.fetch=async(url,opts)=>Response.json({jsonrpc:'2.0',id:JSON.parse(opts.body).id,result:'other-network'})
  await assert.rejects(chain('https://example.com').mainnet(),/Wrong chain/)
 }finally{global.fetch=original}
})
