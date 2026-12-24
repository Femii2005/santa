// A small pixel grid keeps the winter panorama crisp on any display.
export function landscape(canvas){
const c=canvas.getContext('2d')
let S=34523,W,H=196
const rand=()=>((S=S*16807%2147483647)/2147483647)
function rect(x,y,w,h,k){c.fillStyle=k;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
function oval(x,y,w,h,k){
  for(let i=-h;i<=h;i++){let dx=Math.round(w*Math.sqrt(1-(i/(h+.35))**2));rect(x-dx,y+i,2*dx+1,1,k)}
}
function poly(k,...p){
  const pts=[];for(let i=0;i<p.length;i+=2)pts.push([p[i],p[i+1]])
  const ys=pts.map(p=>p[1])
  for(let y=Math.min(...ys);y<=Math.max(...ys);y++){
    let xs=[]
    for(let i=0;i<pts.length;i++){
      let [x1,y1]=pts[i],[x2,y2]=pts[(i+1)%pts.length]
      if((y1<=y&&y2>y)||(y1>y&&y2<=y))xs.push(Math.round(x1+(x2-x1)*(y-y1)/(y2-y1)))
    }
    xs.sort((a,b)=>a-b)
    for(let i=0;i<xs.length-1;i+=2)rect(xs[i],y,xs[i+1]-xs[i]+1,1,k)
  }
}
function glow(x,y,r,color){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent')
 rect(x-r,y-r,r*2,r*2,g)
}
function star(x,y,l,k){rect(x-l,y,l*2+1,1,k);rect(x,y-l-1,1,l*2+3,k);if(l>=3)rect(x-1,y-1,3,3,k);rect(x,y,1,1,'#fffde0')}
const ink='#130f30',white='#fff8e8',snow='#e9f8ff',ice='#b2d2fa',shade='#7796d0',
  red='#f23939',ruby='#bf1936',dark='#811636',light='#ff6950',gold='#ffb82e',yellow='#fff386'
function gift(x,y,w,h,pal=0){
 const [body,hi,lo,rib,shine]=[[red,light,ruby,gold,yellow],['#137a77','#18ad8b','#12566d','#ffb72b','#ffe275'],['#9d4bcc','#df89fe','#552771','#ffbfcf','#ffeef8'],['#ffb32c','#ffdf76','#dc6d22','#fe4140','#ff9580'],['#3683ec','#51bfff','#174ba1',white,'#fff']][pal]
 c.save();c.translate(x,y)
 const m=Math.floor(w/2)
 rect(0,0,w,h,ink);rect(2,2,w-4,h-4,body);rect(2,3,w-6,3,hi);rect(w-7,3,5,h-5,lo);rect(2,6,w-4,2,lo)
 rect(-1,0,w+2,7,ink);rect(1,2,w-2,4,body);rect(1,2,w-2,1,hi);rect(w-6,2,5,4,lo)
 rect(m-3,2,5,h-4,rib);rect(m-3,2,2,h-4,shine);rect(m-3,6,5,1,lo)
 for(const f of [-1,1]){c.save();c.translate(m,0);c.scale(f,1);rect(2,-5,6,6,ink);rect(3,-6,4,1,ink);rect(1,-4,6,4,rib);rect(3,-5,3,1,shine);rect(4,-3,2,2,lo);c.restore()}
 rect(m-2,-3,4,4,rib);rect(m-1,-3,2,2,shine);c.restore()
}
function pine(x,y,h,col,cap,lit=false){
 c.save();c.translate(Math.round(x),Math.round(y))
 const w=Math.round(h*.3),n=lit?5:4
 rect(-2,-h/2,5,h/2,'#152041')
 for(let i=n-1;i>=0;i--){
   const wt=Math.round(w*(.34+.66*i/(n-1))),top=Math.round(-h+i*h*.153),bottom=Math.round(top+h*.31),b=Math.min(bottom,-3)
   poly(col,0,top,wt,b,wt-6,b-1,0,b+2,-wt,b)
   if(lit){
     poly('#177268',0,top,wt-3,b-5,3,b,-wt+2,b-2)
     poly('#115059',2,top+4,wt-1,b,-2,b,7,b-5,-5,b-3)
   }
   if(cap){
     poly(cap,0,top-1,wt,b-4,wt-6,b-3,wt-9,b-6,wt-12,b-3,-2,b-7,-wt+5,b-3,-wt,b-4)
     if(lit)poly('#eefbff',0,top-2,wt-2,b-7,wt-6,b-5,2,b-10,-wt+6,b-5,-wt,b-5)
   }
   if(lit){
     for(let j=-wt+3;j<=wt-3;j++){
       const q=b-4+Math.round(4*Math.sin((j+wt)/wt*1.57))
       rect(j,q,1,1,'#4c383b')
       if((j+wt)%8===4){
         const color=[gold,'#ff5251','#75eeff','#ff82d5','#ffdf58'][(Math.abs(j)+i)%5]
         rect(j-1,q,3,3,color);rect(j,q,1,2,white);glow(j,q,6,color+'80')
       }
     }
   }
 }
 if(lit){
   const Y=-h-2
   glow(0,Y,24,'#ffbb3388')
   poly('#ed8d22',0,Y-10,3,Y-3,10,Y-2,5,Y+2,6,Y+9,0,Y+6,-6,Y+9,-5,Y+2,-10,Y-2,-3,Y-3)
   poly('#ffdf4c',0,Y-10,3,Y-3,9,Y-3,4,Y+1,5,Y+7,0,Y+4,-5,Y+7,-4,Y+1,-9,Y-3,-3,Y-3)
   star(0,Y-1,3,'#fffab3')
 }
 c.restore()
}
function santa(x,y){
 c.save();c.translate(x,y)
 // Santa's left arm, waving mitten and fur cuff
 poly(ink,-24,79,-49,84,-66,59,-81,68,-67,99,-41,113,-26,104)
 poly(ruby,-27,81,-51,87,-66,62,-78,69,-64,97,-39,110,-27,100)
 poly(red,-32,84,-51,86,-64,68,-73,78,-60,97,-37,100)
 poly(light,-39,83,-53,84,-64,69,-68,73,-56,89,-45,91)
 oval(-71,57,12,14,ink);oval(-71,56,10,12,ruby);oval(-73,54,8,10,red)
 rect(-78,48,7,3,light);rect(-80,51,3,7,light)
 oval(-60,57,6,8,ink);oval(-60,57,4,6,red);rect(-64,57,5,7,red)
 poly(ink,-86,69,-61,59,-55,72,-80,83)
 poly(ice,-83,70,-62,62,-58,71,-79,80)
 poly(white,-83,70,-63,62,-61,68,-80,77)
 rect(-79,67,5,3,white)
 // Coat, belt and boots
 oval(1,112,46,41,ink);oval(1,112,43,39,ruby);oval(-5,109,34,35,red)
 oval(-22,143,22,11,ink);oval(24,143,20,11,ink)
 rect(-36,140,20,5,'#463b55');rect(22,140,15,4,'#463b55')
 oval(0,133,44,9,ink);oval(0,132,42,8,ice);oval(-4,131,36,6,white)
 rect(-7,96,12,36,ice);rect(-7,101,8,32,white)
 rect(-43,113,87,13,ink);rect(-42,113,78,4,'#43314b')
 rect(-13,110,24,18,ink);rect(-11,111,20,15,gold);rect(-11,111,19,3,yellow)
 rect(-7,115,12,7,'#423047');rect(0,117,6,2,'#fff08d')
 oval(39,99,16,23,ink);oval(39,99,14,21,ruby);oval(42,97,10,16,red)
 oval(41,112,15,9,ink);oval(41,112,13,7,ice);oval(43,110,11,5,white)
 oval(38,121,12,11,ink);oval(38,121,10,9,'#8e1630');oval(40,119,8,7,red)
 // Hair and beard, with an ice-blue edge
 function beard(k,a){
   oval(0,65,44-a,32-a,k)
   for(let f of [-1,1]){
     oval(39*f,58,8-a,12-a,k);oval(33*f,77,11-a,13-a,k)
     oval(25*f,87,12-a,12-a,k);oval(15*f,95,12-a,11-a,k)
   }
   oval(0,94,17-a,16-a,k)
 }
 beard(ink,0);beard(shade,2)
 c.save();c.translate(0,-3);beard(ice,3);c.restore()
 c.save();c.translate(-1,-6);beard(white,4);c.restore()
 oval(0,49,37,28,'#773247');oval(0,50,35,26,'#e36a48');oval(-1,53,32,21,'#ffad72')
 oval(0,51,29,16,'#ffc28a')
 for(let f of [-1,1]){
   oval(f*27,62,7,5,'#ff7154');rect(f*27-3,60,5,2,'#ff9672')
   oval(f*17,56,3,5,ink);rect(f*17-1,54,2,2,white)
   oval(f*19,47,8,3,'#ba5a45');oval(f*19,46,8,3,white)
 }
 // Smile, moustache and nose
 oval(0,77,15,11,ink);oval(0,84,7,2,'#df5059');rect(-5,82,8,1,'#ff8977')
 for(let f of [-1,1]){
   c.save();c.scale(f,1)
   poly(ice,0,67,11,62,28,71,36,67,31,78,23,80,14,79,2,74)
   poly(white,0,65,11,62,24,68,33,68,28,75,18,76,10,73,0,72)
   rect(16,68,5,2,'#fff');c.restore()
 }
 oval(0,64,10,7,'#b94440');oval(0,62,9,6,'#ff7450');rect(-5,58,7,3,'#ffc18a')
 rect(-24,86,4,2,ice);rect(-20,88,5,2,ice);rect(10,92,4,3,ice);rect(15,89,3,2,ice)
 // Floppy red hat
 poly(ink,-40,38,-36,22,-30,13,-17,5,-3,1,17,2,36,9,49,21,54,39,31,32,24,43)
 poly(ruby,-37,38,-33,22,-28,15,-14,6,2,3,17,4,34,11,46,22,51,38,32,29,21,41)
 poly(red,-36,34,-32,20,-25,13,-11,6,11,4,30,11,41,19,45,28,22,19,28,28,4,35)
 poly(light,-33,26,-26,14,-11,6,6,5,14,7,-7,9,-22,18,-26,24)
 poly(dark,20,16,31,21,39,31,26,29)
 for(const [k,r] of [[ink,0],[ice,2],[white,4]]){
   oval(51,38,12-r,12-r,k)
   for(let j=-3;j<=3;j++)oval(j*11,34+Math.floor(j*j*.54),11-r,10-r,k)
 }
 rect(-35,31,70,10,white);rect(-30,28,53,4,white)
 rect(45,34,6,4,'#fff');rect(-28,30,12,2,'#fff');rect(26,39,5,2,ice)
 c.restore()
}
function paint(){
 S=3492
 W=Math.max(290,Math.round(canvas.clientWidth/canvas.clientHeight*H))
 canvas.width=W;canvas.height=H
 const mid=Math.round(W/2),x=mid+Math.round(Math.min(W*.207,103))
 const g=c.createLinearGradient(0,0,0,H)
 g.addColorStop(0,'#0a112e');g.addColorStop(.43,'#152456');g.addColorStop(.74,'#394c97');g.addColorStop(1,'#7779ca');rect(0,0,W,H,g)
 glow(x,96,121,'#374eaa')
 for(let i=0;i<W*.6;i++){
  const ax=Math.floor(rand()*W),y=Math.floor(rand()*139)
  if(i%15===0)star(ax,y,1,'#c4daff')
  else rect(ax,y,1,1,['#869fd2','#637fbf','#edfaff'][i%3])
 }
 for(let i=0;i<3;i++){
   const color=['#2c4380','#203265','#111f48'][i],base=135+i*13
   for(let a=-6;a<W+14;a+=4){
     const top=base+Math.sin(a*.048+i*9)*6+Math.sin(a*.012)*5
     rect(a,top,5,H-top,color)
     pine(a,Math.round(top+6),Math.round(6+rand()*(i*6+10)),color)
   }
 }
 for(let i=-1;i<=1;i+=2)for(let j=0;j<5;j++){
   const a=Math.round((i<0?0:W)-i*j*13)
   pine(a,167,Math.round(65+rand()*55-j*8),'#0f1d43','#3e5799')
 }
 for(let a=0;a<W;a+=3){
   let y=147+5*Math.sin(a/27)+4*Math.cos(a/50)
   rect(a,y,3,H-y,'#7b99da');rect(a,y,3,3,'#b1d6ff')
 }
 const horizon=c.createLinearGradient(0,0,x-75,0)
 horizon.addColorStop(0,'#090f29aa');horizon.addColorStop(.55,'#0b1430f5');horizon.addColorStop(1,'#0c153100')
 rect(0,0,x-74,H,horizon)
 for(let a=0;a<W;a+=4){
   let y=157+5*Math.sin(a/34)
   rect(a,y,4,H-y,'#8eaae0');rect(a,y,4,6,'#e3f5ff')
 }
 pine(x+78,161,128,'#081a39','#96c5ef',true)
 pine(x-74,160,61,'#101d43','#516aad')
 star(x-72,36,3,'#ffe789');star(x+51,12,2,'#a0cbff');star(x-49,19,1,'#fdffff')
 oval(x,166,101,6,'#5879c2')
 santa(x-5,11)
 gift(x-81,147,28,21,1);gift(x-62,135,30,32,3);gift(x-45,151,23,19,0)
 gift(x+42,135,32,34,2);gift(x+66,144,31,24,0);gift(x+26,146,26,25,1)
 for(let a=0;a<W;a+=3){
   let y=172+2*Math.sin(a/21)+3*Math.cos(a/48)
   rect(a,y,3,H-y,'#99bced');rect(a,y,3,4,'#eaf8ff')
   rect(a,y+7,3,22,'#6282c5')
 }
 for(let i=0;i<W/4;i++)rect(rand()*W,160+rand()*20,rand()*3+1,1,ice)
}
new ResizeObserver(paint).observe(canvas)
paint()
}
