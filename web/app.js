import {landscape} from './art.js'
import bs58 from 'bs58'
const $=q=>document.querySelector(q)
landscape($('#sky'))
const icons={
 sack:['....y....y....','....oyyyyyo...','.....ooooo....','....wwwwwww...','....oorrrro...','...oyyyyyyro..','..oyyyooyyyro.','.oyyyooyyyyyro','.oyyyoyoyyyyro','.oyyyyooyyyyro','.oyyyoyoyyyyro','.oryyyooyyyrrr','..orrrrrrrrro.','...ooooooooo..'],
 clock:['....pppppp....','..ppvvvvvvpp..','.pvvwwwwwwvvp.','.pvwwwdwwwvvp.','pvwwwwdwwwwvvp','pvwwwwdwwwwvvp','pvwwwwdwwwwvvp','pvwwwwdddwwvvp','pvwwwwwwddwvvp','pvvwwwwwwwwvvp','.pvvwwwwwwvvp.','.ppvvvvvvvvpp.','..ppvvvvvvpp..','....pppppp....'],
 users:['.....bbbb.....','....bccccb....','....bccccb....','.pp.bccccb.pp.','pvvbpccccbpvvp','pvvbpbbbbbpvvp','.pp........pp.','....bbbbbb....','.ppbccccccbpp.','pvpccccccccpvp','pvpccccccccpvp','pppbbbbbbbbppp'],
 mail:['...........rr..','.......rrrrrr..','......rwwwwr...','..bbbbrrrwrbb..','.bcccccccrcccb.','bvvvbbbbbbbbppb','bpppbbbbbbbbppb','bwwwwwwbbbbbbbb','wwwwwwwbbbbbbbb','wcccwcwpppppppp','wwwwwww.dd.....','........dd.....','......ccddcc...','....cccccccccc.']}
