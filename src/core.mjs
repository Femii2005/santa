import {createHash, hkdfSync} from 'node:crypto'
import {Keypair, PublicKey} from '@solana/web3.js'
import {MINIMUM, RESERVE, MIN_PRIZE} from './config.mjs'
import assert from 'node:assert/strict'
export const digest = str => createHash('sha256').update(str).digest('hex')
export function wallet(secret) {
  if(!secret) return null
  assert(secret.length >= 32 && secret.trim()===secret,'Invalid wallet secret')
  return Keypair.fromSeed(new Uint8Array(hkdfSync('sha256',Buffer.from(secret,'utf8'),'santa:mainnet:v1','pump-fun-payout',32)))
}
export function checkShares(config, mint, bot, dev) {
  assert(typeof dev==='string' && dev && dev!==bot && dev!==mint,'Set EXPECTED_DEV to the separate coin dev wallet')
  const address=new PublicKey(dev)
  assert(!address.equals(PublicKey.default) && PublicKey.isOnCurve(address.toBytes()),'Invalid dev wallet')
  assert(config.status?.active!=null,'Pump.fun fee sharing is paused')
  assert(config.mint.toBase58()===mint && config.shareholders.length===2, 'Unexpected fee recipients')
  const expected = new Map([[bot,8000],[dev,2000]])
  for(const {address,shareBps} of config.shareholders){
    assert.equal(expected.get(address.toBase58()),shareBps,'Pump.fun share mismatch')
    expected.delete(address.toBase58())
  }
  assert.equal(expected.size,0)
}
export function holders(rows, mint, supply, decimals, token22=false) {
  assert(Number.isInteger(decimals) && decimals>=0 && decimals<=18 && supply>0n)
  const balances = new Map(), accounts = new Set()
  let total=0n
  for (const row of rows) {
    const id=row.pubkey.toBase58(), d=row.account.data
    assert(!accounts.has(id) && d.length>=165 && d.subarray(0,32).equals(mint.toBuffer()),'Bad token account')
    accounts.add(id)
    assert(d[108]===1 || d[108]===2,'Unknown token account state')
    if(token22 && d.length>165) assert.equal(d[165],2)
    const raw=d.readBigUInt64LE(64)
    total+=raw
    const owner=new PublicKey(d.subarray(32,64))
    if(!raw || !PublicKey.isOnCurve(owner.toBytes()) || owner.equals(PublicKey.default)) continue
    const key=owner.toBase58()
    balances.set(key,(balances.get(key)??0n)+raw)
  }
  // The launch supports simple SOL-quoted Pump mints only. A truncated RPC
  // response, supply change, or unsupported withheld balance stops the draw.
  assert.equal(total,supply,'Incomplete token supply')
  const threshold=BigInt(MINIMUM)*10n**BigInt(decimals)
  return [...balances].filter(([,amount])=>amount>=threshold).map(([address])=>address).sort()
}
export function pot(balance) {
  assert(Number.isSafeInteger(balance) && balance>=0)
  return balance>=RESERVE+MIN_PRIZE ? balance-RESERVE : 0
}
export function choose(snapshot,slot,blockhash) {
  const {mint,round,accounts,target,snapshotSlot}=snapshot
  assert(accounts.length && target<=slot)
  const listHash=digest(accounts.join('\n'))
  const seed=['SANTA-v1',mint,round,snapshotSlot,listHash,target,slot,blockhash].join('|')
  const count=BigInt(accounts.length), range=1n<<256n
  for(let i=0;;i++){
    const hash=digest(seed+'|'+i), n=BigInt('0x'+hash)
    if(n<range-range%count) return {winner:accounts[Number(n%count)],slot,blockhash,hash,listHash}
  }
}
