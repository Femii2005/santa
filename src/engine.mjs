import {DatabaseSync} from 'node:sqlite'
import {initialState,INTERVAL,RESERVE} from './config.mjs'
import {choose,pot} from './core.mjs'
import assert from 'node:assert/strict'
export function ledger(path,identity) {
  const db=new DatabaseSync(path)
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS locks (name TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS draws (round INTEGER PRIMARY KEY, phase TEXT NOT NULL, body TEXT NOT NULL);`)
  function pin(key,value){
    if(!value)return
    db.prepare('INSERT OR IGNORE INTO locks(name,value) VALUES (?,?)').run(key,value)
    assert.equal(db.prepare('SELECT value FROM locks WHERE name=?').get(key).value,value,'Stored wallet or mint changed')
  }
  pin('bot',identity.bot)
  pin('mint',identity.mint)
  pin('dev',identity.dev)
  const parse=x=>x?JSON.parse(x.body):null
  let history
  const historyRows=()=>history??=db.prepare(`SELECT round,
      json_extract(body,'$.winner') AS winner,json_extract(body,'$.amount') AS amount,
      json_extract(body,'$.signature') AS signature,json_array_length(body,'$.accounts') AS count
      FROM draws WHERE phase='paid' ORDER BY round DESC LIMIT 100`).all()
  function save(r,previous){
    history=null
    const update=previous?db.prepare('UPDATE draws SET phase=?,body=? WHERE round=? AND phase=?').run(r.phase,JSON.stringify(r),r.round,previous):
      db.prepare('INSERT OR IGNORE INTO draws(round,phase,body) VALUES (?,?,?)').run(r.round,r.phase,JSON.stringify(r))
    assert.equal(update.changes,1,'Draw already advanced')
  }
  return {save,latest:()=>parse(db.prepare('SELECT body FROM draws ORDER BY round DESC LIMIT 1').get()),
    get:id=>parse(db.prepare('SELECT body FROM draws WHERE round=?').get(id)),
    paid:historyRows,
    total:()=>db.prepare("SELECT COALESCE(SUM(json_extract(body,'$.amount')),0) AS total FROM draws WHERE phase='paid'").get().total,
    close:()=>db.close()}
}
export function createEngine({db,rpc,bot,mint,dev,live,rules,clock=Date.now}){
  let cache=null, verified=false, lastSuccess=0, available=0, lastSnapshot=null, health='starting'
  let nextRun=(Math.floor(clock()/INTERVAL)+1)*INTERVAL
  let running=false, lastRefresh=-Infinity
  function state(){
    if(cache && clock()-cache.updated<2000) return cache
    const r=db.latest(), stale=clock()-lastSuccess>90000
    const status=health==='error'||health==='review'?health:!mint?'prelaunch':!live?'paused':stale?'error':health
    const snapshot=lastSnapshot??r
    return cache={...initialState(),bot,mint,rules,mainnet:verified&&!stale,prize:available,updated:clock(),
      creator:verified&&!stale&&health!=='error' ? lastSnapshot?.verifiedDev??null : null,
      snapshot:snapshot?.snapshotSlot??null,eligible:snapshot?.accounts.length??null,
      next:status==='active'?nextRun:null,status,
      draw:r && !['paid','empty','unfunded'].includes(r.phase)?{round:r.round,phase:r.phase,snapshotSlot:r.snapshotSlot,target:r.target}:null,
      history:db.paid(),gifted:String(db.total())}
  }
  function proof(round){
    const r=db.get(round)
    if(!r)return null
    const {pending,...proof}=r
    return proof
  }
  function check(key){
    const snap=lastSnapshot??db.latest()
    return {eligible:snap?snap.accounts.includes(key):null,slot:snap?.snapshotSlot??null}
  }
  function move(r,phase,fields={}){
    db.save({...r,phase,...fields},r.phase)
  }
  async function processRound(r){
    if(r.phase==='review'){health='review';return}
    health='drawing'
    if(r.pending){
      const result=await rpc.sendOrCheck(r.pending)
      if(result==='waiting')return
      if(result!=='finalized'){move(r,'review',{issue:result});health='review';return}
      if(r.pending.kind==='claim'){
        move(r,'picking',{pending:null,claimSignature:r.pending.signature})
      }else{
        move(r,'paid',{pending:null,signature:r.pending.signature})
        available=0
        health='active'
      }
      return
    }
    if(r.phase==='checking'){
      const pending=await rpc.claim()
      move(r,pending?'claiming':'picking',{pending})
      return
    }
    if(r.phase==='picking'){
      const block=await rpc.drawBlock(r.target)
      if(!block)return
      const result=choose(r,block.slot,block.blockhash)
      const amount=pot(await rpc.balance())
      available=amount
      if(!amount){move(r,'unfunded');health='active';return}
      if(result.winner===bot){move(r,'review',{...result,issue:'self-transfer'});health='review';return}
      move(r,'selected',{...result,amount})
      return
    }
    if(r.phase==='selected'){
      const pending=await rpc.payout(r.winner,r.amount)
      move(r,'sending',{pending})
    }
  }
  async function tick(){
    if(running)return
    running=true
    try {
      const now=clock(), r=db.latest()
      const outstanding=r&&!['paid','unfunded','empty'].includes(r.phase)
      if(live && outstanding){
        await processRound(r)
      }else if(live && now>=nextRun){
        const round=Math.floor(now/INTERVAL)*INTERVAL
        nextRun=round+INTERVAL
        if((r && r.round>=round) || now-round>30000)return
        const snap=await rpc.snapshot()
        lastSnapshot=snap
        const target=await rpc.tip()+40
        assert(target>snap.snapshotSlot+40 && clock()-round<60000,'Snapshot timing out of bounds')
        const phase=snap.accounts.length?'checking':'empty'
        db.save({round,mint,bot,...snap,target,phase})
        health=phase==='empty'?'active':'drawing'
      }else if(now-lastRefresh>=45000){
        lastRefresh=now
        verified=false
        await rpc.mainnet()
        if(mint && (!lastSnapshot||!live)) lastSnapshot=await rpc.snapshot(live||!!(dev&&bot))
        if(bot){
          const balance=await rpc.balance()
          available=pot(balance)
          if(live)assert(balance>=RESERVE-1000000,'Top up fee reserve')
        }
        health=live?'active':'paused'
      }else return
      lastSuccess=clock()
      verified=true
    } catch(e) {
      health='error'
      // SDK errors can contain full provider URLs. Never emit them or raw transactions.
      console.error('Santa cycle held',e.name,e.code??'',new Date(clock()).toISOString())
    } finally {cache=null;running=false}
  }
  return {tick,state,proof,check}
}
