import './build.mjs'
for(const k of ['port','host']){
 const n=process.argv.indexOf('--'+k)
 if(n>=0)process.env[k.toUpperCase()]=process.argv[n+1]
}
process.env.PAYOUTS='paused'
await import('./server.mjs')