const colors={y:'#ffde55',r:'#ff9041',o:'#c25d2a',p:'#7751d7',v:'#c596ff',w:'#fff8eb',b:'#418aff',c:'#87dcff',d:'#263265'}
for(const node of document.querySelectorAll('[data-pixel]')){
 const img=new Image();img.alt=''
 if(node.dataset.pixel==='present')img.src='/gift.svg'
 else{
 const m=icons[node.dataset.pixel],cv=document.createElement('canvas')
 cv.width=m[0].length;cv.height=m.length
 const ctx=cv.getContext('2d')
 m.forEach((r,y)=>[...r].forEach((z,x)=>{if(colors[z]){ctx.fillStyle=colors[z];ctx.fillRect(x,y,1,1)}}))
 img.src=cv.toDataURL()
 }
 node.append(img)
}
const canvas=$('#flakes'),ctx=canvas.getContext('2d')
const dots=Array.from({length:85},()=>[Math.random(),Math.random(),Math.random()+.3])
function animate(ms){
 if(canvas.width!==canvas.clientWidth||canvas.height!==canvas.clientHeight){canvas.width=canvas.clientWidth;canvas.height=canvas.clientHeight}
 const {width:w,height:h}=canvas
 ctx.clearRect(0,0,w,h)
 for(const [a,b,s] of dots){
  const x=Math.floor(a*w+Math.sin(ms/2300+45*b)*12),y=Math.floor((b*h+ms*.018*s)%h)
  ctx.fillStyle='rgba(220,241,255,'+(s*.47)+')';ctx.fillRect(x,y,Math.ceil(s*2),Math.ceil(s*2))
 }
 requestAnimationFrame(animate)
}
if(!matchMedia('(prefers-reduced-motion:reduce)').matches)animate(0)
let state,offset=0,expanded=false,historyKey=''
const fmt=x=>Number(x)/1e9
const sol=x=>fmt(x).toLocaleString('en-US',{maximumFractionDigits:9})
const short=x=>x.slice(0,5)+'…'+x.slice(-5)
function element(tag,s,parent){const el=document.createElement(tag);el.textContent=s;parent.append(el);return el}
function link(label,href,parent){const a=element('a',label,parent);a.target='_blank';a.rel='noopener noreferrer';a.href=href;return a}
function tick(){
 const delta=state?.next?Math.max(0,Math.ceil((state.next-Date.now()-offset)/1000)):null
 $('#timer').textContent=delta===null?'--:--':String(Math.floor(delta/60)).padStart(2,'0')+':'+String(delta%60).padStart(2,'0')
}
function entries(){
 const key=expanded+JSON.stringify(state.history)
 if(key===historyKey)return
 historyKey=key
 if(!state.history.length)return
 const list=$('#list');list.replaceChildren()
 $('#all').hidden=state.history.length<=5
 $('#all').textContent=expanded?'Show less':'View all'
 for(const item of state.history.slice(0,expanded?100:5)){
   const row=element('div','',list);row.className='row'
   link(short(item.winner),'https://solscan.io/account/'+item.winner,row)
   element('strong',sol(item.amount)+' SOL',row)
   element('time',new Date(item.round).toLocaleString(),row)
   link('Receipt','https://solscan.io/tx/'+item.signature,row)
   link('Draw proof','/api/draw/'+item.round,row)
 }
}
let publicMint=null,noticeTimer
function officialLinks({mint,xHandle,status}){
 const account=$('#social'),address=$('#mint'),coin=$('#coin')
 const handle=typeof xHandle==='string' && /^[A-Za-z0-9_]{1,15}$/.test(xHandle)?xHandle:null
 account.textContent=handle?'@'+handle:'Coming soon'
 if(handle)account.href='https://x.com/'+handle
 else account.removeAttribute('href')
 // The announced address is display-only. Only the server can signal a launch.
 const configured=!!mint && status!=='prelaunch'
 const display=configured?mint:address.dataset.announcedMint
 publicMint=typeof display==='string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(display) && bs58.decode(display).length===32?display:null
 address.textContent=publicMint?short(publicMint):'Coming soon'
 address.title=publicMint||''
 $('#copyMint').hidden=!publicMint
 coin.hidden=!configured||!publicMint
 if(!coin.hidden){
   address.href='https://solscan.io/token/'+publicMint
   coin.href='https://pump.fun/coin/'+publicMint
 }else{
   address.removeAttribute('href')
   coin.removeAttribute('href')
 }
}
officialLinks({status:'prelaunch'})
$('#copyMint').onclick=async()=>{
 const mint=publicMint
 if(!mint)return
 try{
   await navigator.clipboard.writeText(mint)
   $('#copyNotice').textContent='Copied!'
   clearTimeout(noticeTimer)
   noticeTimer=setTimeout(()=>$('#copyNotice').textContent='',1800)
 }catch{
   open('Contract address')
   const field=element('input','',body)
   field.readOnly=true;field.value=mint;field.setAttribute('aria-label','Contract address')
   field.focus();field.select()
   item('Copy manually','Copy the full address selected above.')
 }
}
async function refresh(){
 try{
   const result=await fetch('/api/state',{signal:AbortSignal.timeout(12000)})
   if(!result.ok)throw Error()
   state=await result.json();offset=state.updated-Date.now()
   $('#phase').textContent=({prelaunch:'Awaiting launch',paused:'Draws paused',active:'Draws live',drawing:'Draw in progress',error:'Updates delayed',review:'Payout under review'})[state.status]||'Checking status'
   $('#phase').classList.toggle('on',state.status==='active')
   for(const [id,value] of [['#prize',state.prize],['#total',state.gifted]]){
     const el=$(id)
     el.textContent=(Number(value)/1e9).toLocaleString('en-US',{maximumFractionDigits:4})
     el.title=sol(value)+' SOL'
   }
   $('#count').textContent=state.eligible?.toLocaleString()??'—'
   officialLinks(state)
   entries();tick()
 }catch{$('#phase').textContent='Server unavailable';if(state)state.next=null;tick()}
}
refresh();setInterval(refresh,15000);setInterval(tick,1000)
$('#all').onclick=()=>{expanded=!expanded;entries()}
const modal=$('#modal'),body=$('#modalBody')
function open(title){$('#modalTitle').textContent=title;body.replaceChildren();modal.showModal()}
function item(t,p){element('h3',t,body);element('p',p,body)}
$('.close').onclick=()=>modal.close()
modal.onclick=e=>{
 const b=modal.getBoundingClientRect()
 if(e.target===modal && (e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))modal.close()
}
$('#how').onclick=()=>{
 open('How it works')
 item('Hold 100,000 $SANTA','Every five minutes, Santa checks the total across token accounts owned by each wallet. Each qualifying wallet gets one entry automatically. No sign-up or wallet connection is needed.')
 item('One wallet wins','A future finalized Solana block determines the winner from the recorded list. The draw uses the balances at the snapshot. Holding more tokens gives the same wallet one entry.')
 item('SOL arrives directly','Pump.fun splits creator fees between the prize wallet (80%) and the wallet that launched $SANTA (20%). Santa sends the available prize balance to the winner. No claim link or payment is needed.')
 element('p','If no wallet qualifies or the pool is too small, funds roll over. Tokens can lose value and prizes are never guaranteed.',body)
 link('Draw rules',state?.rules?.startsWith('https://')?state.rules:'/rules',body)
}
$('#details').onclick=()=>{
 open('Draw details')
 item('Network',state?.mainnet?'Solana mainnet verified':'Solana mainnet · connection pending')
 for(const [t,key] of [['Token mint','mint'],['Prize wallet · 80%','bot'],['Dev wallet · 20%','creator']]){
   element('h3',t,body)
   const addr=state?.[key]
   if(key==='mint' && publicMint && $('#coin').hidden){
     element('p',publicMint,body).className='announced'
     element('p','Prelaunch address · Token not live yet',body)
   }else if(addr)link(addr,'https://solscan.io/account/'+addr,body)
   else element('p','Pending setup',body)
 }
 item('Available prize','The bot keeps 0.01 SOL for fees and rent. Prizes below 0.001 SOL roll over. The pool shows funds received, excluding unclaimed fees.')
 if(state?.draw)link('Current draw snapshot','/api/draw/'+state.draw.round,body)
}
$('#lookup').onclick=()=>{
 open('Check eligibility')
 const form=element('form','',body)
 const label=element('label','Public Solana address',form)
 const input=element('input','',label)
 input.required=true;input.maxLength=44;input.autocomplete='off';input.spellcheck=false;input.placeholder='Paste your wallet address'
 const submit=element('button','Check wallet',form);submit.className='cta'
 const msg=element('p',state?.mint?'Check the latest holder snapshot. No signature required.':'$SANTA hasn’t launched yet. You can validate an address now. Holder checks start after launch.',body)
 msg.setAttribute('role','status')
 form.onsubmit=async e=>{
   e.preventDefault()
   const key=input.value.trim()
   try{if(bs58.decode(key).length!==32)throw Error()}catch{msg.textContent='Enter a valid Solana public address.';return}
   submit.disabled=true
   try{
     const r=await fetch('/api/wallet/'+key)
     if(!r.ok)throw Error()
     const data=await r.json()
     msg.textContent=data.eligible===null?'Valid address. No holder snapshot is available yet.':short(key)+(data.eligible?' qualified':' did not qualify')+' at slot '+data.slot+'. Eligibility is checked again at each draw.'
   }catch{msg.textContent='Wallet check unavailable. Try again shortly.'}
   finally{submit.disabled=false}
 }
 input.focus()
}
