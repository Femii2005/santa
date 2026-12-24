import {isAddress,initialState,MAINNET,PUBLIC_RPC} from './config.mjs'
import bs58 from 'bs58'
const json=(x,code=200)=>Response.json(x,{status:code,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
let checkedAt=0,found=false
async function probe(){
  if(Date.now()-checkedAt>60000){
    found=false
    for(const endpoint of [PUBLIC_RPC,'https://solana.publicnode.com','https://solana-rpc.publicnode.com']){
    try{
      const resp=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getGenesisHash'}),signal:AbortSignal.timeout(5000)})
      if(!resp.ok){console.warn('Read-only network check returned',new URL(endpoint).hostname,resp.status);continue}
      const payload=await resp.json()
      found=payload.result===MAINNET
      if(!found)console.warn('Read-only network check failed',new URL(endpoint).hostname,payload.error?.code)
      if(found)break
    }catch(e){found=false;console.warn('Read-only network check failed',new URL(endpoint).hostname,e.name)}
    }
    checkedAt=Date.now()
  }
  return {...initialState(),mainnet:found}
}
export function handler(assets,engine=null,handle=''){
  const xHandle=handle.trim().match(/^@?([A-Za-z0-9_]{1,15})$/)?.[1]??null
  return async (request,env={})=>{
    const {pathname:p}=new URL(request.url)
    if(request.method!=='GET'&&request.method!=='HEAD')return json({error:'Read only'},405)
    if(Object.hasOwn(assets,p)){
      const {type,body}=assets[p]
      return new Response(request.method==='HEAD'?null:body,{headers:{'Content-Type':type,'Cache-Control':'no-cache',
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'"}})
    }
    if(p==='/healthz') return json({ok:true})
    const key=p.match(/^\/api\/wallet\/([^/]{32,44})$/)?.[1]
    const id=p.match(/^\/api\/draw\/(\d{13})$/)?.[1]
    if(key && (!isAddress(key)||bs58.decode(key).length!==32))return json({error:'Invalid address'},400)
    if(!key&&!id&&p!=='/api/state') return json({error:'Not found'},404)
    if(engine){
      if(key)return json(engine.check(key))
      if(id){const proof=engine.proof(Number(id));return proof?json(proof):json({error:'Draw not found'},404)}
      return json({...engine.state(),xHandle})
    }
    if(env.SANTA_ORIGIN){
      const origin=new URL(env.SANTA_ORIGIN)
      if(origin.protocol!=='https:'||!origin.hostname.endsWith('.onrender.com'))return json({error:'Invalid server'},503)
      try{
        const r=await fetch(new URL(p,origin.origin),{redirect:'error',signal:AbortSignal.timeout(10000)})
        return json(await r.json(),r.status)
      }catch{return json({error:'Server unavailable'},503)}
    }
    if(key)return json({eligible:null,slot:null})
    return id?json({error:'Draw not found'},404):json(await probe())
  }
}
