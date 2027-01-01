(() => {
'use strict';
const canvas=document.querySelector('#game'), ctx=canvas.getContext('2d'), mini=document.querySelector('#mini'), mc=mini.getContext('2d');
const W=3600,H=2720, RX=200, RY=170, DX=400,DY=340;
const roadX=Array.from({length:9},(_,i)=>RX+i*DX),roadY=Array.from({length:8},(_,i)=>RY+i*DY);
let seed=4281;function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}function pick(a){return a[Math.floor(rand()*a.length)]}
const buildings=[],parks=[], trees=[];
const roofs=['#587080','#596a76','#695e72','#5c737c','#677385','#536d70'], walls=['#455d70','#596278','#755e72','#506c70'];
for(let ix=0;ix<8;ix++)for(let iy=0;iy<7;iy++){
  const x=roadX[ix]+56,y=roadY[iy]+56,w=DX-112,h=DY-112;
  if((ix+iy*3)%7===2){parks.push({x,y,w,h});for(let k=0;k<8;k++)trees.push({x:x+23+rand()*(w-46),y:y+25+rand()*(h-50),r:12+rand()*8});continue}
  let split=(ix+iy)%3!==0;
  if(split){for(let j=0;j<2;j++)buildings.push({x:x+8+j*(w/2),y:y+9+rand()*10,w:w/2-18,h:h-29-rand()*12,roof:pick(roofs),wall:pick(walls),detail:Math.floor(rand()*5),sign:pick(['NOVA','HOTEL','24H','METRO','LOFT','CAFE','STUDIO'])})}
  else buildings.push({x:x+9,y:y+10,w:w-18,h:h-28,roof:pick(roofs),wall:pick(walls),detail:Math.floor(rand()*5),sign:pick(['NOVA','HOTEL','METRO','LOFT','STUDIO'])});
}
function rr(c,x,y,w,h,r,fill){c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
function line(c,x1,y1,x2,y2,col,width=1){c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
function tree(c,x,y,r){c.fillStyle='#192e3d55';c.beginPath();c.ellipse(x+5,y+7,r+5,r*.68,0,0,7);c.fill();c.fillStyle='#654f45';c.fillRect(x-2,y,4,9);c.fillStyle='#346858';c.beginPath();c.arc(x,y-3,r,0,7);c.fill();c.fillStyle='#4b8064';c.beginPath();c.arc(x-4,y-8,r*.72,0,7);c.fill();c.fillStyle='#638d6a';c.beginPath();c.arc(x-7,y-11,r*.34,0,7);c.fill()}
const bg=document.createElement('canvas');bg.width=W;bg.height=H;const b=bg.getContext('2d');
function drawStatic(){
 b.fillStyle='#344a50';b.fillRect(0,0,W,H);
 // asphalt and subtle road texture
 for(let n=0;n<16000;n++){let x=rand()*W,y=rand()*H;b.fillStyle=n%2?'#ffffff08':'#0000000b';b.fillRect(x,y,2,2)}
 // kerbs and pavements around each block
 for(let i=0;i<8;i++)for(let j=0;j<7;j++){
  let x=roadX[i]+46,y=roadY[j]+46;rr(b,x,y,308,248,11,'#89908a');rr(b,x+4,y+4,300,240,9,'#a2a19a');rr(b,x+11,y+11,286,226,7,'#647370');
  for(let k=18;k<295;k+=18){line(b,x+k,y+4,x+k,y+10,'#7c8581',1);line(b,x+k,y+238,x+k,y+244,'#7c8581',1)}
  for(let k=18;k<236;k+=18){line(b,x+4,y+k,x+10,y+k,'#7c8581',1);line(b,x+298,y+k,x+304,y+k,'#7c8581',1)}
 }
 // lane markings between intersections
 b.setLineDash([17,15]);for(let y of roadY)for(let i=0;i<8;i++){line(b,roadX[i]+58,y,roadX[i+1]-58,y,'#b7a16d',2);line(b,roadX[i]+62,y-24,roadX[i+1]-62,y-24,'#a0a9a166',1);line(b,roadX[i]+62,y+24,roadX[i+1]-62,y+24,'#a0a9a166',1)}
 for(let x of roadX)for(let j=0;j<7;j++){line(b,x,roadY[j]+58,x,roadY[j+1]-58,'#b7a16d',2);line(b,x-24,roadY[j]+62,x-24,roadY[j+1]-62,'#a0a9a166',1);line(b,x+24,roadY[j]+62,x+24,roadY[j+1]-62,'#a0a9a166',1)}b.setLineDash([]);
 for(let x of roadX)for(let y of roadY){for(let k=-35;k<=35;k+=10){b.fillStyle='#c1c5b67c';b.fillRect(x+k,y-52,5,8);b.fillRect(x+k,y+44,5,8);b.fillRect(x-52,y+k,8,5);b.fillRect(x+44,y+k,8,5)}}
 for(const p of parks){rr(b,p.x,p.y,p.w,p.h,9,'#4c745b');rr(b,p.x+7,p.y+7,p.w-14,p.h-14,6,'#608662');line(b,p.x+8,p.y+p.h/2,p.x+p.w-8,p.y+p.h/2,'#9b9878',15);for(let n=0;n<12;n++){b.fillStyle='#83a477';b.fillRect(p.x+rand()*p.w,p.y+rand()*p.h,3,3)}}
 for(const a of buildings){
  // building shadow, facade, roof and rooftop equipment
  rr(b,a.x+9,a.y+12,a.w,a.h,7,'#1a2c39a0');rr(b,a.x,a.y+7,a.w,a.h,5,a.wall);
  for(let x=a.x+9;x<a.x+a.w-8;x+=13){b.fillStyle=(Math.floor(x)%3)?'#9ab8ad':'#e5ad6d';b.globalAlpha=.72;b.fillRect(x,a.y+a.h-5,7,5)}b.globalAlpha=1;
  rr(b,a.x-2,a.y-3,a.w+4,a.h-5,5,'#354d5b');rr(b,a.x+3,a.y+2,a.w-6,a.h-15,4,a.roof);
  b.strokeStyle='#8ba0a477';b.lineWidth=1;b.strokeRect(a.x+8,a.y+7,a.w-16,a.h-25);
  let cx=a.x+a.w/2,cy=a.y+a.h/2;
  if(a.detail%2===0){rr(b,cx-18,cy-13,36,26,3,'#354b56');rr(b,cx-15,cy-10,30,20,2,'#819197');for(let k=-9;k<=9;k+=5)line(b,cx+k,cy-7,cx+k,cy+7,'#52656b',1)}
  else {rr(b,cx-14,cy-17,28,34,2,'#344e5b');rr(b,cx-11,cy-14,22,28,2,'#87949a')}
  if(a.detail>1){b.fillStyle='#314753';b.beginPath();b.arc(a.x+19,a.y+19,8,0,7);b.fill();b.strokeStyle='#a1aaa5';b.lineWidth=2;b.beginPath();b.arc(a.x+19,a.y+19,5,0,7);b.stroke()}
  b.font='bold 8px system-ui';b.textAlign='center';b.fillStyle='#f3cb87';b.fillText(a.sign,cx,a.y+a.h-7);b.textAlign='left';
 }
 for(const t of trees)tree(b,t.x,t.y,t.r);
 // street trees and lamps
 for(let i=0;i<8;i++)for(let j=0;j<7;j++){let x=roadX[i]+65,y=roadY[j]+65;for(let k=0;k<2;k++){let tx=x+28+k*210,ty=y-5;tree(b,tx,ty,9)}let lx=x-9,ly=y+90;b.fillStyle='#334853';b.fillRect(lx,ly,3,12);b.fillStyle='#e7c585';b.fillRect(lx-3,ly-3,8,4)}
 // outer blocks and district labels
 b.fillStyle='#c7d5d260';b.font='bold 13px system-ui';b.textAlign='center';for(let i=0;i<8;i++)for(let j=0;j<7;j++){if((i+j)%3===0)b.fillText(['NORTH QUAY','DOWNTOWN','HARBOR','MIDTOWN'][(i+j)%4],roadX[i]+200,roadY[j]+22)}b.textAlign='left';
}
drawStatic();
const colors=['#e87766','#63a9ba','#d8b15f','#a185b9','#d5d5c9','#658b7b','#c67b4e','#566c94'];
const cars=[{x:640,y:520,angle:0,color:'#e6ab60',speed:0,parked:true}];
for(let i=0;i<30;i++){let horizontal=i%2===0;cars.push({x:horizontal?120+rand()*(W-240):pick(roadX)+(i%4<2?13:-13),y:horizontal?pick(roadY)+(i%4<2?13:-13):110+rand()*(H-220),angle:horizontal?(i%4<2?0:Math.PI):(i%4<2?Math.PI/2:-Math.PI/2),color:pick(colors),speed:65+rand()*65,parked:false})}
for(let i=0;i<25;i++){let horizontal=i%2===0;cars.push({x:horizontal?100+rand()*(W-200):pick(roadX)+37,y:horizontal?pick(roadY)+37:100+rand()*(H-200),angle:horizontal?0:Math.PI/2,color:pick(colors),speed:0,parked:true})}
const people=Array.from({length:55},(_,i)=>({x:100+rand()*(W-200),y:pick(roadY)+(i%2?40:-40),dir:i%2?1:-1,color:pick(['#c58b72','#6f9eae','#af81a5','#c6a45e','#769a7c'])}));
const player={x:570,y:557,angle:-Math.PI/2,car:null};
let keys={},cash=0,stage=0,round=0,paused=false,overlayMode='',last=performance.now(),clock=18*60+40,toastTimer,uiTime=0;
const jobs=[{pickup:[1800,850],drop:[2600,1530]},{pickup:[1000,1870],drop:[3000,1190]},{pickup:[2200,510],drop:[600,2210]},{pickup:[1400,1530],drop:[3000,2210]}];
function job(){return jobs[round%jobs.length]}
function target(){return stage===0?[640,520]:stage===1?job().pickup:job().drop}
function toast(s){const t=document.querySelector('#toast');t.textContent=s;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2100)}
function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function collision(x,y,r){if(x<30+r||x>W-30-r||y<30+r||y>H-30-r)return true;return buildings.some(a=>x+r>a.x-2&&x-r<a.x+a.w+2&&y+r>a.y-3&&y-r<a.y+a.h+8)}
function move(obj,dx,dy,r){let hit=false;if(!collision(obj.x+dx,obj.y,r))obj.x+=dx;else hit=true;if(!collision(obj.x,obj.y+dy,r))obj.y+=dy;else hit=true;return hit}
function nearestCar(){let best=null,d=96;for(const c of cars){let n=dist(player,c);if(n<d){best=c;d=n}}return best}
function interact(){
 if(paused)return;
 if(player.car){let c=player.car;let x=c.x-Math.sin(c.angle)*31,y=c.y+Math.cos(c.angle)*31;if(collision(x,y,9)){x=c.x+Math.sin(c.angle)*31;y=c.y-Math.cos(c.angle)*31}if(collision(x,y,9)){toast('Brak miejsca na wyjście');return}player.x=x;player.y=y;player.angle=c.angle;c.parked=true;c.speed=0;c.x=player.x+Math.sin(c.angle)*31;c.y=player.y-Math.cos(c.angle)*31;cars.push(c);player.car=null;toast('Wysiadłeś z pojazdu');return}
 let c=nearestCar();if(!c){toast('Podejdź bliżej samochodu');return}cars.splice(cars.indexOf(c),1);player.car=c;c.speed=0;if(stage===0){stage=1;toast('Jedź do punktu odbioru zlecenia')}else toast('Pojazd gotowy');
}
function angleDelta(a,b){return Math.atan2(Math.sin(b-a),Math.cos(b-a))}
function update(dt){
 if(paused)return;
 clock+=dt*2.5;
 let up=keys.w||keys.arrowup,down=keys.s||keys.arrowdown,left=keys.a||keys.arrowleft,right=keys.d||keys.arrowright;
 if(player.car){let c=player.car,throttle=(up?1:0)-(down?1:0),steer=(right?1:0)-(left?1:0);let max=keys.shift?490:390;
  if(throttle)c.speed+=throttle*320*dt;else c.speed*=Math.pow(.18,dt);c.speed=Math.max(-140,Math.min(max,c.speed));if(Math.abs(c.speed)<2)c.speed=0;
  if(steer)c.angle+=steer*2.3*dt*Math.min(1,Math.abs(c.speed)/85)*Math.sign(c.speed);
  let hit=move(c,Math.cos(c.angle)*c.speed*dt,Math.sin(c.angle)*c.speed*dt,12);if(hit)c.speed*=-.23;
  for(let other of cars)if(dist(c,other)<27){c.speed*=-.35;break}
  player.x=c.x;player.y=c.y;player.angle=c.angle;
 }else{let x=(right?1:0)-(left?1:0),y=(down?1:0)-(up?1:0),len=Math.hypot(x,y);if(len){player.angle=Math.atan2(y,x);let sp=keys.shift?230:155;move(player,x/len*sp*dt,y/len*sp*dt,8)}}
 for(const c of cars){if(c.parked)continue;c.x+=Math.cos(c.angle)*c.speed*dt;c.y+=Math.sin(c.angle)*c.speed*dt;if(c.x<-20)c.x=W+10;if(c.x>W+20)c.x=-10;if(c.y<-20)c.y=H+10;if(c.y>H+20)c.y=-10}
 for(const p of people){p.x+=p.dir*23*dt;if(p.x<60||p.x>W-60)p.dir*=-1}
 if(stage>0){let t=target();if(Math.hypot(player.x-t[0],player.y-t[1])<48){if(stage===1){stage=2;toast('Przesyłka odebrana! Jedź do celu')}else{cash+=750;round++;stage=1;toast('Kurs ukończony! +$750')}}}
}
function car(c,obj,me=false){c.save();c.translate(obj.x,obj.y);c.rotate(obj.angle);c.fillStyle='#182a35a0';c.beginPath();c.ellipse(2,3,23,13,0,0,7);c.fill();
 c.fillStyle='#17242c';for(let x of [-14,10]){c.fillRect(x,-13,7,4);c.fillRect(x,9,7,4)}
 rr(c,-22,-11,44,22,6,obj.color);rr(c,-18,-9,34,18,4,'#ffffff22');rr(c,-10,-9,20,18,4,'#344d5c');rr(c,-6,-8,12,16,3,obj.color);
 c.fillStyle='#d3e2dd';c.fillRect(18,-8,3,5);c.fillRect(18,3,3,5);c.fillStyle='#f39a7a';c.fillRect(-21,-8,3,5);c.fillRect(-21,3,3,5);if(me){c.strokeStyle='#95eee0';c.lineWidth=1.5;c.beginPath();c.arc(0,0,27,0,7);c.stroke()}c.restore()}
function person(c,x,y,angle,color,me=false){c.save();c.translate(x,y);c.rotate(angle);c.fillStyle='#142a3590';c.beginPath();c.ellipse(2,3,10,7,0,0,7);c.fill();c.fillStyle='#283b48';c.fillRect(-7,-5,9,4);c.fillRect(-7,1,9,4);rr(c,-5,-7,11,14,4,color);c.fillStyle='#dfaf88';c.beginPath();c.arc(5,0,5,0,7);c.fill();c.fillStyle='#514039';c.beginPath();c.arc(7,-1,3.8,0,7);c.fill();c.restore();if(me){c.strokeStyle='#8af1de';c.lineWidth=1.5;c.beginPath();c.arc(x,y,13,0,7);c.stroke()}}
let vw=0,vh=0,dpr=1,camera={x:0,y:0,zoom:1};
function resize(){vw=innerWidth;vh=innerHeight;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(vw*dpr);canvas.height=Math.round(vh*dpr)}addEventListener('resize',resize);resize();
function render(){let zoom=Math.max(.68,Math.min(1.25,Math.min(vw/1000,vh/660)));let viewW=vw/zoom,viewH=vh/zoom;let look=player.car?Math.min(100,Math.abs(player.car.speed)*.23):0;
 camera={x:Math.max(0,Math.min(W-viewW,player.x-viewW/2+Math.cos(player.angle)*look)),y:Math.max(0,Math.min(H-viewH,player.y-viewH/2+Math.sin(player.angle)*look)),zoom};
 ctx.setTransform(dpr*zoom,0,0,dpr*zoom,-camera.x*dpr*zoom,-camera.y*dpr*zoom);ctx.fillStyle='#344a50';ctx.fillRect(camera.x,camera.y,viewW,viewH);
 const sx=Math.max(0,camera.x),sy=Math.max(0,camera.y),sw=Math.min(W-sx,viewW+2),sh=Math.min(H-sy,viewH+2);ctx.drawImage(bg,sx,sy,sw,sh,sx,sy,sw,sh);
 const visible=(x,y)=>x>camera.x-50&&x<camera.x+viewW+50&&y>camera.y-50&&y<camera.y+viewH+50;
 for(const p of people)if(visible(p.x,p.y))person(ctx,p.x,p.y,p.dir>0?0:Math.PI,p.color);
 for(const c of cars)if(visible(c.x,c.y))car(ctx,c);
 if(player.car)car(ctx,player.car,true);else person(ctx,player.x,player.y,player.angle,'#6ed3c3',true);
 let t=target(),pulse=(Math.sin(performance.now()/250)+1)/2;
 if(stage>0){ctx.strokeStyle='#ffd481';ctx.lineWidth=3;ctx.fillStyle='#f4ae4425';ctx.beginPath();ctx.arc(t[0],t[1],26+pulse*5,0,7);ctx.fill();ctx.stroke();ctx.fillStyle='#ffcf79';ctx.beginPath();ctx.moveTo(t[0],t[1]-38-pulse*4);ctx.lineTo(t[0]-7,t[1]-49-pulse*4);ctx.lineTo(t[0]+7,t[1]-49-pulse*4);ctx.closePath();ctx.fill()}
 else {ctx.strokeStyle='#f8c575';ctx.lineWidth=2;ctx.beginPath();ctx.arc(t[0],t[1],28+pulse*3,0,7);ctx.stroke()}
 ctx.setTransform(dpr,0,0,dpr,0,0);let tint=ctx.createLinearGradient(0,0,0,vh);tint.addColorStop(0,'#1f416524');tint.addColorStop(1,'#ae658514');ctx.fillStyle=tint;ctx.fillRect(0,0,vw,vh);
}
function drawMap(c,w,h,large=false){let sx=w/W,sy=h/H;c.fillStyle='#344a50';c.fillRect(0,0,w,h);for(const a of buildings){c.fillStyle='#77898b';c.fillRect(a.x*sx,a.y*sy,Math.max(2,a.w*sx),Math.max(2,a.h*sy))}for(const p of parks){c.fillStyle='#568462';c.fillRect(p.x*sx,p.y*sy,p.w*sx,p.h*sy)}let t=target();c.fillStyle='#ffca76';c.beginPath();c.arc(t[0]*sx,t[1]*sy,large?6:3.5,0,7);c.fill();c.save();c.translate(player.x*sx,player.y*sy);c.rotate(player.angle);c.fillStyle='#8af1de';c.beginPath();c.moveTo(large?9:5,0);c.lineTo(large?-6:-4,large?-6:-3);c.lineTo(large?-6:-4,large?6:3);c.closePath();c.fill();c.restore()}
function updateUI(){let t=target(),d=Math.round(Math.hypot(player.x-t[0],player.y-t[1]));document.querySelector('#cash').textContent='$ '+cash.toLocaleString('pl-PL');document.querySelector('#distance').textContent=d+' m';document.querySelector('#missionStep').textContent=`ETAP ${stage+1} / 3`;document.querySelector('#missionTitle').textContent=stage===0?'Pierwszy kurs':stage===1?'Odbiór przesyłki':'Dostawa w mieście';document.querySelector('#missionText').textContent=stage===0?'Wsiądź do samochodu stojącego obok.':stage===1?'Jedź do zaznaczonego punktu i odbierz przesyłkę.':'Dostarcz przesyłkę do złotego punktu na mapie.';
 let sp=player.car?Math.round(Math.abs(player.car.speed)*.65):0;document.querySelector('#speed').textContent=sp;document.querySelector('#speedBar').style.width=Math.min(100,sp/320*100)+'%';document.querySelector('#vehicleLabel').textContent=player.car?'POJAZD':'PIESZO';let prompt=document.querySelector('#prompt');let near=!player.car&&nearestCar();prompt.textContent=player.car?'E · Wysiądź z pojazdu':near?'E · Wsiądź do pojazdu':'';prompt.classList.toggle('show',!!(player.car||near));let minutes=Math.floor(clock)%1440;document.querySelector('#time').textContent=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');drawMap(mc,mini.width,mini.height);
 if(overlayMode==='map'){let big=document.querySelector('#bigMap');if(big)drawMap(big.getContext('2d'),big.width,big.height,true)}
}
function frame(now){let dt=Math.min(.05,(now-last)/1000);last=now;update(dt);render();uiTime+=dt;if(uiTime>.12){updateUI();uiTime=0}requestAnimationFrame(frame)}
function showOverlay(mode){paused=true;overlayMode=mode;document.querySelector('#overlay').classList.remove('hidden');let body=document.querySelector('#dialogBody');if(mode==='map'){body.innerHTML='<h1>Mapa miasta</h1><p>Złoty punkt oznacza cel. Turkusowa strzałka to Twoja pozycja.</p><canvas id="bigMap" width="720" height="544"></canvas>';drawMap(document.querySelector('#bigMap').getContext('2d'),720,544,true)}else body.innerHTML='<h1>Grand Theft Pohno VI</h1><p>Swobodna jazda i dostawy w mieście 2D.</p><ul><li><b>WASD / strzałki</b> — chodzenie lub prowadzenie auta</li><li><b>E</b> — wsiądź lub wysiądź</li><li><b>Shift</b> — biegnij lub przyspiesz</li><li><b>M</b> — mapa miasta</li><li><b>Esc</b> — zamknij okno</li></ul><p>Podążaj do złotego punktu. Za ukończony kurs otrzymasz $750.</p>';}
function closeOverlay(){paused=false;overlayMode='';keys={};document.querySelector('#overlay').classList.add('hidden')}
document.addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();if(e.repeat&&['e','m','escape'].includes(k))return;if(k==='escape'){if(paused)closeOverlay();else showOverlay('help');return}if(k==='m'){if(overlayMode==='map')closeOverlay();else showOverlay('map');return}if(k==='e'){interact();return}if(!paused)keys[k]=true});document.addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);addEventListener('blur',()=>keys={});
document.querySelector('#helpBtn').onclick=()=>showOverlay('help');document.querySelector('#mapBtn').onclick=()=>showOverlay('map');document.querySelector('#close').onclick=closeOverlay;document.querySelector('#overlay').onclick=e=>{if(e.target.id==='overlay')closeOverlay()};
document.querySelectorAll('[data-key]').forEach(btn=>{let k=btn.dataset.key;btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);if(k==='e')interact();else keys[k]=true});for(let ev of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(ev,()=>keys[k]=false)});
updateUI();requestAnimationFrame(frame);
})();
