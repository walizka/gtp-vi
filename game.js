(() => {
'use strict';
const canvas=document.querySelector('#game'),gl=canvas.getContext('webgl',{alpha:true,antialias:false,powerPreference:'high-performance'});
if(!gl){document.querySelector('#error').classList.remove('hidden');return}
let perfSetting='auto',perfTier=0,renderScale=.72,fpsAvg=30,perfTime=0,shadowStamp=-1,cachedLight=null,shadowX=0,shadowZ=0,buildingWorld=true;try{perfSetting=localStorage.getItem('neon-graphics')||'auto'}catch{}
const $=s=>document.querySelector(s), TAU=Math.PI*2, SIZE=120, NX=12,NZ=10,W=NX*SIZE,D=NZ*SIZE;
let randSeed=73491;function random(){randSeed=(randSeed*1664525+1013904223)>>>0;return randSeed/4294967296}function choose(a){return a[Math.floor(random()*a.length)]}
const colorCache=new Map();function rgb(hex){if(!colorCache.has(hex)){let n=parseInt(hex.slice(1),16);colorCache.set(hex,[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255])}return colorCache.get(hex)}
const V=(x,y,z)=>[x,y,z];
const materialIds=new Map([['#465661',1],['#5c8297',2],['#7594a2',2],['#e7c995',2],['#67889b',2],['#e2bc82',2],['#507587',2],['#426374',2],['#426b7c',2],['#4e8567',3],['#689576',3],['#63855f',3],['#ee67b5',4],['#65d6f5',4],['#cf72f3',4]]);
for(const c of ['#a4a8a2','#929d98'])materialIds.set(c,6);
for(const c of ['#cb6657','#558da7','#e6ab60','#e6ab60','#e6ab60','#d6ae5d','#768ea8','#9c779b','#b8c5c6','#628c77'])materialIds.set(c,5);
for(const c of ['#8796a2','#778c99','#948491','#708d93','#a29389','#72859b'])materialIds.set(c,7);
function materialId(col){return materialIds.get(col)||0}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]}function norm(a){let l=Math.hypot(...a)||1;return a.map(v=>v/l)}
function rotate(p,x,y,z,yaw){let c=Math.cos(yaw),s=Math.sin(yaw);return [x+p[0]*c+p[2]*s,y+p[1],z-p[0]*s+p[2]*c]}
class Mesh {
 constructor(){this.data=[]}
 quad(a,b,c,d,col,n){let color=rgb(col),normal=n||norm(cross(sub(b,a),sub(c,a)));for(const p of [a,b,c,a,c,d])this.data.push(...p,...normal,...color,materialId(col))}
 box(x,y,z,w,h,d,col,yaw=0){let a=w/2,e=d/2;let pts=[[-a,0,-e],[a,0,-e],[a,0,e],[-a,0,e],[-a,h,-e],[a,h,-e],[a,h,e],[-a,h,e]].map(p=>rotate(p,x,y,z,yaw));let faces=[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7],[3,2,1,0]];for(let f of faces){let q=f.map(i=>pts[i]);let n=norm(cross(sub(q[2],q[0]),sub(q[1],q[0])));this.quad(...q,col,n)}}
 cylinder(x,y,z,r,h,col,segments=8,rTop=r){for(let i=0;i<segments;i++){let a=TAU*i/segments,b=TAU*(i+1)/segments;let p=[x+Math.cos(a)*r,y,z+Math.sin(a)*r],q=[x+Math.cos(b)*r,y,z+Math.sin(b)*r],u=[x+Math.cos(b)*rTop,y+h,z+Math.sin(b)*rTop],v=[x+Math.cos(a)*rTop,y+h,z+Math.sin(a)*rTop];this.quad(p,q,u,v,col,[Math.cos((a+b)/2),.12,Math.sin((a+b)/2)]);this.quad(v,u,[x,y+h,z],[x,y+h,z],col,[0,1,0])}}
 smooth(points,normals,col){let color=rgb(col),id=materialId(col);for(let i of [0,1,2,0,2,3])this.data.push(...points[i],...normals[i],...color,id)}
 sphere(x,y,z,rx,ry,rz,col,segments=10,rings=6){if(!buildingWorld&&perfTier===0){segments=Math.min(segments,7);rings=Math.min(rings,4)}let pt=(a,b)=>[x+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,z+Math.sin(a)*Math.cos(b)*rz],nn=(a,b)=>norm([Math.cos(a)*Math.cos(b)/rx,Math.sin(b)/ry,Math.sin(a)*Math.cos(b)/rz]);for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){let a=TAU*i/segments,c=TAU*(i+1)/segments,b=-Math.PI/2+Math.PI*j/rings,d=-Math.PI/2+Math.PI*(j+1)/rings;this.smooth([pt(a,b),pt(c,b),pt(c,d),pt(a,d)],[nn(a,b),nn(c,b),nn(c,d),nn(a,d)],col)}}
 plane(x,y,z,w,d,col){this.quad([x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],col,[0,1,0])}
}
const vs=`attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor; attribute float aMat;
uniform mat4 uVP; uniform vec4 uModel; varying vec3 vColor; varying vec3 vPos; varying vec3 vNormal; varying float vMat;
uniform vec4 uTilt;vec3 tip(vec3 p){float c=cos(uTilt.y),s=sin(uTilt.y);p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);c=cos(uTilt.x);s=sin(uTilt.x);return vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z);}
uniform float uWind;vec3 turn(vec3 p){return vec3(p.x*uModel.z+p.z*uModel.w,p.y,p.z*uModel.z-p.x*uModel.w);}
void main(){vec3 piv=vec3(0.0,uTilt.z,0.0),world=turn(tip(aPos-piv)+piv)+vec3(uModel.x,uTilt.w,uModel.y);if(uWind>0.0&&aMat>2.5&&aMat<3.5){float g=clamp(world.y-.2,0.0,3.0)*.035;world.x+=sin(uWind*1.7+world.x*.9+world.z*.6)*g;world.z+=cos(uWind*1.3+world.x*.5+world.z*.8)*g;}vColor=aColor;vPos=world;vNormal=turn(tip(aNormal));vMat=aMat;gl_Position=uVP*vec4(world,1.0);}`;
const fs=`precision highp float; varying vec3 vColor; varying vec3 vPos; varying vec3 vNormal; varying float vMat;
uniform vec3 uEye; uniform float uQuality; uniform float uTime; uniform mat4 uLightVP; uniform sampler2D uShadow; uniform float uShadows;
float hash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float unpack(vec4 v){return dot(v,vec4(0.000000059604645,0.000015258789,0.00390625,1.0));}
float shade(vec3 n,vec3 sun){if(uShadows<0.5)return 1.0;vec4 p=uLightVP*vec4(vPos,1.0);vec3 q=p.xyz/p.w*0.5+0.5;
 if(q.x<0.0||q.x>1.0||q.y<0.0||q.y>1.0||q.z<0.0||q.z>1.0)return 1.0;
 float bias=0.00065+0.0012*(1.0-max(dot(n,sun),0.0));if(uQuality<1.5)return step(q.z-bias,unpack(texture2D(uShadow,q.xy)));float s=0.0;if(uQuality>2.5){bias=.00022+.0007*(1.0-max(dot(n,sun),0.0));float r0=hash(floor(gl_FragCoord.xy))*6.283;for(int i=0;i<12;i++){float a=r0+float(i)*2.4,r=sqrt((float(i)+.5)/12.0)*.00085;s+=step(q.z-bias,unpack(texture2D(uShadow,q.xy+vec2(cos(a),sin(a))*r)));}float edge=smoothstep(0.88,1.0,max(abs(q.x*2.0-1.0),abs(q.y*2.0-1.0)));return mix(s/12.0,1.0,edge);}
 vec2 e=vec2(0.00072);
 s+=step(q.z-bias,unpack(texture2D(uShadow,q.xy+vec2(-e.x,-e.y))));
 s+=step(q.z-bias,unpack(texture2D(uShadow,q.xy+vec2(e.x,-e.y))));
 s+=step(q.z-bias,unpack(texture2D(uShadow,q.xy+vec2(-e.x,e.y))));
 s+=step(q.z-bias,unpack(texture2D(uShadow,q.xy+vec2(e.x,e.y))));
 float edge=smoothstep(0.88,1.0,max(abs(q.x*2.0-1.0),abs(q.y*2.0-1.0)));return mix(s*0.25,1.0,edge);}
void main(){vec3 n=normalize(vNormal),sun=normalize(vec3(-0.55,0.82,0.32)),view=normalize(uEye-vPos);float dist=distance(vPos,uEye);
 if(uQuality>2.5&&(vMat<2.5||vMat>3.5)&&dot(n,view)<0.0)n=-n;
 vec2 uv=vec2(vPos.x+vPos.y*0.73,vPos.z+vPos.y*0.91);float detail=1.0-smoothstep(28.0,90.0,dist);
 float grain=0.5,mottle=0.5;if(uQuality>0.5){mottle=noise(uv*0.65);if(uQuality>1.5){grain=noise(uv*8.0);mottle=mottle*0.65+noise(uv*2.1)*0.35;}}
 bool ultra=uQuality>2.5;
 if(ultra&&dist<60.0&&(vMat<1.5||vMat>5.5)&&(vMat<7.5)){float e=.02,k=(1.0-smoothstep(20.0,60.0,dist))*(vMat<.5?.10:.22);vec2 p=uv*9.0;float a=noise(p);n=normalize(n+k*vec3(a-noise(p+vec2(e*9.0,0.0)),0.0,a-noise(p+vec2(0.0,e*9.0)))*2.2);}
 vec3 base=vColor;float strength=vMat>0.5&&vMat<1.5?0.25:0.11;
 if(vMat<1.5||vMat>2.5)base*=1.0+(mottle-0.5)*strength+(grain-0.5)*strength*detail;
 if(vMat>2.5&&vMat<3.5)base*=0.92+0.16*noise(uv*2.0);
 float direct=max(dot(n,sun),0.0),shadow=shade(n,sun);float sky=0.40+0.16*max(n.y,0.0);
 vec3 lit=base*(vec3(sky*0.92,sky*1.04,sky*1.16)+vec3(0.66,0.49,0.31)*direct*shadow);
 float rim=pow(1.0-max(dot(n,view),0.0),3.0);
 if(uQuality>1.5){lit+=base*vec3(.045,.065,.09)*rim*(.4+.6*max(n.y,0.0));}
 vec3 halfV=normalize(sun+view);float spec=pow(max(dot(n,halfV),0.0),vMat>1.5&&vMat<2.5?48.0:22.0);
 float gloss=vMat>1.5&&vMat<2.5?0.50:(vMat>0.5&&vMat<1.5?0.18:0.045);lit+=vec3(1.0,0.82,0.60)*spec*gloss*shadow;
 if(vMat>1.5&&vMat<2.5){float fres=pow(1.0-max(dot(n,view),0.0),3.0);lit+=vec3(0.13,0.20,0.25)*(0.25+fres);}
 if(vPos.x>261.0&&vPos.x<339.0&&vPos.z>145.0&&vPos.z<213.0){
 vec3 pink=vec3(1.0,.12,.55),blue=vec3(.10,.52,1.0);vec3 l1=vec3(278.0,5.1,161.0)-vPos,l2=vec3(300.0,5.1,161.0)-vPos,l3=vec3(322.0,5.1,161.0)-vPos;
 float a=max(dot(n,normalize(l1)),.12)/(1.0+dot(l1,l1)*.025),b=max(dot(n,normalize(l2)),.12)/(1.0+dot(l2,l2)*.025),d=max(dot(n,normalize(l3)),.12)/(1.0+dot(l3,l3)*.025);
 lit+=base*(pink*(a+d)*2.1+blue*b*2.7)*(.86+.14*sin(uTime*2.0));}
 if(vPos.x>520.0&&vPos.x<560.0&&vPos.z>282.0&&vPos.z<320.0){
 vec3 l1=vec3(536.7,1.9,287.9)-vPos,l2=vec3(543.3,1.9,287.9)-vPos;
 float a=max(dot(n,normalize(l1)),0.12)/(1.0+dot(l1,l1)*0.85);
 float b=max(dot(n,normalize(l2)),0.12)/(1.0+dot(l2,l2)*0.85);
 lit+=base*vec3(1.0,0.59,0.34)*(a+b)*1.25;
 if(vPos.y<0.4){vec2 d=max(abs(vPos.xz-vec2(540.0,289.0))-vec2(2.1,2.8),vec2(0.0));
 lit*=1.0-0.28*exp(-length(d)*2.8);}
 }
 if(vMat>1.5&&vMat<2.5){
 vec3 refl=reflect(-view,n);
 float skyBand=smoothstep(-.2,.65,refl.y);
 float cloud=noise(refl.xz*7.0+refl.y*2.0)*.65+noise(refl.xz*17.0)*.35;
 vec3 env=mix(vec3(.12,.17,.19),vec3(.52,.67,.76)+cloud*.09,skyBand);
 float f=.20+.58*pow(1.0-max(dot(n,view),0.0),4.0);
 lit=mix(lit,env,f);
 }
 if(vMat>4.5&&vMat<5.5){
 float fres=pow(1.0-max(dot(n,view),0.0),3.0);
 lit+=vec3(.24,.32,.38)*fres*.48+vec3(1.,.88,.70)*pow(max(dot(n,normalize(sun+view)),0.0),75.0)*.38;
 }
 if(vMat>0.5&&vMat<1.5){
 float wear=noise(vPos.xz*.19)*.6+noise(vPos.xz*1.7)*.4;
 lit*=.92+wear*.16;
 if(uQuality>1.5)lit*=1.0+(noise(vPos.xz*48.0)-.5)*.11*(1.0-smoothstep(4.0,18.0,dist));
 }
 if(vMat>5.5&&vMat<6.5){
 vec2 tile=vPos.xz*vec2(1.25,1.25);
 tile.x+=mod(floor(tile.y),2.0)*.5;
 vec2 f=fract(tile),edge=min(f,1.0-f);
 float seam=1.0-smoothstep(.008,.025,min(edge.x,edge.y));
 float fade=1.0-smoothstep(18.0,50.0,dist);
 lit*=1.0-fade*seam*.23;
 lit*=1.0+fade*(hash(floor(tile))-.5)*.07;
 }
 if(vMat>3.5&&vMat<4.5)lit=base*1.35;
 if(uQuality>1.5&&vMat<1.5){float detailFade=1.0-smoothstep(5.0,24.0,dist);
 lit*=1.0+(noise(uv*31.0)-.5)*.045*detailFade;}
 float fog=smoothstep(115.0,330.0,dist);
 if(ultra){
  vec3 refl=reflect(-view,n);float fres=pow(1.0-max(dot(n,view),0.0),5.0),up=smoothstep(-.15,.6,refl.y);
  vec3 sky=mix(vec3(.30,.32,.31),mix(vec3(.72,.80,.84),vec3(.26,.47,.70),clamp(refl.y,0.0,1.0)),up)+vec3(1.0,.72,.42)*pow(max(dot(refl,sun),0.0),40.0)*shadow;
  lit+=base*vec3(.10,.085,.065)*max(-n.y*.5+.5,0.0)+base*vec3(.10,.07,.04)*direct*shadow;
  if(vMat>4.5&&vMat<5.5)lit=mix(lit,sky,.09+.55*fres)+vec3(1.0,.9,.76)*pow(max(dot(n,halfV),0.0),420.0)*1.6*shadow;
  if(vMat>1.5&&vMat<2.5)lit=mix(lit,sky,.16+.55*fres)+vec3(1.0,.9,.76)*pow(max(dot(n,halfV),0.0),600.0)*1.8*shadow;
  if(vMat>2.5&&vMat<3.5)lit+=base*vec3(.55,.62,.18)*pow(max(dot(-view,sun),0.0),2.0)*shadow*.8+base*.10*(1.0-shadow);
  if(vMat>7.5&&vMat<8.5){float wrap=clamp(dot(n,sun)*.5+.5,0.0,1.0);lit+=base*vec3(.26,.10,.06)*wrap*wrap*(.45+.55*shadow)+vec3(.30,.20,.15)*pow(max(dot(n,halfV),0.0),18.0)*.35*shadow;}
  if(vMat>.5&&vMat<1.5){float wet=smoothstep(.56,.80,noise(vPos.xz*.11)*.65+noise(vPos.xz*.5)*.35);lit=mix(lit*(1.0-wet*.25),sky,wet*(.05+.75*fres));}
  if(vMat>6.5&&vMat<7.5&&dist<110.0){vec2 w=abs(n.x)>.5?vPos.zy:vPos.xy;if(abs(n.y)<.5){w*=vec2(1.9,4.4);w.x+=mod(floor(w.y),2.0)*.5;vec2 f=fract(w),g=min(f,1.0-f);float gap=1.0-smoothstep(.02,.075,min(g.x*2.3,g.y));float near=1.0-smoothstep(35.0,110.0,dist);lit*=1.0+near*((hash(floor(w))-.5)*.20-gap*.24);}}
  if(vMat>3.5&&vMat<4.5)lit=vColor*1.7;
  vec3 air=mix(vec3(.65,.76,.81),vec3(.98,.84,.66),pow(max(dot(-view,sun),0.0),4.0)*.6);fog=1.0-exp(-pow(dist*.0042,2.2));gl_FragColor=vec4(mix(lit,air,fog),1.0);return;
 }
 gl_FragColor=vec4(mix(lit,vec3(0.65,0.76,0.81),fog),1.0);}`;
function shader(type,source){let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
let program=gl.createProgram();try{gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))}catch(e){document.querySelector('#error').classList.remove('hidden');return}
gl.useProgram(program);let attrs=['aPos','aNormal','aColor','aMat'].map(n=>gl.getAttribLocation(program,n));attrs.forEach(a=>gl.enableVertexAttribArray(a));let uVP=gl.getUniformLocation(program,'uVP'),uEye=gl.getUniformLocation(program,'uEye'),uLightVP=gl.getUniformLocation(program,'uLightVP'),uShadow=gl.getUniformLocation(program,'uShadow'),uShadows=gl.getUniformLocation(program,'uShadows'),uModel=gl.getUniformLocation(program,'uModel'),uTilt=gl.getUniformLocation(program,'uTilt'),uWind=gl.getUniformLocation(program,'uWind'),uTime=gl.getUniformLocation(program,'uTime'),uQuality=gl.getUniformLocation(program,'uQuality');
function upload(mesh,buffer=null){let buf=buffer||gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.data),buffer?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);return {buf,count:mesh.data.length/10}}
function draw(g){gl.bindBuffer(gl.ARRAY_BUFFER,g.buf);attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i===3?1:3,gl.FLOAT,false,40,i*12)});gl.drawArrays(gl.TRIANGLES,0,g.count)}
gl.uniform4f(uModel,0,0,1,0);
function drawAt(g,x,z,yaw=0){gl.uniform4f(uModel,x,z,Math.cos(yaw),Math.sin(yaw));draw(g);gl.uniform4f(uModel,0,0,1,0)}
const obstacles=[],chunks=[],road=new Mesh(),roadDetail=new Mesh();road.plane(W/2,-.12,D/2,W+400,D+400,'#728282');
const districtBlocks=[[1,1],[3,1],[5,2],[7,4]],districtHomes=[];
const districtNames=['Ola','Mila','Zosia','Ada','Lena','Iga','Nina','Marta','Sara','Laura','Daria','Alicja','Kaja','Ania','Julia','Maja'];
let districtState={unlocked:[],done:[],active:null},districtUnlocked=new Set(),districtGuestBackup=null;
try{let s=JSON.parse(localStorage.getItem('neon-district-v1')||'null');if(s){districtState=s;districtUnlocked=new Set(s.unlocked||[])}}catch{}
function saveDistrict(){try{districtState.unlocked=[...districtUnlocked];localStorage.setItem('neon-district-v1',JSON.stringify(districtState))}catch{}}
// Asphalt, lane markings and crossings.
for(let x=0;x<=W;x+=SIZE){road.plane(x,.01,D/2,28,D+28,'#465661');for(let z=18;z<D;z+=7){if(Math.abs((z+SIZE/2)%SIZE-SIZE/2)>17)roadDetail.plane(x,.035,z,.20,3.2,'#d4b77a')}}
for(let z=0;z<=D;z+=SIZE){road.plane(W/2,.02,z,W+28,28,'#465661');for(let x=18;x<W;x+=7){if(Math.abs((x+SIZE/2)%SIZE-SIZE/2)>17)roadDetail.plane(x,.045,z,3.2,.20,'#d4b77a')}}
for(let x=SIZE;x<W;x+=SIZE)for(let z=SIZE;z<D;z+=SIZE){for(let k=-10;k<=10;k+=2.5){roadDetail.plane(x+k,.05,z-16,1.1,3,'#b9c3bd');roadDetail.plane(x+k,.05,z+16,1.1,3,'#b9c3bd');roadDetail.plane(x-16,.05,z+k,3,1.1,'#b9c3bd');roadDetail.plane(x+16,.05,z+k,3,1.1,'#b9c3bd')}}
for(let x=SIZE;x<W;x+=SIZE)for(let z=SIZE;z<D;z+=SIZE){roadDetail.cylinder(x+6,.052,z+30,.47,.018,'#59656a',16);for(let k=-2;k<=2;k++)roadDetail.plane(x+6+k*.13,.073,z+30,.035,.61,'#3b4b51');for(let side of [-1,1]){roadDetail.plane(x+side*12,.057,z+28,.28,2.1,'#69767a');for(let k=0;k<5;k++)roadDetail.plane(x+side*12,.065,z+27.3+k*.32,.23,.12,'#36494f')}}
const roadGPU=upload(road),detailChunks=[];let detailBins=new Map();
for(let i=0;i<roadDetail.data.length;i+=60){let x=roadDetail.data[i],z=roadDetail.data[i+2],cx=Math.floor(x/SIZE),cz=Math.floor(z/SIZE),key=cx+','+cz;if(!detailBins.has(key))detailBins.set(key,{x:(cx+.5)*SIZE,z:(cz+.5)*SIZE,m:new Mesh()});let bin=detailBins.get(key);for(let k=i;k<i+60;k++)bin.m.data.push(roadDetail.data[k]);}
for(const bin of detailBins.values())detailChunks.push({x:bin.x,z:bin.z,g:upload(bin.m)});detailBins.clear();road.data=[];roadDetail.data=[];
const roofColors=['#657b87','#77818d','#6b7b88','#797284','#66818a'],wallColors=['#8796a2','#778c99','#948491','#708d93','#a29389','#72859b'];
let curProps=null;
function addTree(m,x,z){curProps?.trees.push([x,z]);m.cylinder(x,.18,z,.24,2.1,'#78624b',8,.18);
 m.cylinder(x,.19,z,.49,.10,'#706c59',10,.43);
 m.sphere(x,2.8,z,1.4,1.8,1.4,'#4e8567',12,7);m.sphere(x-.5,3.4,z-.3,.95,1.1,.95,'#689576',11,6);m.sphere(x+.72,2.9,z+.35,.84,1.05,.87,'#598865',10,6);
 for(let k=0;k<6;k++){let a=k*TAU/6,px=x+Math.cos(a)*1.12,pz=z+Math.sin(a)*1.12;
  m.sphere(px,2.9+Math.sin(a*2)*.55,pz,.52,.67,.52,k%2?'#689576':'#598865',8,5);
 }
}
function lamp(m,x,z){curProps?.lamps.push([x,z]);m.cylinder(x,.18,z,.26,.22,'#53636a',8,.19);m.cylinder(x,.18,z,.11,5,'#465965',6,.08);m.box(x+.55,4.8,z,1.2,.13,.14,'#536774');m.box(x+1.05,4.65,z,.6,.18,.38,'#f3d9a1')}
function building(m,x,z,w,d,h,wall,roof){
 curProps?.builds.push([x,z,w,d,h,wall]);
 obstacles.push({x:x-w/2,z:z-d/2,w,d,h});
 m.plane(x+1,.19,z+1,w+2.2,d+2.2,'#606d70');m.box(x,.2,z,w,h,d,wall);m.box(x,h+.2,z,w+.45,.35,d+.45,roof);m.box(x,h+.55,z,w-.6,.18,d-.6,'#657780');
 for(let side of [-1,1]){
  m.box(x+side*(w/2-.15),h+.72,z,.28,.45,d,'#66757c');
  m.box(x,h+.72,z+side*(d/2-.15),w,.45,.28,'#66757c');
 }
 // Window panels on all four facades, with a mix of reflected sky and warm light.
 let floors=Math.floor((h-2)/3.2);for(let f=0;f<floors;f++){let y=1.6+f*3.2;
 if(f>0){m.box(x,y-.22,z-d/2-.035,w+.12,.09,.13,'#778387');m.box(x,y-.22,z+d/2+.035,w+.12,.09,.13,'#778387');m.box(x-w/2-.035,y-.22,z,.13,.09,d,'#778387');m.box(x+w/2+.035,y-.22,z,.13,.09,d,'#778387')}
 for(let u=-w/2+1.2;u<w/2-1;u+=2.4){let col=random()<.19?'#e7c995':random()<.5?'#5c8297':'#7594a2';let xx=x+u; m.quad([xx,y,z-d/2-.012],[xx+1.45,y,z-d/2-.012],[xx+1.45,y+1.55,z-d/2-.012],[xx,y+1.55,z-d/2-.012],col,[0,0,-1]);m.quad([xx,y,z+d/2+.012],[xx+1.45,y,z+d/2+.012],[xx+1.45,y+1.55,z+d/2+.012],[xx,y+1.55,z+d/2+.012],col,[0,0,1])}
 for(let u=-d/2+1.2;u<d/2-1;u+=2.4){let col=random()<.2?'#e2bc82':'#67889b',zz=z+u;m.quad([x-w/2-.012,y,zz],[x-w/2-.012,y,zz+1.45],[x-w/2-.012,y+1.55,zz+1.45],[x-w/2-.012,y+1.55,zz],col,[-1,0,0]);m.quad([x+w/2+.012,y,zz],[x+w/2+.012,y,zz+1.45],[x+w/2+.012,y+1.55,zz+1.45],[x+w/2+.012,y+1.55,zz],col,[1,0,0])}}
 m.box(x,h+.75,z,Math.min(w*.35,3.6),.85,Math.min(d*.34,3),'#475c67');m.box(x,h+1.6,z,Math.min(w*.34,3.4),.15,Math.min(d*.33,2.8),'#84949a');
 m.box(x,.22,z+d/2+.055,1.5,2.4,.11,'#405765');m.box(x,2.75,z+d/2+.35,3.8,.22,1.1,'#bd8063');m.box(x,3.1,z+d/2+.04,3.4,.38,.1,'#e4be82');
 if(h>20){m.cylinder(x+w*.28,h+.73,z-d*.25,.15,1.8,'#64757b',6);m.sphere(x+w*.28,h+2.6,z-d*.25,.25,.25,.25,'#ed956e',6,3)}
}
// A walk-in footwear boutique with a glazed frontage and display shelves.
const shopPoint=[180,82],clubPoint=[300,224],plumbPoint=[420,330],nightHouse=[540,327],racePoint=[600,480],taxiPoint=[360,600],photoPoint=[240,360];
const glyphs={B:['11110','10001','10001','11110','10001','10001','11110'],U:['10001','10001','10001','10001','10001','10001','01110'],T:['11111','00100','00100','00100','00100','00100','00100'],Y:['10001','10001','01010','00100','00100','00100','00100'],L:['10000','10000','10000','10000','10000','10000','11111'],O:['01110','10001','10001','10001','10001','10001','01110'],N:['10001','11001','11001','10101','10011','10011','10001'],G:['01110','10001','10000','10111','10001','10001','01110'],E:['11111','10000','10000','11110','10000','10000','11111'],F:['11111','10000','10000','11110','10000','10000','10000'],R:['11110','10001','10001','11110','10100','10010','10001'],Z:['11111','00001','00010','00100','01000','10000','11111'],J:['00111','00010','00010','00010','00010','10010','01100'],C:['01110','10001','10000','10000','10000','10001','01110'],I:['01110','00100','00100','00100','00100','00100','01110'],H:['10001','10001','10001','11111','10001','10001','10001'],K:['10001','10010','10100','11000','10100','10010','10001'],A:['01110','10001','10001','11111','10001','10001','10001']};
function sign(m,word,x,y,z,size,col){let left=x-(word.length*6-1)*size/2;for(let k=0;k<word.length;k++){let g=glyphs[word[k]];if(!g)continue;for(let row=0;row<7;row++)for(let c=0;c<5;c++)if(g[row][c]==='1')m.box(2*x-left-(k*6+c+.5)*size,y+(6-row)*size,z,size*.88,size*.88,.06,col)}}
function wall(m,x,y,z,w,h,d,col){m.box(x,y,z,w,h,d,col);obstacles.push({x:x-w/2,z:z-d/2,w,d,h})}
function displayShoe(m,x,y,z,col,style=0){m.sphere(x,y+.045,z,.145,.05,.32,'#e5ded2',10,4);m.sphere(x,y+.13,z+.025,.133,.105,.28,col,10,5);if(style!==3)m.sphere(x,y+.19,z-.14,.12,style===1?.19:.115,.14,col,10,5);for(let i=0;i<3;i++)m.box(x,y+.207+i*.007,z+.03+i*.05,.15,.014,.025,'#e7d6c3')}
function shoeStore(m){let x=180,z=62;m.plane(x,.23,z,35,31,'#b9aaa0');wall(m,162.5,.22,z,.4,4.4,31,'#78656c');wall(m,197.5,.22,z,.4,4.4,31,'#78656c');wall(m,x,.22,46.6,35,4.4,.4,'#84757b');m.box(x,4.6,z,36,.4,32,'#514c5d');m.box(x,3.98,77.4,36,.62,.7,'#c57492');m.box(x,4.57,77.7,36,.12,.25,'#f1a3bf');sign(m,'BUTY',x,3.93,77.79,.105,'#ffe0e8');
 for(let px of [162.6,175,185,197.4])m.box(px,.22,77.2,.22,3.8,.32,'#635966');
 for(let px of [168.7,191.3]){m.box(px,.22,77.2,12,.48,.38,'#997783');m.box(px,3.7,77.2,12,.25,.35,'#655465');m.box(px,.70,77.2,11.8,.035,.15,'#af9da5')}
 let palette=['#c95b77','#5686ae','#d0a452','#745a89','#d2c8b8'];
 for(let side of [-1,1]){let xx=x+side*15;for(let level=0;level<4;level++){let yy=.65+level*.83;m.box(xx,yy,z,2.1,.10,25,'#a27a78');for(let k=0;k<8;k++){let zz=z-10.5+k*3;m.box(xx,yy+.10,zz,.8,.23,.95,choose(palette));displayShoe(m,xx,yy+.34,zz,choose(palette),(k+level)%4)}}}
 for(let zz of [55,68]){m.box(x,.24,zz,3.6,.82,2.6,'#755c64');m.box(x,1.06,zz,3.9,.12,2.9,'#d7b8ae');for(let k=-1;k<=1;k++)displayShoe(m,x+k*1.1,1.19,zz,choose(palette),k+1)}
 m.box(x,.24,48.5,8,1.0,1.9,'#86636b');m.box(x,1.24,48.5,8.2,.12,2.1,'#d2aaad');for(let k=-2;k<=2;k++)displayShoe(m,x+k*1.4,1.36,48.5,choose(palette),k+2);
}

function heartSign(m,x,y,z,scale,col){let rows=['01100110','11111111','11111111','11111111','01111110','00111100','00011000'];for(let r=0;r<rows.length;r++)for(let k=0;k<8;k++)if(rows[r][k]==='1')m.box(x+(k-3.5)*scale,y+(6-r)*scale,z,scale*.96,scale*.96,.12,'#ee67b5')}
function clubBuilding(m){let x=300,z=179;m.plane(x,.235,z,71,63,'#443b50');wall(m,264,.22,z,.5,6.6,63,'#4e4256');wall(m,336,.22,z,.5,6.6,63,'#4e4256');wall(m,x,.22,148,72,6.6,.5,'#493c55');wall(m,280,.22,210,32,6.6,.5,'#58445d');wall(m,320,.22,210,32,6.6,.5,'#58445d');m.box(x,6.7,z,73,.5,64,'#3b394b');m.box(x,5.6,210.4,12,1.15,.42,'#373751');sign(m,'LOUNGE',x,5.65,210.68,.145,'#65d6f5');heartSign(m,292.5,5.45,210.7,.23);
 obstacles.push({x:269.5,z:150,w:61,d:18,h:1.2});m.box(x,.24,159,61,.87,18,'#533f5d');m.box(x,1.11,159,61,.10,18,'#705471');m.box(x,1.18,168.1,60,.13,.2,'#ee67b5');
 for(let px of [278,300,322]){m.cylinder(px,1.2,159,3,.18,'#4c405b',24);m.cylinder(px,1.38,159,.09,5.3,'#b7b2c4',12);m.box(px,6.4,159,5,.12,.5,'#65d6f5')}
 // Dance floor with luminous inlays.
 for(let i=0;i<8;i++)for(let j=0;j<4;j++){let xx=284+i*4.5,zz=173+j*4.5;m.plane(xx,.25,zz,4.35,4.35,(i+j)%3===0?'#55486a':'#403c56');if((i+j)%4===0)m.plane(xx,.26,zz,.12,3.8,'#cf72f3')}
 // Bar, shelves, glassware and bottles.
 obstacles.push({x:328.5,z:170,w:5,d:30,h:1.6});m.box(331,.23,185,5,1.22,30,'#694456');m.box(330.8,1.45,185,5.6,.18,30.5,'#ac7882');m.box(328.25,.42,185,.10,.15,29,'#ee67b5');
 for(let j=0;j<3;j++){m.box(334.5,1.5+j*1.1,185,1.4,.13,27,'#745875');for(let k=0;k<12;k++){let zz=172.5+k*2.1;m.cylinder(334.3,1.65+j*1.1,zz,.18,.57,choose(['#7f9c87','#b08076','#8d82ad']),8,.13);m.cylinder(334.3,2.22+j*1.1,zz,.08,.23,'#d7c6a9',8)}}
 for(let zz of [174,181,188,195]){m.cylinder(326,.24,zz,.34,.07,'#4d4859',12);m.cylinder(326,.31,zz,.09,.75,'#817381',10);m.cylinder(326,1.06,zz,.43,.12,'#806578',16)}
 // Lounge booths and low tables.
 for(let zz of [177,190,202]){m.box(268,.24,zz,3.1,.48,7,'#704558');m.box(266.7,.7,zz,.65,.82,7,'#865166');m.cylinder(273,.24,zz,.42,.12,'#493e4e',12);m.cylinder(273,.36,zz,.12,.68,'#796276',10);m.cylinder(273,1.04,zz,1.5,.16,'#a17881',20)}
 for(let xx of [270,289,311,330]){m.box(xx,6.4,178,4,.12,.45,'#ee67b5');m.box(xx,6.4,197,4,.12,.45,'#65d6f5')}
}
function adultHouse(m){let x=540,z=301;m.plane(x,.235,z,42,38,'#a58c89');wall(m,520,.22,z,.42,4.2,38,'#88717f');wall(m,560,.22,z,.42,4.2,38,'#88717f');wall(m,x,.22,282,40,4.2,.42,'#816c78');wall(m,527.5,.22,320,15,4.2,.42,'#957987');wall(m,552.5,.22,320,15,4.2,.42,'#957987');m.box(x,4.4,z,42,.35,40,'#53465d');m.box(x,3.8,320.3,11,.4,.7,'#cf779c');heartSign(m,540,3.45,320.7,.15);
 for(let xx of [524,556])for(let zz of [290,303,314]){m.box(xx,.24,zz,3,.48,5,'#805269');m.box(xx+(xx<540?-1.25:1.25),.72,zz,.5,.75,5,'#9b6680');m.cylinder(xx+(xx<540?3:-3),.25,zz,.28,.7,'#6d5665',8);m.cylinder(xx+(xx<540?3:-3),.95,zz,1.1,.12,'#b78d99',12)}
 // Bedroom partition with an open doorway.
 wall(m,530,.24,299,17,3.8,.22,'#88717f');wall(m,550,.24,299,17,3.8,.22,'#88717f');
 m.box(540,3.5,299,3.2,.5,.22,'#88717f');
 // Bed in the rear bedroom.
 obstacles.push({x:537.9,z:286.2,w:4.2,d:5.6,h:.75});m.box(540,.25,289,4.2,.43,5.6,'#604353');m.box(540,.68,289,4,.28,5.3,'#d7c7c9');
 m.box(540,.95,287,4.3,1.25,.25,'#785569');
 for(let xx of [539,541])m.box(xx,.97,287.7,1.55,.22,1,'#eee0da');
 // Fitted sheet seams, bedside tables and warm lamps.
 for(let xx of [538.05,541.95])m.box(xx,.92,289,.035,.035,5.1,'#b49fae');
 for(let xx of [536.7,543.3]){
  m.box(xx,.25,287.9,1.3,.72,1.35,'#68495a');m.box(xx,.97,287.9,1.45,.12,1.5,'#ad8290');
  m.cylinder(xx,1.09,287.9,.26,.08,'#bca18a',14);m.cylinder(xx,1.17,287.9,.065,.5,'#bca18a',10);
  m.cylinder(xx,1.64,287.9,.41,.42,'#e1ae88',18,.25);
 }
 m.box(540,.24,292.7,7,.025,2.1,'#796475');
 for(let zz=291.8;zz<293.7;zz+=.23)m.box(540,.268,zz,6.6,.008,.025,'#a08697');
 for(let xx of [536.5,540,543.5]){
  m.box(xx,2.15,282.3,2.9,1.55,.18,'#553b50');m.box(xx,2.28,282.42,2.55,1.28,.08,'#ad8392');
  m.box(xx,2.5,282.48,1.8,.12,.04,'#d7ad98');
 }
 
 for(let xx of [526,540,554]){m.box(xx,3.95,284,3,.12,.35,'#ee67b5');m.box(xx,3.95,316,3,.12,.35,'#65d6f5')}
}
function pipeHouse(m){let x=420,z=302;m.plane(x,.235,z,44,40,'#b5a692');wall(m,398,.22,z,.42,3.8,40,'#b19b83');wall(m,442,.22,z,.42,3.8,40,'#b19b83');wall(m,x,.22,282,44,3.8,.42,'#b19b83');wall(m,406.5,.22,322,17,3.8,.42,'#a7917d');wall(m,433.5,.22,322,17,3.8,.42,'#a7917d');m.box(x,4.0,z,45,.4,41,'#685e64');m.quad([397,4.4,281],[397,4.4,323],[420,7,323],[420,7,281],'#7d6260');m.quad([420,7,281],[420,7,323],[443,4.4,323],[443,4.4,281],'#735858');m.quad([397,4.4,323],[443,4.4,323],[420,7,323],[420,7,323],'#a7917d');for(let wx of [406,434]){m.box(wx,1.3,322.3,5,1.9,.18,'#607e89');m.box(wx,1.2,322.45,5.4,.16,.36,'#d1b99b');m.box(wx,1.3,322.45,.12,1.9,.12,'#d1b99b')}m.box(420,.22,324,9,.12,3,'#9b8b7b');m.box(x,3.65,322.2,11,.25,.65,'#74656b');
 wall(m,425,.22,289,.32,3.5,13,'#b5a99b');wall(m,425,.22,312,.32,3.5,13,'#b5a99b');
 // Kitchen cabinets, countertop and sink.
 m.box(410,.24,285.5,19,.86,3.8,'#856855');m.box(410,1.10,285.5,19.5,.13,4,'#d7c6ae');m.box(407,1.24,285.5,3.2,.045,2.4,'#738e99');m.box(407,1.29,285.5,2.6,.035,1.8,'#4e7585');m.cylinder(407,1.25,284.5,.09,.65,'#b2bcc0',10);m.box(407,1.85,284.85,.16,.13,.8,'#b2bcc0');
 for(let k=0;k<6;k++){m.box(402+k*3,1.35,282.7,2.6,1.6,.8,'#a18a70');m.box(402+k*3,1.6,283.15,.55,.09,.13,'#c7c0af')}
 // Bathroom tiles, tool shelf and bath.
 for(let i=0;i<5;i++)for(let j=0;j<5;j++)m.plane(427.1+i*3, .25,284+j*3,2.93,2.93,(i+j)%2?'#a1b2b3':'#b4c0bc');
 m.box(435,.24,286,9,.6,3,'#c1c6c1');m.box(435,.85,286,8,.04,2.1,'#789ba4');m.box(437,.24,298,5,.95,2.2,'#947c65');m.box(437,1.19,298,5.3,.12,2.4,'#c5b39a');
 // Lounge furniture.
 m.box(402,.24,309,3.5,.58,8,'#738e8c');m.box(400.5,.78,309,.6,.75,8,'#5d7777');m.cylinder(408,.24,309,.3,.65,'#705a4c',10);m.cylinder(408,.89,309,1.7,.12,'#9b8066',18);
}
function plungerModel(m,x,z){m.cylinder(x,.27,z,.31,.26,'#a95d43',14,.13);m.cylinder(x,.50,z,.055,1.28,'#a38258',10);m.sphere(x,1.78,z,.09,.11,.09,'#c29b6d',10,5)}
function districtHouse(m,x,z,id){
 let wallCol=['#b5a28d','#a0a9a0','#b59c9c','#a0a6b8'][id%4],roof=['#735e58','#596b70','#765f6b'][id%3];
 let floor=['#bda88e','#a6b4aa','#c0aaa4'][id%3];
 m.plane(x,.24,z,24,24,floor);m.plane(x,.25,z+14,4,5,'#a69b8a');
 wall(m,x-12,.22,z,.35,4.2,24,wallCol);wall(m,x+12,.22,z,.35,4.2,24,wallCol);
 wall(m,x,.22,z-12,24,4.2,.35,wallCol);
 wall(m,x-6.75,.22,z+12,10.5,4.2,.35,wallCol);wall(m,x+6.75,.22,z+12,10.5,4.2,.35,wallCol);
 m.box(x,3.2,z+12,3,1.2,.35,wallCol);m.box(x,4.42,z,24.8,.28,24.8,roof);
 m.quad([x-12.4,4.7,z-12.4],[x-12.4,4.7,z+12.4],[x,7,z+12.4],[x,7,z-12.4],roof);
 m.quad([x,7,z-12.4],[x,7,z+12.4],[x+12.4,4.7,z+12.4],[x+12.4,4.7,z-12.4],roof);
 m.quad([x-12.4,4.7,z+12.4],[x+12.4,4.7,z+12.4],[x,7,z+12.4],[x,7,z+12.4],wallCol);
 m.box(x,3.25,z+12.6,4,.2,1.4,roof);m.cylinder(x+2,2.4,z+12.35,.14,.3,'#e9c78e',10);
 for(let xx of [x-7,x+7]){m.box(xx,1.3,z+12.22,3.3,1.7,.12,'#617e8a');m.box(xx,1.22,z+12.35,3.6,.12,.32,'#d4c1a8');m.box(xx,1.3,z+12.34,.10,1.7,.12,'#d4c1a8')}
 m.box(x-8,.25,z-4,4, .55,7,'#785e51');m.box(x-8,.8,z-4,4,.27,7,'#d2c2b5');m.box(x-8,.65,z-7.4,4,.8,.35,roof);
 m.box(x+5,.25,z-5,3.2,.85,2.4,'#806650');m.box(x+5,1.1,z-5,3.5,.15,2.7,'#b59a7d');
 m.box(x+5,1.25,z-5,1.1,.25,.8,'#718f9e');m.cylinder(x-3,.25,z+4,.22,.65,'#806650',10);m.cylinder(x-3,.9,z+4,1.2,.12,'#a48970',16);
 obstacles.push({x:x-10,z:z-7.5,w:4,d:7,h:1},{x:x+3.3,z:z-6.4,w:3.4,d:2.8,h:1.3},{x:x-1.5,z:z+11.8,w:3,d:.5,h:3,doorId:id});
}
curProps=null;
for(let ix=0;ix<NX;ix++)for(let iz=0;iz<NZ;iz++){
 let x=ix*SIZE,z=iz*SIZE,m=new Mesh(),pm=new Mesh(),props=curProps={trees:[],lamps:[],builds:[],park:false},obStart=obstacles.length;m.box(x+60,.02,z+60,92,.16,92,'#a4a8a2');m.plane(x+60,.185,z+60,88,88,'#929d98');
 if(districtBlocks.some(([a,b])=>ix===a&&iz===b)){
  let block=districtBlocks.findIndex(([a,b])=>ix===a&&iz===b);
  for(let j=0;j<4;j++){let id=block*4+j,h={id,x:x+36+(j%2)*46,z:z+34+Math.floor(j/2)*45,name:districtNames[id],age:24+(id*3)%15};districtHomes.push(h);districtHouse(m,h.x,h.z,id)}
 }
 else if(ix===4&&iz===2){adultHouse(m)}
 else if(ix===3&&iz===2){pipeHouse(m)}
 else if(ix===2&&iz===1){clubBuilding(m)}
 else if(ix===1&&iz===0){shoeStore(m)}
 else if((ix+iz*3)%9===3){props.park=true;m.plane(x+60,.20,z+60,83,83,'#63855f');m.plane(x+60,.215,z+60,8,83,'#b4a78b');m.plane(x+60,.22,z+60,83,7,'#b4a78b');for(let i=0;i<9;i++)addTree(pm,x+24+random()*72,z+24+random()*72);m.box(x+46,.25,z+55,3,.65,1,'#8e6e52');m.box(x+73,.25,z+66,3,.65,1,'#8e6e52')}
 else {let h=7+random()*29;if((ix+iz)%5===0)h+=17;if((ix+iz)%3===0){building(m,x+41,z+60,32,63,h,choose(wallColors),choose(roofColors));building(m,x+79,z+60,30,63,8+random()*24,choose(wallColors),choose(roofColors))}else building(m,x+60,z+60,68,67,h,choose(wallColors),choose(roofColors));}
 
 if(!(ix===1&&iz===0)&&!(ix===2&&iz===1)&&!(ix===3&&iz===2)&&!(ix===4&&iz===2))addTree(pm,x+19,z+25);addTree(pm,x+101,z+92);lamp(pm,x+17,z+94);lamp(pm,x+100,z+22);let low=new Mesh();low.box(x+60,.02,z+60,92,.16,92,'#a4a8a2');
 if((ix+iz*3)%9===3)low.plane(x+60,.20,z+60,83,83,'#63855f');
 for(let k=obStart;k<obstacles.length;k++){let o=obstacles[k];low.box(o.x+o.w/2,.2,o.z+o.d/2,o.w,o.h,o.d,'#778899');if(o.h>7)low.box(o.x+o.w/2,o.h+.2,o.z+o.d/2,o.w+.3,.4,o.d+.3,'#657780')}
 if(ix===1&&iz===0)low.box(180,4.6,62,36,.4,32,'#514c5d');if(ix===2&&iz===1)low.box(300,6.7,179,73,.5,64,'#3b394b');if(ix===3&&iz===2)low.box(420,4.4,302,45,2.6,41,'#685e64');if(ix===4&&iz===2)low.box(540,4.4,301,42,.35,40,'#53465d');
 chunks.push({x:x+60,z:z+60,props,p:upload(pm),g:upload(m),low:upload(low)});
}
buildingWorld=false;
// Camera and projection matrices.
function multiply(a,b){let o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o}
function perspective(fov,aspect,near,far){let f=1/Math.tan(fov/2),nf=1/(near-far);return new Float32Array([-f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0])}
function lookAt(eye,at){let z=norm(sub(eye,at)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-x.reduce((s,v,i)=>s+v*eye[i],0),-y.reduce((s,v,i)=>s+v*eye[i],0),-z.reduce((s,v,i)=>s+v*eye[i],0),1])}
const carColors=['#cb6657','#558da7','#d6ae5d','#768ea8','#9c779b','#b8c5c6','#628c77'];
const cars=[{x:120,z:130,yaw:0,color:'#e6ab60',speed:0,parked:true}];
for(let i=0;i<42;i++){let horizontal=i%2===0,dir=i%4<2?1:-1;cars.push({x:horizontal?random()*(W-20)+10:Math.floor(random()*(NX+1))*SIZE+dir*3,z:horizontal?Math.floor(random()*(NZ+1))*SIZE+dir*3:random()*(D-20)+10,yaw:horizontal?(dir>0?Math.PI/2:-Math.PI/2):(dir>0?0:Math.PI),color:choose(carColors),speed:6+random()*5,parked:false,axis:horizontal?'x':'z',dir})}
for(let i=0;i<32;i++){let horizontal=i%2===0;cars.push({x:horizontal?random()*(W-30)+15:Math.floor(random()*(NX+1))*SIZE+10,z:horizontal?Math.floor(random()*(NZ+1))*SIZE+10:random()*(D-30)+15,yaw:horizontal?Math.PI/2:0,color:choose(carColors),speed:0,parked:true})}
const walkers=[];for(let i=0;i<65;i++){let horizontal=i%2===0;walkers.push({x:horizontal?random()*(W-20)+10:Math.floor(random()*NX)*SIZE+16,z:horizontal?Math.floor(random()*NZ)*SIZE+16:random()*(D-20)+10,horizontal,dir:random()<.5?1:-1,color:choose(['#6e91a5','#aa7585','#b4996b','#659384','#7e80ac']),phase:random()*TAU})}
const companion={x:115,z:128,yaw:0,phase:0,soft:0,vel:0,follow:true,inside:false,name:'Nigola',age:26};
function nearCompanion(){return !companion.inside&&Math.hypot(companion.x-player.x,companion.z-player.z)<2.8}
const nightlife=[{x:274,z:223,name:'Maja',age:26,col:'#a45b83'},{x:289,z:224,name:'Ada',age:29,col:'#6f79a9'},{x:310,z:224,name:'Lena',age:25,col:'#a46b55'},{x:326,z:223,name:'Iga',age:31,col:'#685a89'}];
let selectedNight=null;
function nearNight(){return nightlife.find(n=>Math.hypot(n.x-player.x,n.z-player.z)<2.7)}
let player={x:118,z:125,yaw:0,car:null,name:'Gracz'},cameraYaw=0,camEye=[118,3,119.3],keys={},paused=false,mode='',cash=250,stage=0,round=0,clock=18*60+40,toastTimer,uiTick=0,anim=0,last=performance.now();
let playerUndressed=false;try{playerUndressed=localStorage.getItem('neon-undressed')==='true'}catch{}
let firstPerson=false;
let streamUntil=0,streamStart=0;
let waterUntil=0;
function toggleWater(){
 if(waterUntil){waterUntil=0;return}
 if(paused||player.car)return;
 waterUntil=performance.now()+4000;toast('K · Białe krople wody');
}
function drawWater(m,t){
 if(!waterUntil)return;if(t>=waterUntil){waterUntil=0;return}if(paused||player.car)return;
 let s=Math.sin(player.yaw),c=Math.cos(player.yaw),time=t/1000;
 let x=player.x+s*.65+c*.35,z=player.z+c*.65-s*.35;
 for(let i=0;i<14;i++){let u=(time*1.7+i/14)%1,d=u*.85;
  m.sphere(x+s*d,1.35+u*.32-u*u*1.48,z+c*d,.025,.035,.025,'#edf5ff',6,3);
 }
}
function startStream(){
 if(streamUntil===Infinity){streamUntil=0;return}
 if(paused||player.car||prone)return;
 streamStart=performance.now();streamUntil=Infinity;
}
function drawStream(m,t){
 if(t>=streamUntil||player.car||paused)return;
 let sx=Math.sin(player.yaw),sz=Math.cos(player.yaw),elapsed=(t-streamStart)/1000;
 for(let i=0;i<16;i++){
  let u=(i/16+elapsed*1.6)%1,dist=.24+u*1.05,y=.96-.92*u*u;
  m.sphere(player.x+sx*dist,y,player.z+sz*dist,.018,.024,.018,'#d7bc65',6,3);
 }
 ring(m,player.x+sx*1.29,player.z+sz*1.29,.30+Math.sin(elapsed*8)*.025,.075,'#c7ae62');
}
let worldHand=false,headTarget=null,headTurn=0,handReach=0,handSide=0;
function nearbyHead(){
 let list=[companion,...houseGuests.filter((n,i)=>i!==hiredGuest),...nightlife].filter(n=>n!==companion||!companion.inside);
 return list.filter(n=>distance(player,n)<2.7).sort((a,b)=>distance(player,a)-distance(player,b))[0]||null;
}
function toggleWorldHand(){if(paused||player.car)return;worldHand=!worldHand;headTarget=null;handReach=0;handSide=0;toast(worldHand?'Y · Sterowanie prawą dłonią':'Dłoń wyłączona')}
function toggleHead(){
 if(!worldHand)return;
 if(headTarget){headTarget=null;headTurn=0;return}
 let n=nearbyHead();if(!n||handReach<.55){toast('Zbliż dłoń do głowy postaci');return}
 headTarget=n;headTurn=0;toast('T · Puść uchwyt');
}
// Small movable objects share the same grab and release controls indoors and outdoors.
const movableProps=[
 {x:121,z:127,y:.32,r:.22,vy:0,kind:'box',col:'#ab825e'},
 {x:124,z:127,y:.25,r:.16,vy:0,kind:'ball',col:'#6ea7c1'},
 {x:539.95,z:289.15,y:1.13,r:.16,vy:0,kind:'ball',col:'#c18ca5'},
 {x:541.3,z:292.7,y:1.12,r:.16,vy:0,kind:'box',col:'#a77e68'}
];
let heldProp=null;
function worldHandPoint(){
 let s=Math.sin(cameraYaw),c=Math.cos(cameraYaw);
 return [player.x+s*(.35+handReach*1.35)+c*(.30+handSide*.55),.98+handReach*.42,player.z+c*(.35+handReach*1.35)-s*(.30+handSide*.55)];
}
function bedHandPoint(){
 let b=intimateScene,u=b.handU||0,v=b.handV||0,r=b.handReach||0;
 if(b.pose===3)return [540.115+r*.55,Math.max(1.02,1.45+v*.55),290.02+u*.36];
 return b.pose===1?[539.865+v*.45+r*.38,Math.max(1.08,1.38+v*.14-r*.18),288.98+u*(u<0?.80:.36)+r*1.35]:[540.115+v*.14,Math.max(1.08,1.40+v*.14),290.02+u*.36];
}
function currentHandPoint(){
 if(mode==='bedScene'&&intimateScene&&intimateScene.handMode)return bedHandPoint();
 if(worldHand&&!paused&&!player.car)return worldHandPoint();
 return null;
}
function bedOffset(key,anchor=null,limit=.18){
 let b=intimateScene,id=b.pose+':'+key,base=b.bedOffsets?.[id]||[0,0,0];
 if(!anchor||!b.handMode)return base;
 let p=bedHandPoint();return base.map((v,i)=>Math.max(-limit,Math.min(limit,v+p[i]-anchor[i])));
}
function saveBedGrab(){
 let b=intimateScene;if(!b?.bed)return;
 b.bedOffsets||={};
 for(let [key,anchor,limit] of [[b.jointGrab?.key,b.jointGrab?.anchor,.18],['head',b.headGrab?.anchor,.12],['arm',b.armGrab?b.armAnchor:null,.30]]){
  if(key&&anchor)b.bedOffsets[b.pose+':'+key]=bedOffset(key,anchor,limit);
 }
}
function toggleGrab(){
 if(headTarget){toggleHead();toast('T · Głowa puszczona');return}
 if(intimateScene?.headGrab){saveBedGrab();intimateScene.headGrab=null;toast('T · Głowa puszczona');return}
 if(intimateScene?.jointGrab){saveBedGrab();intimateScene.jointGrab=null;toast('T · Kończyna puszczona');return}
 if(intimateScene&&intimateScene.armGrab){saveBedGrab();intimateScene.armGrab=false;toast('T · Dłoń puszczona');return}
 if(heldProp){heldProp=null;toast('T · Przedmiot puszczony');return}
 let p=currentHandPoint();if(!p){toast('Najpierw włącz dłoń pod Y');return}
 if(mode==='bedScene'&&intimateScene?.pose===1&&Math.hypot(p[0]-540.08,p[1]-1.36,p[2]-288.26)<.30){
  intimateScene.headGrab={anchor:p.slice()};toast('T · Głowa złapana');return;
 }
 if(mode==='bedScene'&&intimateScene?.pose===3){
  if(Math.hypot(p[0]-540.59,p[1]-1.94,p[2]-289.8)<.25){intimateScene.headGrab={anchor:p.slice()};toast('T · Głowa złapana');return}
  let candidates=[-1,1].map(side=>{
   let a=[540.60,1.16,289.8+side*.14],b=[540.1725,1.16,289.8+side*.14],d=b.map((v,i)=>v-a[i]);
   let t=Math.max(0,Math.min(1,d.reduce((s,v,i)=>s+(p[i]-a[i])*v,0)/d.reduce((s,v)=>s+v*v,0)));
   return {side,dist:Math.hypot(...a.map((v,i)=>v+d[i]*t-p[i]))};
  }).sort((a,b)=>a.dist-b.dist);
  if(candidates[0].dist<.24){intimateScene.jointGrab={key:candidates[0].side<0?'leftThigh':'rightThigh',anchor:p.slice()};toast('T · Udo złapane');return}
 }
 if(mode!=='bedScene'&&worldHand&&handReach>=.55&&nearbyHead()){toggleHead();return}
 let near=movableProps.map(o=>({o,d:Math.hypot(o.x-p[0],o.y-p[1],o.z-p[2])})).sort((a,b)=>a.d-b.d)[0];
 if((!near||near.d>near.o.r+.22)&&intimateScene?.bed&&intimateScene.pose===1&&Math.hypot(p[0]-539.72,p[1]-1.42,p[2]-289.00)<.30){
  intimateScene.armGrab=true;intimateScene.armAnchor=p.slice();toast('T · Dłoń złapana');return;
 }
 if((!near||near.d>near.o.r+.22)&&intimateScene?.bed&&intimateScene.pose===1){
  let joints=[{key:'leftKnee',p:[540.06,1.14,290.49]},{key:'rightKnee',p:[540.32,1.14,290.49]}];
  for(let side of [-1,1]){
   let x=540.27+side*.13,a=[x,1.17,289.95],b=[x-.08,1.14,290.49],d=b.map((v,i)=>v-a[i]);
   let t=Math.max(0,Math.min(1,d.reduce((s,v,i)=>s+(p[i]-a[i])*v,0)/d.reduce((s,v)=>s+v*v,0)));
   joints.push({key:side<0?'leftThigh':'rightThigh',p:a.map((v,i)=>v+d[i]*t)});
  }
  let joint=joints.map(j=>({...j,d:Math.hypot(...j.p.map((v,i)=>v-p[i]))})).sort((a,b)=>a.d-b.d)[0];
  if(joint.d<.30){intimateScene.jointGrab={key:joint.key,anchor:p.slice()};toast(joint.key.includes('Thigh')?'T · Udo złapane':'T · Kolano złapane');return}
 }
 if(!near||near.d>near.o.r+.22){toast('Zbliż dłoń do ruchomego przedmiotu');return}
 heldProp=near.o;heldProp.vy=0;toast('T · Przedmiot złapany');
}
function updateProps(dt){
 let hand=currentHandPoint();if(heldProp&&!hand)heldProp=null;
 for(const p of movableProps){
  if(p===heldProp&&hand){[p.x,p.y,p.z]=hand;p.vy=0;continue}
  let onBed=p.x>537.9&&p.x<542.1&&p.z>286.2&&p.z<291.8;
  let floor=(onBed? .96 : .09)+p.r;
  p.vy-=9.8*dt;p.y+=p.vy*dt;if(p.y<floor){p.y=floor;p.vy=0}
 }
}
function drawProps(m){for(const p of movableProps){
 if(distance(player,p)>45)continue;
 if(p.kind==='ball')m.sphere(p.x,p.y,p.z,p.r,p.r,p.r,p.col,12,8);
 else m.box(p.x,p.y-p.r,p.z,p.r*2,p.r*2,p.r*2,p.col);
}}
function drawWorldHand(m){
 if(!worldHand||player.car||paused)return;
 let yaw=cameraYaw,s=Math.sin(yaw),c=Math.cos(yaw),n=headTarget||nearbyHead();
 if(headTarget&&distance(player,headTarget)>3){headTarget=null;headTurn=0;n=null}
 let shoulder=[player.x+c*.30,1.40,player.z-s*.30];
 let hand=worldHandPoint();
 let elbow=[(shoulder[0]+hand[0])/2+c*.12,(shoulder[1]+hand[1])/2-.16,(shoulder[2]+hand[2])/2-s*.12],o={x:0,z:0,yaw:0},skin='#ba886c';
 limb(m,o,shoulder,elbow,.11,.08,skin);m.sphere(...elbow,.08,.08,.08,skin,10,6);
 limb(m,o,elbow,hand,.08,.05,skin);m.sphere(...hand,.075,.09,.075,skin,12,8);
}
function showBindings(){show('help');$('#dialogBody').innerHTML='<h1>Sterowanie</h1><p>WASD · ruch · mysz · kamera · E · interakcja</p><p>N · pierwsza osoba · X · Shift Lock · Z · leżenie</p><p>Y · prawa dłoń · T · złap lub puść pobliską postać</p><p>G · przyklęknięcie · B · towarzyszka · U · strój · J · ustawienie modelu</p><p>1–5 · broń · Q · następna broń · lewy przycisk · strzał · prawy · celowanie · R · przeładowanie</p><p>M · mapa · Shift · bieg · spacja · hamulec · Esc · zamknij</p>'}
let prone=false,proneAmount=0;
function toggleProne(){
 if(paused||player.car)return;
 if(!prone&&blocked(player.x+Math.sin(player.yaw)*1.5,player.z+Math.cos(player.yaw)*1.5,.3)){toast('Za mało miejsca, żeby się położyć');return}
 prone=!prone;toast(prone?'Z · Wstań':'Pozycja stojąca');
}
function toggleFirstPerson(){if(paused)return;firstPerson=!firstPerson;toast(firstPerson?'Widok pierwszoosobowy':'Widok trzecioosobowy')}
let shiftLock=false;
function toggleShiftLock(){
 if(paused)return;
 shiftLock=!shiftLock;shiftLockButton.classList.toggle('selected',shiftLock);
 shiftLockButton.setAttribute('aria-pressed',String(shiftLock));
 toast(shiftLock?'Shift lock włączony':'Shift lock wyłączony');
}
const shiftLockButton=document.createElement('button');shiftLockButton.className='shift-lock-toggle';
shiftLockButton.textContent='X · Blokada kamery';shiftLockButton.setAttribute('aria-pressed','false');
shiftLockButton.onclick=toggleShiftLock;document.body.appendChild(shiftLockButton);
let avatarPose=false;try{avatarPose=localStorage.getItem('neon-avatar-pose')==='true'}catch{}
function toggleOutfit(){
 if(paused||player.car){toast('Zmień strój po wyjściu z menu lub pojazdu');return}
 playerUndressed=!playerUndressed;
 try{localStorage.setItem('neon-undressed',String(playerUndressed))}catch{}
 outfitButton.textContent=playerUndressed?'U · Ubierz się':'U · Zdejmij strój';
 toast(playerUndressed?'Strój zdjęty':'Strój założony');
}
const outfitButton=document.createElement('button');outfitButton.className='outfit-toggle';
outfitButton.textContent=playerUndressed?'U · Ubierz się':'U · Zdejmij strój';outfitButton.onclick=toggleOutfit;document.body.appendChild(outfitButton);
const jobs=[{pickup:[360,240],drop:[720,480]},{pickup:[240,600],drop:[960,720]},{pickup:[600,360],drop:[1200,840]},{pickup:[840,960],drop:[120,720]}];
function target(){return stage===0?[120,130]:stage===1?jobs[round%jobs.length].pickup:jobs[round%jobs.length].drop}
const houseGuests=[{x:532,z:297,yaw:1.4,name:'Nina',age:27},{x:541,z:300,yaw:2.7,name:'Ewa',age:30},{x:549,z:296,yaw:4,name:'Sara',age:28}];
let hiredGuest=-1,previousCompanion=null;
const kneelStates=new Map(),districtResidents=new Map(districtHomes.map(h=>[h.id,{x:h.x-3,z:h.z-1,yaw:Math.PI,name:h.name}]));
const changedOutfits=new Set();
function nearbyWomen(){
 let list=[...(!companion.inside?[companion]:[]),...houseGuests.filter((n,i)=>i!==hiredGuest),...nightlife,...districtResidents.values(),tenant,...walkers.filter(p=>!p.dead&&parseInt(p.color.slice(1,3),16)%2===0)];
 if(districtState.visitBackup)for(let h of districtHomes)if(h.name===companion.name)list=list.filter(n=>n!==districtResidents.get(h.id));
 return list;
}
function npcOutfit(n,variant){return changedOutfits.has(n)?'underwear|'+variant:variant}
function toggleNpcOutfit(){
 if(player.car||intimateScene)return;
 let n=nearbyWomen().filter(n=>distance(player,n)<3).sort((a,b)=>distance(player,a)-distance(player,b))[0];
 if(!n){toast('Podejdź bliżej postaci');return}
 if(changedOutfits.has(n)){changedOutfits.delete(n);toast('F · Strój założony')}
 else{changedOutfits.add(n);toast('F · Strój zdjęty')}
}
function kneelAmount(n){let s=kneelStates.get(n);if(!s)return 0;let t=Math.min(1,(performance.now()-s.start)/350),v=s.from+(s.to-s.from)*t;if(t===1&&s.to===0)kneelStates.delete(n);return v}
function kneelActive(n){return kneelAmount(n)>0||kneelStates.get(n)?.to===1}
function walkerYaw(p){return p.horizontal?(p.dir>0?Math.PI/2:-Math.PI/2):(p.dir>0?0:Math.PI)}
function toggleKneel(){
 if(player.car||intimateScene)return false;
 let candidates=nearbyWomen();
 let target=candidates.filter(n=>distance(player,n)<3).sort((a,b)=>distance(player,a)-distance(player,b))[0];
 if(!target){toast('Podejdź bliżej postaci');return false}
 let from=kneelAmount(target),to=kneelStates.get(target)?.to===1?0:1;
 if(walkers.includes(target))target.yaw=walkerYaw(target);
 kneelStates.set(target,{from,to,start:performance.now()});toast(to?'G · Postać kuca':'G · Postać wstaje');return true;
}
function drawKneel(m,n,variant,phase=0,soft=0){
 let start=m.data.length;human(m,n.x,n.z,n.yaw??Math.PI,phase,soft,variant);
 let amount=kneelAmount(n);
 if(!amount)return;
 let yaw=n.yaw??Math.PI,c=Math.cos(yaw),s=Math.sin(yaw);
 for(let i=start;i<m.data.length;i+=10){
  let dx=m.data[i]-n.x,dz=m.data[i+2]-n.z,y=m.data[i+1],lx=dx*c-dz*s,lz=dx*s+dz*c;
  let yy,zz;
  if(y>=.95){yy=y-.50;zz=lz}
  else if(y>=.52){let f=(y-.52)/.43;yy=.14+f*.31;zz=.18*(1-f)+lz}
  else{let f=Math.max(0,Math.min(1,(y-.10)/.42));yy=.10+f*.04;zz=-.32+f*.50+lz}
  m.data[i+1]=y+(yy-y)*amount;lz+=(zz-lz)*amount;
  m.data[i]=n.x+lx*c+lz*s;m.data[i+2]=n.z-lx*s+lz*c;
 }
}
const guestPrices=[400,500,600];
function saveGuestBooking(){try{localStorage.setItem('neon-guest-booking',JSON.stringify({index:hiredGuest,previousCompanion}))}catch{}}
function hireGuest(index){
 if(hiredGuest!==-1||bedroomTrip){toast('Najpierw zakończ bieżące spotkanie');return}
 if(cash<guestPrices[index]){toast('Brakuje pieniędzy');return}
 let guest=houseGuests[index];if(!guest)return;
 previousCompanion={...companion};hiredGuest=index;cash-=guestPrices[index];
 Object.assign(companion,{name:guest.name,age:guest.age,x:guest.x,z:guest.z,yaw:guest.yaw,follow:true,inside:false});
 bedroomTrip=true;waypoint=null;saveGuestBooking();saveStyle();close();saveProgress();toast(guest.name+' zgodziła się na spotkanie. Podejdź do łóżka i naciśnij E.');
}
function returnGuest(){
 if(districtState.visitBackup){Object.assign(companion,districtState.visitBackup);delete districtState.visitBackup;saveDistrict();return}
 if(hiredGuest<0)return;hiredGuest=-1;
 if(previousCompanion)Object.assign(companion,previousCompanion);
 else Object.assign(companion,{name:'Nigola',age:26,follow:false,inside:false,x:115,z:128});
 previousCompanion=null;saveGuestBooking();
}
function showGuestOffer(index){
 let guest=houseGuests[index];selectedNight=guest;show('guest');
 let body=$('#dialogBody');body.innerHTML='<h1>'+guest.name+'</h1><p>'+guest.age+' lat · Dom Nocy</p><p>„Mogę spędzić z Tobą chwilę w sypialni.”</p><div class="menu-actions"><button id="hireGuest">Zarezerwuj spotkanie · $'+guestPrices[index]+'</button><button id="guestCancel">Wróć</button></div>';
 $('#hireGuest').onclick=()=>hireGuest(index);$('#guestCancel').onclick=close;
}
let bedroomTrip=false,bedBlur=true;
let danceMode=false,plumb=-1,pumpCount=0,intimateMoments=0,intimateScene=null,extraJob=null,extraStep=0,extraTime=0;
function plumbActive(){return plumb>=0&&plumb<5}
function inPipeHouse(){return !player.car&&player.x>398&&player.x<442&&player.z>282&&player.z<322}
const pipeStops=[[418,312],[437,299],[407,288],[407,288],[418,312]];
function pipeTarget(){return pipeStops[Math.max(0,Math.min(4,plumb))]}
function closeTo(p,r=3){return !player.car&&Math.hypot(player.x-p[0],player.z-p[1])<r}
function inClub(){return player.x>264&&player.x<336&&player.z>148&&player.z<210&&!player.car}
let waypoint=null,shoe='street',ownedShoes=['street'];
try{let saved=JSON.parse(localStorage.getItem('neon-nigola-style')||'{}');if(Array.isArray(saved.owned))ownedShoes=saved.owned;if(saved.shoe)shoe=saved.shoe;if(Number.isFinite(saved.cash))cash=saved.cash}catch{}
const footwear=[
 {id:'street',name:'Street 01',type:'Sneakersy',color:'#d8d1c2',price:0,shape:0},
 {id:'coral',name:'Coral Runner',type:'Biegowe',color:'#e77384',price:100,shape:0},
 {id:'ocean',name:'Ocean High',type:'Koszykarskie',color:'#5d9cce',price:180,shape:1},
 {id:'gold',name:'Gold Classic',type:'Retro wysokie',color:'#d8ad58',price:350,shape:1},
 {id:'retro',name:'Retro Low',type:'Retro',color:'#ad816a',price:140,shape:0},
 {id:'lime',name:'Pulse Lime',type:'Biegowe',color:'#a7c95f',price:160,shape:0},
 {id:'boot',name:'Urban Boots',type:'Botki',color:'#59453c',price:210,shape:2},
 {id:'sand',name:'Coast Slides',type:'Sandały',color:'#c39082',price:75,shape:3}];
let shopSelection=shoe;

function saveStyle(){try{localStorage.setItem('neon-nigola-style',JSON.stringify({shoe,owned:ownedShoes,cash}))}catch{}}
function shoeColor(){return (footwear.find(f=>f.id===shoe)||footwear[0]).color}
function inShop(){return player.x>162&&player.x<198&&player.z>46&&player.z<87&&!player.car}
const extraRoutes={race:[[600,480],[840,480],[840,720],[600,720],[600,480]],taxi:[[360,600],[480,600],[720,840]],photo:[[240,360],[480,240],[960,480],[1080,720]]};
function extraTarget(){return extraJob?extraRoutes[extraJob][Math.min(extraStep+1,extraRoutes[extraJob].length-1)]:null}
function navTarget(){return bedroomTrip?(!player.car&&player.x>522&&player.x<558&&player.z>282&&player.z<320?[540,290]:nightHouse):districtGoal()||rpGoal()||weaponGoal()|| (plumbActive()?pipeTarget():extraJob?extraTarget():(waypoint||target()))}
function startExtra(job){if(plumbActive()){toast('Najpierw dokończ pracę hydraulika');return}if((job==='race'||job==='taxi')&&!player.car){toast('Potrzebujesz samochodu');return}extraJob=job;extraStep=0;extraTime=job==='race'?100:0;waypoint=null;saveProgress();toast(job==='race'?'Wyścig rozpoczęty!':job==='taxi'?'Pasażer wsiadł. Jedź do celu.':'Sesja zdjęciowa rozpoczęta')}
function finishExtra(){let reward=extraJob==='race'?1200:extraJob==='taxi'?650:800;cash+=reward;extraJob=null;extraStep=0;extraTime=0;saveStyle();saveProgress();toast('Zlecenie ukończone! +$'+reward)}
function advanceExtra(){extraStep++;if(extraStep>=extraRoutes[extraJob].length-1){finishExtra();return}saveProgress();toast('Punkt zaliczony!')}

function toast(s){let t=$('#toast');t.textContent=s;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2100)}
function distance(a,b){return Math.hypot(a.x-b.x,a.z-b.z)}
function blocked(x,z,r=0){if(x<r||z<r||x>W-r||z>D-r)return true;for(const b of obstacles){if(b.doorId!==undefined&&districtUnlocked.has(b.doorId))continue;if(x+r>b.x&&x-r<b.x+b.w&&z+r>b.z&&z-r<b.z+b.d)return true}return false}
function move(o,dx,dz,r){let hit=false;if(!blocked(o.x+dx,o.z,r))o.x+=dx;else hit=true;if(!blocked(o.x,o.z+dz,r))o.z+=dz;else hit=true;return hit}
// Horizontal oriented rectangles for vehicles and axis-aligned buildings.
let collisionGrid=null;const collisionCell=40;
function collisionIndex(){
 if(collisionGrid)return;collisionGrid=new Map();
 for(const b of obstacles)for(let ix=Math.floor(b.x/collisionCell);ix<=Math.floor((b.x+b.w)/collisionCell);ix++)
 for(let iz=Math.floor(b.z/collisionCell);iz<=Math.floor((b.z+b.d)/collisionCell);iz++){
  let key=ix+','+iz;if(!collisionGrid.has(key))collisionGrid.set(key,[]);collisionGrid.get(key).push(b);
 }
}
function nearbyWalls(x,z,r){
 collisionIndex();let result=new Set();
 for(let ix=Math.floor((x-r)/collisionCell);ix<=Math.floor((x+r)/collisionCell);ix++)
 for(let iz=Math.floor((z-r)/collisionCell);iz<=Math.floor((z+r)/collisionCell);iz++)
 for(const b of collisionGrid.get(ix+','+iz)||[])result.add(b);
 return result;
}
function carRect(c){let a=c.yaw||0;return {x:c.x,z:c.z,u:[Math.cos(a),-Math.sin(a)],v:[Math.sin(a),Math.cos(a)],w:.94,l:2.06}}
function wallRect(b){return {x:b.x+b.w/2,z:b.z+b.d/2,u:[1,0],v:[0,1],w:b.w/2,l:b.d/2}}
function rectContact(a,b){
 let dx=a.x-b.x,dz=a.z-b.z,best=Infinity,n=null;
 for(const axis of [a.u,a.v,b.u,b.v]){
  let [x,z]=axis,d=dx*x+dz*z;
  let ra=a.w*Math.abs(a.u[0]*x+a.u[1]*z)+a.l*Math.abs(a.v[0]*x+a.v[1]*z);
  let rb=b.w*Math.abs(b.u[0]*x+b.u[1]*z)+b.l*Math.abs(b.v[0]*x+b.v[1]*z);
  let overlap=ra+rb-Math.abs(d);if(overlap<=0)return null;
  if(overlap<best){best=overlap;let sign=d>=0?1:-1;n=[x*sign,z*sign]}
 }
 return {x:n[0],z:n[1],depth:best};
}
function circleCarHit(x,z,r,c){
 let a=carRect(c),dx=x-a.x,dz=z-a.z,u=dx*a.u[0]+dz*a.u[1],v=dx*a.v[0]+dz*a.v[1];
 let du=u-Math.max(-a.w,Math.min(a.w,u)),dv=v-Math.max(-a.l,Math.min(a.l,v));
 return du*du+dv*dv<r*r;
}
function footCarBlocked(x,z,r){
 if(player.car&&circleCarHit(x,z,r,player.car))return true;
 for(const c of cars)if(distance({x,z},c)<3.2&&circleCarHit(x,z,r,c))return true;
 return false;
}
const cartoonSplashes=[];
function npcBump(nx,nz){
 let actors=[...walkers,...nightlife,...houseGuests,...districtResidents.values(),tenant,...(!companion.inside?[companion]:[])];
 for(let n of actors){let next=Math.hypot(nx-n.x,nz-n.z),old=Math.hypot(player.x-n.x,player.z-n.z);
  if(!n.dead&&next<.62&&next<old)return true;
 }return false;
}
function updateCartoonSplashes(dt){
 for(let i=cartoonSplashes.length-1;i>=0;i--){let p=cartoonSplashes[i];p.life-=dt;if(p.life<=0){cartoonSplashes.splice(i,1);continue}
  p.x+=p.vx*dt;p.z+=p.vz*dt;p.vy-=5*dt;p.y+=p.vy*dt;
  if(p.y<.27){p.y=.27;p.vy=0;p.vx*=.8;p.vz*=.8}
 }
}
function drawCartoonSplashes(m){for(let p of cartoonSplashes){let r=p.size*Math.min(1,p.life*3);m.sphere(p.x,p.y,p.z,r,p.vy===0?r*.20:r*1.35,r,'#c83c52',7,4)}}
function vehicleContact(c){
 let a=carRect(c),ex=Math.abs(a.u[0])*a.w+Math.abs(a.v[0])*a.l,ez=Math.abs(a.u[1])*a.w+Math.abs(a.v[1])*a.l;
 if(c.x-ex<0)return {x:1,z:0};if(c.x+ex>W)return {x:-1,z:0};
 if(c.z-ez<0)return {x:0,z:1};if(c.z+ez>D)return {x:0,z:-1};
 for(const b of nearbyWalls(c.x,c.z,3)){let hit=rectContact(a,wallRect(b));if(hit)return hit}
 for(const other of cars){if(other===c||distance(c,other)>4.8)continue;let hit=rectContact(a,carRect(other));if(hit)return hit}
 if(player.car&&player.car!==c&&distance(c,player.car)<4.8){let hit=rectContact(a,carRect(player.car));if(hit)return hit}
 for(const p of walkers){if(p.dead||distance(c,p)>3.2)continue;
  let dx=p.x-c.x,dz=p.z-c.z,u=dx*a.u[0]+dz*a.u[1],v=dx*a.v[0]+dz*a.v[1];
  if(Math.abs(u)<a.w+.28&&Math.abs(v)<a.l+.28)return {x:-a.u[0]*Math.sign(u||1),z:-a.u[1]*Math.sign(u||1)};
 }
 return null;
}
function driveMove(c,dx,dz,turn=0){
 let steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.28)),hit=null;
 for(let i=0;i<steps;i++){
  let ox=c.x,oz=c.z,oy=c.yaw;c.yaw+=turn/steps;c.x+=dx/steps;c.z+=dz/steps;
  let h=vehicleContact(c);if(!h)continue;hit=h;c.x=ox;c.z=oz;c.yaw=oy;
  // Try sliding along the surface after a glancing impact.
  let dot=dx*h.x+dz*h.z,tx=(dx-dot*h.x)/steps,tz=(dz-dot*h.z)/steps;
  c.x+=tx;c.z+=tz;if(vehicleContact(c)){c.x=ox;c.z=oz}
  break;
 }
 return hit;
}
function nearestCar(){let best=null,dd=5.6;for(const c of cars){if(c.wreck)continue;let d=distance(player,c);if(d<dd){best=c;dd=d}}return best}
function angleDiff(a,b){return Math.atan2(Math.sin(b-a),Math.cos(b-a))}
const districtTitles=[
 ['Zaginiony rejestr','Paczka dla sąsiadki','Naprawa terminala'],['Sygnał z dachu','Zapasowe klucze','Pamiątkowe zdjęcie'],
 ['Cichy telefon','Dostawa dokumentów','Kontrola licznika'],['Kwiaty na balkon','Zgubiony notes','Nowa antena'],
 ['Ślad w archiwum','Przesyłka archiwum','Kalibracja skanera'],['Sąsiedzka pomoc','Herbata dla Oli','Naprawa lampy'],
 ['Stary aparat','Album rodzinny','Test radia'],['List bez adresu','Zwrot książki','Sprawdzenie routera'],
 ['Nocny nadajnik','Transport modułu','Reset konsoli'],['Części do roweru','Paczka części','Pomiar baterii'],
 ['Miejski reportaż','Dostawa zdjęć','Ustawienie projektora'],['Dźwięk w piwnicy','Płyta demo','Test głośników'],
 ['Światła miasta','Dostawa kluczy','Test sieci'],['Zielony dach','Nasiona dla sąsiada','Kontrola pompy'],
 ['Ostatni świadek','Przekaż zapiski','Synchronizacja zegara'],['Nowy świt','Powrót przesyłki','Uruchomienie panelu']
];
const storyChapters=[
 'Rozdział I · Zaginiony rejestr','Rozdział II · Ślad w archiwum','Rozdział III · Nocny nadajnik','Rozdział IV · Światła miasta'
];
const storyText=[
 'Od tygodnia część ulic tonie w ciemności. Ola odkryła, że z rejestru miejskich dostaw zniknęły lampy zamówione dla mieszkańców. Sprawdź terminal i przekaż zapis do archiwum.',
 'Archiwistka znalazła dwie sprzeczne listy dostaw. Ktoś przeniósł sprzęt do starej stacji na obrzeżach. Odczytaj skaner i dostarcz wynik ekipie nadajnika.',
 'Nadajnik milknie każdej nocy. Jego zapisy wyjaśnią, dlaczego stacja nadal pobiera energię. Sprawdź konsolę i przekaż odczyt ekipie oświetlenia.',
 'Okazało się, że lampy trafiły do nieczynnej stacji po awarii sieci. Mieszkańcy przygotowali plan ich odzyskania. Sprawdź ostatni panel i przekaż wyniki Oli.'
];
const storyEndings=[
 'Archiwum potwierdza brak dostawy. W rejestrze pozostał adres starej stacji. Rozdział II jest dostępny w domu nr 5.',
 'Lista ze stacji ujawnia nocne transporty. Ekipa nadajnika czeka w domu nr 9.',
 'Odczyt wskazuje awarię zasilania. Zespół w domu nr 13 przygotowuje ponowne uruchomienie.',
 'Wieczorem światła wracają na ulice. Sąsiedzi organizują spotkanie, a ty możesz dalej wykonywać zlecenia w mieście. Historia ukończona.'
];
function showStoryEnding(c){show('districtStory');let body=$('#dialogBody');body.innerHTML='<h1>'+storyChapters[c]+'</h1><p>'+storyEndings[c]+'</p><div class="menu-actions"><button id="storyContinue">Kontynuuj</button></div>';$('#storyContinue').onclick=close}
function homeById(id){return districtHomes.find(h=>h.id===id)}
function questId(home,slot){return home*3+slot}
function chapterOf(home,slot){return slot===0&&home%4===0?home/4:-1}
function questAvailable(home,slot){let c=chapterOf(home,slot);return c<=0||districtState.done.includes(questId((c-1)*4,0))}
function questRecipient(q){return (q.home+(chapterOf(q.home,q.slot)>=0?4:1))%16}
function districtGoal(){let route=homeById(districtState.route);if(route)return [route.x,route.z+14];let q=districtState.active;if(!q)return null;let h=homeById(q.step===0?q.home:questRecipient(q));if(!h)return null;return q.step===0?[h.x+5,h.z-5]:[h.x-3,h.z-1]}
function districtJournal(){
 show('districtJournal');let body=$('#dialogBody');body.innerHTML='<h1>Dziennik dzielnicy</h1><p>16 domów · 48 zleceń · 4 rozdziały historii</p><div id="districtJournalList"></div><div class="menu-actions"><button id="districtJournalClose">Zamknij</button></div>';
 let list=body.querySelector('#districtJournalList');
 if(districtState.active){let q=districtState.active,h=homeById(q.home),p=document.createElement('p');p.textContent='Aktywne: '+districtTitles[q.home][q.slot]+' · '+(q.step===0?'Sprawdź punkt w domu '+h.name:'Przekaż wynik mieszkańcowi '+homeById(questRecipient(q)).name);list.appendChild(p)}
 let route=document.createElement('button');route.textContent='Pokaż trasę aktywnego zadania';route.disabled=!districtState.active;route.onclick=()=>{delete districtState.route;saveDistrict();close();toast('Cel zadania jest zaznaczony na mapie')};list.appendChild(route);
 for(let c=0;c<4;c++){let p=document.createElement('p');p.textContent=storyChapters[c]+' · '+(districtState.done.includes(questId(c*4,0))?'ukończony':questAvailable(c*4,0)?'dostępny':'zablokowany');list.appendChild(p)}
 let p=document.createElement('p');p.textContent='Ukończone zlecenia '+districtState.done.length+' / 48. Zlecenia wybierasz w rozmowach z mieszkańcami.';list.appendChild(p);
 let homes=document.createElement('div');homes.className='menu-actions';list.appendChild(homes);
 for(let h of [...districtHomes].sort((a,b)=>a.id-b.id)){let b=document.createElement('button');b.textContent=(h.id+1)+'. '+h.name;b.onclick=()=>{districtState.route=h.id;saveDistrict();close();toast('Wyznaczono trasę do domu '+h.name)};homes.appendChild(b)}
 $('#districtJournalClose').onclick=close;
}
function districtActivity(h,q){
 show('districtActivity');let body=$('#dialogBody'),c=chapterOf(q.home,q.slot);
 body.innerHTML='<h1>'+districtTitles[q.home][q.slot]+'</h1><p id="activityText"></p><div class="menu-actions" id="activityChoices"></div>';
 let choices=$('#activityChoices'),label=$('#activityText');
 const finish=()=>{q.step=1;saveDistrict();close();toast('Gotowe. Przekaż wynik do domu '+homeById(questRecipient(q)).name)};
 const choice=(name,fn)=>{let b=document.createElement('button');b.textContent=name;b.onclick=fn;choices.appendChild(b)};
 if(q.slot===0){let code=['▲ ● ■','■ ▲ ●','● ■ ▲','▲ ■ ●'][(q.home+1)%4];label.textContent='Odczytaj zapis terminala. Wybierz identyczną sekwencję znaków: '+code;
  let opts=[code,'● ▲ ■','■ ● ▲'].filter((v,i,a)=>a.indexOf(v)===i);for(let s of opts)choice(s,()=>s===code?finish():toast('Spróbuj ponownie'));
 }else if(q.slot===1){label.textContent='Przygotuj przesyłkę. Wybierz zawartość wskazaną w zamówieniu: dokumenty.';for(let s of ['Narzędzia','Dokumenty','Części'])choice(s,()=>s==='Dokumenty'?finish():toast('Sprawdź zamówienie'));
 }else{label.textContent='Skalibruj urządzenie. Ustaw odczyt na 60.';let slider=document.createElement('input');slider.type='range';slider.min=0;slider.max=100;slider.value=25;let value=document.createElement('span');value.textContent='25';slider.oninput=()=>value.textContent=slider.value;choices.append(slider,value);choice('Zatwierdź',()=>Number(slider.value)===60?finish():toast('Ustaw wartość 60'))}
 choice('Zamknij',close);
}
function districtDoor(h){
 show('districtDoor');let body=$('#dialogBody');body.innerHTML='<h1>Dom · '+h.name+'</h1><p>Drzwi są zamknięte. Możesz zapukać lub użyć siły w grze.</p><div class="menu-actions"><button id="knock">Zapukaj</button><button id="forceDoor">Wyważ drzwi</button><button id="doorCancel">Odejdź</button></div>';
 const open=()=>{districtUnlocked.add(h.id);saveDistrict();close();toast('Wejście otwarte')};$('#knock').onclick=open;$('#forceDoor').onclick=open;$('#doorCancel').onclick=close;
}
function districtResident(h){
 show('districtResident');let body=$('#dialogBody');body.innerHTML='<h1>'+h.name+'</h1><p>'+h.age+' lat · mieszkaniec dzielnicy</p><div class="menu-actions" id="districtChoices"></div>';
 let choices=body.querySelector('#districtChoices'),q=districtState.active;
 const button=(label,fn,disabled=false)=>{let b=document.createElement('button');b.textContent=label;b.disabled=disabled;b.onclick=fn;choices.appendChild(b)};
 if(q&&q.step===1&&questRecipient(q)===h.id){button('Oddaj wynik · $'+(180+q.home*15+q.slot*40),()=>{let reward=180+q.home*15+q.slot*40,c=chapterOf(q.home,q.slot);cash+=reward;districtState.done.push(questId(q.home,q.slot));districtState.active=null;saveDistrict();saveProgress();if(c>=0)showStoryEnding(c);else close();toast('Zadanie ukończone! +$'+reward)});}
 for(let slot=0;slot<3;slot++){let id=questId(h.id,slot),c=chapterOf(h.id,slot),done=districtState.done.includes(id),available=questAvailable(h.id,slot);button((c>=0?'Historia · ':'')+districtTitles[h.id][slot]+(done?' ✓':''),()=>{
  if(districtState.active){toast('Najpierw ukończ aktywne zadanie');return}
  let text=c>=0?storyText[c]:'Sprawdź '+['terminal','przesyłkę','urządzenie'][slot]+' w domu i przekaż wynik do sąsiedniego domu.';
  body.innerHTML='<h1>'+districtTitles[h.id][slot]+'</h1><p>'+text+'</p><div class="menu-actions"><button id="acceptDistrict">Przyjmij</button><button id="backDistrict">Wróć</button></div>';
  $('#acceptDistrict').onclick=()=>{districtState.active={home:h.id,slot,step:0};saveDistrict();close();toast('Cel zadania zaznaczony na mapie')};$('#backDistrict').onclick=()=>districtResident(h);
 },done||!available);}
 button('Zaproś na odpoczynek',()=>{
  if(bedroomTrip||hiredGuest!==-1||districtState.visitBackup){toast('Najpierw zakończ bieżące spotkanie');return}
  districtState.visitBackup={...companion};Object.assign(companion,{name:h.name,age:h.age,x:h.x-3,z:h.z-1,follow:true,inside:false});bedroomTrip=true;waypoint=null;saveDistrict();close();saveProgress();toast(h.name+' zgadza się. Jedźcie do Domu Nocy.');
 });button('Do widzenia',close);
}
function districtInteract(){
 if(player.car)return false;
 for(let h of districtHomes){
  if(!districtUnlocked.has(h.id)&&Math.hypot(player.x-h.x,player.z-(h.z+12))<3){districtDoor(h);return true}
  let q=districtState.active;
  if(q&&q.step===0&&q.home===h.id&&Math.hypot(player.x-(h.x+5),player.z-(h.z-5))<3){districtActivity(h,q);return true}
  if(Math.hypot(player.x-(h.x-3),player.z-(h.z-1))<2.5){if(districtState.route===h.id){delete districtState.route;saveDistrict()}districtResident(h);return true}
 }return false;
}
const rpGoods=[{name:'Neonowy pył',cost:65},{name:'Mgła X',cost:95},{name:'Kryształ Z',cost:130}];
const rpStations=Array.from({length:36},(_,id)=>{
 let block=(id*37+13)%120,ix=block%12,iz=Math.floor(block/12),x=ix*120+28,z=iz*120+16;
 for(let [dx,dz] of [[28,16],[60,16],[90,16],[16,60]]){x=ix*120+dx;z=iz*120+dz;if(!blocked(x,z,2))break}
 return {id,x,z,type:id<18?'work':id<26?'buyer':id<32?'courier':'locker'};
});
let rpState={inventory:[0,0,0],storage:[0,0,0],jobs:{},delivery:null,route:null,completed:0};
try{let s=JSON.parse(localStorage.getItem('gtp-rp-market-v1')||'null');if(s)rpState={...rpState,...s}}catch{}
function saveRp(){try{localStorage.setItem('gtp-rp-market-v1',JSON.stringify(rpState))}catch{}saveStyle();saveProgress()}
function rpGoal(){let id=rpState.route??rpState.delivery?.to;let s=rpStations[id];return s?[s.x,s.z]:null}
function rpPrice(id,good){return Math.round(rpGoods[good].cost*(1.55+((id*7+good*3)%9)*.055))}
function rpJournal(){
 show('rpJournal');let body=$('#dialogBody');body.innerHTML='<h1>Rynek RP</h1><p>36 punktów w mieście · ukończone dostawy '+rpState.completed+'</p><p id="rpInventory"></p><div class="menu-actions" id="rpRoutes"></div>';
 $('#rpInventory').textContent=rpGoods.map((g,i)=>g.name+' · '+rpState.inventory[i]).join(' | ');
 let list=$('#rpRoutes'),names={work:'Warsztat',buyer:'Skup',courier:'Kurier',locker:'Magazyn'};
 for(let s of rpStations){let b=document.createElement('button');b.textContent=names[s.type]+' '+(s.id+1);b.onclick=()=>{rpState.route=s.id;saveRp();close();toast('Wyznaczono trasę do punktu '+(s.id+1))};list.appendChild(b)}
 let clear=document.createElement('button');clear.textContent='Wyczyść trasę';clear.onclick=()=>{rpState.route=null;saveRp();close()};list.appendChild(clear);
}
function rpStationMenu(s){
 show('rpStation');let body=$('#dialogBody'),names={work:'Warsztat',buyer:'Skup',courier:'Kurier',locker:'Magazyn'};
 const draw=()=>{
  body.innerHTML='<h1>'+names[s.type]+' '+(s.id+1)+'</h1><p>Fikcyjna gospodarka RP · saldo $'+cash+'</p><div class="menu-actions" id="rpActions"></div>';
  let list=$('#rpActions');const button=(label,fn,disabled=false)=>{let b=document.createElement('button');b.textContent=label;b.disabled=disabled;b.onclick=()=>{fn();saveRp();draw()};list.appendChild(b)};
  if(s.type==='work'){
   let job=rpState.jobs[s.id];
   if(job){let seconds=Math.max(0,Math.ceil((job.ready-Date.now())/1000));if(seconds>0){let p=document.createElement('p');p.id='rpTimer';p.textContent='Partia w toku · '+seconds+' s';list.appendChild(p)}else button('Odbierz '+rpGoods[job.good].name,()=>{rpState.inventory[job.good]++;delete rpState.jobs[s.id]},rpState.inventory.reduce((a,b)=>a+b,0)>=30)}
   else rpGoods.forEach((g,i)=>button('Rozpocznij partię · '+g.name+' · $'+g.cost,()=>{cash-=g.cost;rpState.jobs[s.id]={good:i,ready:Date.now()+15000}},cash<g.cost));
  }else if(s.type==='buyer'){
   rpGoods.forEach((g,i)=>button('Sprzedaj 1 · '+g.name+' · $'+rpPrice(s.id,i),()=>{rpState.inventory[i]--;cash+=rpPrice(s.id,i)},rpState.inventory[i]<1));
   if(rpState.delivery?.to===s.id)button('Oddaj przesyłkę · $'+rpState.delivery.reward,()=>{cash+=rpState.delivery.reward;rpState.completed++;rpState.delivery=null;rpState.route=null});
  }else if(s.type==='courier'){
   if(rpState.delivery){let d=rpState.delivery;button('Trasa do skupu '+(d.to+1),()=>{rpState.route=d.to})}
   else{let to=18+(s.id*3+rpState.completed)%8;button('Przyjmij dostawę · $'+(350+(s.id-26)*35),()=>{rpState.delivery={to,reward:350+(s.id-26)*35};rpState.route=to})}
  }else{
   rpGoods.forEach((g,i)=>{button('Schowaj 1 · '+g.name,()=>{rpState.inventory[i]--;rpState.storage[i]++},rpState.inventory[i]<1);button('Odbierz 1 · '+g.name,()=>{rpState.storage[i]--;rpState.inventory[i]++},rpState.storage[i]<1||rpState.inventory.reduce((a,b)=>a+b,0)>=30)});
  }
  let b=document.createElement('button');b.textContent='Zamknij';b.onclick=close;list.appendChild(b);
 };
 draw();
 if(s.type==='work'){let timer=setInterval(()=>{if(mode!=='rpStation'){clearInterval(timer);return}let job=rpState.jobs[s.id];if(!job)return;let el=$('#rpTimer');if(el&&job.ready<=Date.now())draw();else if(el)el.textContent='Partia w toku · '+Math.ceil((job.ready-Date.now())/1000)+' s'},500)}
}
function rpInteract(){if(player.car)return false;let s=rpStations.find(s=>Math.hypot(s.x-player.x,s.z-player.z)<3.6);if(!s)return false;rpState.route=null;saveRp();rpStationMenu(s);return true}
function drawRpStation(m,s){
 let col={work:'#65c8c0',buyer:'#e6ab60',courier:'#8bb6df',locker:'#b798cf'}[s.type],x=s.x,z=s.z;
 m.plane(x,.26,z,4.4,4.4,'#596b70');m.box(x,.26,z-1.6,2.7,.85,1.1,'#455764');m.box(x,1.11,z-1.6,2.8,.12,1.2,col);
 m.box(x,1.23,z-1.7,.9,.65,.16,'#334956');m.box(x,1.32,z-1.60,.72,.44,.03,col);
 m.cylinder(x-1.6,.26,z-1.6,.07,2.5,'#72878a',8);m.sphere(x-1.6,2.85,z-1.6,.20,.20,.20,col,10,6);
 if(rpState.route===s.id||rpState.delivery?.to===s.id)ring(m,x,z,2.5,.28,col);
}
function interact(){if(paused)return;
 if(armoryNear()){if(waypoint===armoryPoint)waypoint=null;showArmory();return}
 {let s=nearStore();if(s){openStore(s);return}}
 if(rpInteract())return;
 if(districtInteract())return;
 let near=(p,r=5)=>Math.hypot(player.x-p[0],player.z-p[1])<r;
 if(bedroomTrip&&!player.car&&player.x>522&&player.x<558&&player.z>282&&player.z<320&&near([540,290],3)){
 if(!nearCompanion()){toast('Poczekaj na Nigolę');return}
 release();player.x=540;player.z=290;player.yaw=Math.PI/2;intimateScene={start:performance.now(),bed:true,pose:1,yaw:.78,pitch:-.12};paused=true;mode='bedScene';
 let layer=document.createElement('div');layer.className='bed-privacy';if(bedBlur)layer.classList.add('blurred');document.body.appendChild(layer);intimateScene.layer=layer;
 let controls=document.createElement('div');controls.className='bed-controls';
 controls.innerHTML='<span>Pózy odpoczynku</span><button data-pose="1">1 · Przytulenie</button><button data-pose="2">2 · Obok siebie</button><button data-pose="3">3 · Naprzeciw</button><button data-hand="true" aria-pressed="false">Y · Dłoń na kolanie</button><button data-fade="true" aria-pressed="false">Zaciemnij</button><button data-pose="0">Wyjdź</button>';
 document.body.appendChild(controls);intimateScene.controls=controls;
 controls.insertAdjacentHTML('beforeend','<span>2/3 · mysz w dół · 1 · WASD / Q E · ruch i obrót · N · widok · T · dłoń</span>');
 let curtain=document.createElement('div');curtain.className='bed-curtain';document.body.appendChild(curtain);intimateScene.curtain=curtain;
 controls.querySelectorAll('[data-pose]').forEach(b=>b.onclick=()=>b.dataset.pose==='0'?finishBed():setBedPose(Number(b.dataset.pose)));
 controls.querySelector('[data-fade]').onclick=e=>{let dark=curtain.classList.toggle('active');e.currentTarget.textContent=dark?'Odsłoń':'Zaciemnij';e.currentTarget.setAttribute('aria-pressed',String(dark))};
 controls.querySelector('[data-hand]').textContent='Y · Steruj dłonią';controls.querySelector('[data-hand]').onclick=toggleBedHand;
 setBedPose(1);return
 }
 if(!extraJob){if(near(racePoint)){startExtra('race');return}if(near(taxiPoint)){startExtra('taxi');return}if(near(photoPoint)){startExtra('photo');return}}
 if(extraJob==='photo'&&near(extraTarget(),5)){advanceExtra();let flash=document.createElement('div');flash.className='photo-flash';document.body.appendChild(flash);setTimeout(()=>flash.remove(),350);return}

 if(closeTo(plumbPoint,4)&&!inPipeHouse()){waypoint=null;player.x=420;player.z=319;player.yaw=Math.PI;cameraYaw=Math.PI;camEye=[420,3,323];if(companion.follow){companion.x=422;companion.z=317}if(plumb<0||plumb===5)plumb=0;saveProgress();toast('Dom lokatorki · porozmawiaj z Martą');return}
 if(inPipeHouse()&&Math.abs(player.x-420)<3&&player.z>317){player.x=420;player.z=332;player.yaw=0;cameraYaw=0;camEye=[420,3,327];if(companion.follow){companion.x=422;companion.z=332}saveProgress();toast('Wyszedłeś z domu');return}
 if(inPipeHouse()&&plumbActive()&&closeTo(pipeTarget(),3)){if(plumb===0){show('tenant')}else if(plumb===1){plumb=2;saveProgress();toast('Masz przepychaczkę. Idź do kuchni.')}else if(plumb===2||plumb===3){player.yaw=Math.PI;cameraYaw=Math.PI;show('repair')}else if(plumb===4){show('payment')}return}

 if(closeTo(nightHouse,4)){player.x=540;player.z=317;player.yaw=Math.PI;cameraYaw=Math.PI;camEye=[540,3,321];if(companion.follow){companion.x=542;companion.z=317}waypoint=null;saveProgress();toast('Dom Nocy');return}
 if(!player.car&&player.x>536&&player.x<544&&player.z>316&&player.z<320){player.x=540;player.z=329;player.yaw=0;cameraYaw=0;camEye=[540,3,324];if(companion.follow){companion.x=542;companion.z=329}saveProgress();toast('Wyszedłeś z domu');return}
 if(!player.car){let index=houseGuests.findIndex((n,i)=>i!==hiredGuest&&Math.hypot(n.x-player.x,n.z-player.z)<2.5);if(index>=0){showGuestOffer(index);return}}
 if(!player.car&&Math.hypot(player.x-clubPoint[0],player.z-clubPoint[1])<4){waypoint=null;player.x=300;player.z=204;player.yaw=Math.PI;cameraYaw=Math.PI;camEye=[300,3,208];if(companion.follow){companion.x=298;companion.z=204}toast('Witaj w klubie Nocne Serce');return}
 if(inClub()&&Math.abs(player.x-300)<4&&player.z>201){player.x=300;player.z=219;player.yaw=0;cameraYaw=0;camEye=[300,3,214];danceMode=false;if(companion.follow){companion.x=298;companion.z=219}toast('Wyszedłeś z klubu');return}
 if(inClub()&&player.x>323&&player.z>168&&player.z<202){show('bar');return}
 if(inClub()&&player.x>282&&player.x<318&&player.z>170&&player.z<190){danceMode=!danceMode;toast(danceMode?'Tańczysz na parkiecie':'Koniec tańca');return}
 if(!player.car&&nearCompanion()&&!nearestCar()&&!inShop()){show('companion');return}let night=!player.car&&nearNight();if(night){selectedNight=night;show('night');return}if(inShop()){waypoint=null;show('shop');return}if(player.car){let c=player.car,side=1.8,x=c.x+Math.cos(c.yaw)*side,z=c.z-Math.sin(c.yaw)*side;if(blocked(x,z,.35)){x=c.x-Math.cos(c.yaw)*side;z=c.z+Math.sin(c.yaw)*side}if(blocked(x,z,.35)){toast('Brak miejsca na wyjście');return}player.x=x;player.z=z;player.yaw=c.yaw;cameraYaw=c.yaw;c.parked=true;c.speed=0;cars.push(c);player.car=null;if(companion.inside){companion.inside=false;companion.x=x+Math.cos(c.yaw)*1.3;companion.z=z-Math.sin(c.yaw)*1.3}toast('Wysiadłeś z pojazdu');return}
 let c=nearestCar();if(!c){toast('Podejdź bliżej samochodu');return}cars.splice(cars.indexOf(c),1);player.car=c;if(companion.follow&&distance(player,companion)<9)companion.inside=true;c.speed=0;c.roll=0;c.pitch=0;c.rollV=0;c.pitchV=0;cameraYaw=c.yaw;if(stage===0){stage=1;toast('Jedź do punktu odbioru zlecenia')}else toast('Pojazd gotowy')}
let soft={x:0,v:0},previousYaw=0;
function update(dt){if(paused){if(mode==='repair')updateTenant(dt);if(mode==='bedScene')updateBedMotion(dt);return;}updateCartoonSplashes(dt);updateWeapons(dt);proneAmount+=((prone?1:0)-proneAmount)*Math.min(1,dt*7);if((shiftLock||firstPerson||armed())&&!player.car)player.yaw=cameraYaw;clock+=dt*2;let up=keys.w||keys.arrowup,down=keys.s||keys.arrowdown,left=keys.a,right=keys.d;
 if(keys.arrowleft)cameraYaw-=dt*1.6;if(keys.arrowright)cameraYaw+=dt*1.6;
 if(player.car){let c=player.car,th=(up?1:0)-(down?1:0),steer=(right?1:0)-(left?1:0);let oldSpeed=c.speed;if(th)c.speed+=th*dt*9;else c.speed*=Math.pow(.38,dt);if(keys[' '])c.speed*=Math.pow(.12,dt);c.speed=Math.max(-7,Math.min(keys.shift?29:22,c.speed));if(Math.abs(c.speed)<.07)c.speed=0;let turn=steer*dt*1.65*Math.min(1,Math.abs(c.speed)/5)*Math.sign(c.speed);let rollTarget=-steer*Math.min(.14,Math.abs(c.speed)*.006),pitchTarget=-(c.speed-oldSpeed)/Math.max(dt,.001)*.009;c.rollV=(c.rollV||0)+(55*(rollTarget-(c.roll||0))-11*(c.rollV||0))*dt;c.roll=(c.roll||0)+c.rollV*dt;c.pitchV=(c.pitchV||0)+(50*(pitchTarget-(c.pitch||0))-10*(c.pitchV||0))*dt;c.pitch=(c.pitch||0)+c.pitchV*dt;
  let hit=driveMove(c,Math.sin(c.yaw+turn)*c.speed*dt,Math.cos(c.yaw+turn)*c.speed*dt,turn);
  if(hit){let impact=Math.abs(Math.sin(c.yaw)*hit.x+Math.cos(c.yaw)*hit.z),before=c.speed;
   c.speed*=impact>.8?-.12:Math.max(.15,1-impact*.85);c.rollV=(c.rollV||0)+Math.sign(hit.x*Math.cos(c.yaw)-hit.z*Math.sin(c.yaw))*.7;
   if(impact>.8)crashDamage(before);
  }if(player.car!==c)return;player.x=c.x;player.z=c.z;player.yaw=c.yaw;cameraYaw+=angleDiff(cameraYaw,c.yaw)*Math.min(1,dt*5);
 }else{let h=(right?1:0)-(left?1:0),v=(up?1:0)-(down?1:0),l=Math.hypot(h,v);if(l){danceMode=false;h/=l;v/=l;let dx=h*Math.cos(cameraYaw)+v*Math.sin(cameraYaw),dz=-h*Math.sin(cameraYaw)+v*Math.cos(cameraYaw),speed=prone?1.1:keys.shift?6:3.7;let nx=player.x+dx*speed*dt,nz=player.z+dz*speed*dt;
 let crawlBlocked=prone&&blocked(nx+dx*1.35,nz+dz*1.35,.3);
 let bumped=npcBump(nx,nz);
 if(!bumped&&!crawlBlocked&&!footCarBlocked(nx,player.z,.34))move(player,nx-player.x,0,.34);
 if(!bumped&&!crawlBlocked&&!footCarBlocked(player.x,nz,.34))move(player,0,nz-player.z,.34);
 player.yaw=shiftLock||armed()?cameraYaw:Math.atan2(dx,dz);anim+=dt*(keys.shift?13:9)}else anim=0}
 for(const c of cars){if(c.parked)continue;
  if(!Number.isFinite(c.cruise))c.cruise=Math.abs(c.speed)||7;
  c.speed=Math.min(c.cruise,c.speed+dt*2);
  // Distant traffic follows its road without expensive nearby collision queries.
  if(Math.abs(c.x-player.x)>125||Math.abs(c.z-player.z)>125){
   c.x+=Math.sin(c.yaw)*c.speed*dt;c.z+=Math.cos(c.yaw)*c.speed*dt;
   if(c.x<3)c.x=W-4;else if(c.x>W-3)c.x=4;
   if(c.z<3)c.z=D-4;else if(c.z>D-3)c.z=4;
   continue;
  }
  let hit=driveMove(c,Math.sin(c.yaw)*c.speed*dt,Math.cos(c.yaw)*c.speed*dt);
  if(hit){c.speed=0;c.wait=(c.wait||0)+dt;
   // Traffic wraps at the map edge after yielding.
   if(c.wait>1&&((c.x<4&&Math.sin(c.yaw)<-.5)||(c.x>W-4&&Math.sin(c.yaw)>.5)||(c.z<4&&Math.cos(c.yaw)<-.5)||(c.z>D-4&&Math.cos(c.yaw)>.5))){
    let ox=c.x,oz=c.z;if(c.x<4)c.x=W-4;else if(c.x>W-4)c.x=4;if(c.z<4)c.z=D-4;else if(c.z>D-4)c.z=4;
    if(vehicleContact(c)){c.x=ox;c.z=oz}c.wait=0;
   }
  }else c.wait=0;
 }
 for(const p of walkers){
 if(p.dead||kneelActive(p))continue;
 let pace=.85;if(p.flee>0){p.flee-=dt;pace=4}
 let nx=p.x+(p.horizontal?p.dir*dt*pace:0),nz=p.z+(!p.horizontal?p.dir*dt*pace:0);
 if(blocked(nx,nz,.25)||footCarBlocked(nx,nz,.26)||nx<5||nx>W-5||nz<5||nz>D-5)p.dir*=-1;
 else{p.x=nx;p.z=nz;p.phase+=dt*(pace>1?11:4)}
 }
 // Follow around obstacles and settle beside the player.
 if(companion.inside&&player.car){companion.x=player.x;companion.z=player.z;companion.yaw=player.yaw}
 else if(companion.follow&&!player.car&&!kneelActive(companion)){let tx=player.x-Math.sin(player.yaw)*2.1-Math.cos(player.yaw)*1.15,tz=player.z-Math.cos(player.yaw)*2.1+Math.sin(player.yaw)*1.15,dx=tx-companion.x,dz=tz-companion.z,d=Math.hypot(dx,dz);if(d>50){companion.x=tx;companion.z=tz;d=0}if(d>.55){let speed=Math.min(d/dt,5.7),mx=dx/d*speed*dt,mz=dz/d*speed*dt;if(move(companion,mx,mz,.32)){let ax=-mz,az=mx;move(companion,ax,az,.32)}companion.yaw+=angleDiff(companion.yaw,Math.atan2(dx,dz))*Math.min(1,dt*8);companion.phase+=dt*9}else companion.phase=0}
 let cf=companion.phase?Math.sin(companion.phase)*2:0;companion.vel+=(cf-18*companion.soft-7*companion.vel)*dt;companion.soft+=companion.vel*dt;
 if(extraJob){if(extraJob==='race'){extraTime-=dt;if(extraTime<=0){extraJob=null;extraStep=0;extraTime=0;toast('Czas minął. Spróbuj ponownie przy starcie.');saveProgress()}}if(extraJob&&extraJob!=='photo'&&player.car){let t=extraTarget();if(Math.hypot(player.x-t[0],player.z-t[1])<5)advanceExtra()}}
 updateTenant(dt);let turn=angleDiff(previousYaw,player.yaw)/Math.max(dt,.001);previousYaw=player.yaw;let force=Math.max(-8,Math.min(8,-turn*.65+(anim?Math.sin(anim)*.8:0)));soft.v+=(force-18*soft.x-7*soft.v)*dt;soft.x=Math.max(-.55,Math.min(.55,soft.x+soft.v*dt));
 if(stage>0&&!plumbActive()&&!extraJob){let t=target();if(Math.hypot(player.x-t[0],player.z-t[1])<5.5){if(stage===1){stage=2;toast('Przesyłka odebrana! Jedź do celu')}else{cash+=750;saveStyle();round++;stage=1;toast('Kurs ukończony! +$750')}}}
}
function localBox(m,o,px,y,pz,w,h,d,col){let p=rotate([px,y,pz],o.x,0,o.z,o.yaw);m.box(p[0],p[1],p[2],w,h,d,col,o.yaw)}
function localQuad(m,o,points,col){let q=points.map(p=>rotate(p,o.x,0,o.z,o.yaw));m.quad(...q,col)}
function carShell(m,c){let sections=[[-2.08,.72,.23,.70],[-1.88,.88,.34,.72],[-1.22,.95,.39,.73],[.72,.95,.38,.73],[1.68,.88,.30,.71],[2.08,.72,.21,.69]],N=16;
 let point=(j,t)=>{let [z,w,h,y]=sections[j],a=Math.cos(t),b=Math.sin(t);return [Math.sign(a)*Math.pow(Math.abs(a),.62)*w,y+Math.sign(b)*Math.pow(Math.abs(b),.72)*h,z]};
 let normal=(j,t)=>{let along=sub(point(Math.min(j+1,sections.length-1),t),point(Math.max(0,j-1),t)),tan=sub(point(j,t+.012),point(j,t-.012));return norm(cross(tan,along))};
 for(let j=0;j<sections.length-1;j++)for(let i=0;i<N;i++){let a=TAU*i/N,b=TAU*(i+1)/N,inds=[[j,a],[j,b],[j+1,b],[j+1,a]];m.smooth(inds.map(([k,t])=>rotate(point(k,t),c.x,0,c.z,c.yaw)),inds.map(([k,t])=>rotate(normal(k,t),0,0,0,c.yaw)),c.color)}
 for(let j of [0,sections.length-1])for(let i=0;i<N;i++){let a=TAU*i/N,b=TAU*(i+1)/N,p=rotate(point(j,a),c.x,0,c.z,c.yaw),q=rotate(point(j,b),c.x,0,c.z,c.yaw),center=rotate([0,sections[j][3],sections[j][0]],c.x,0,c.z,c.yaw),n=rotate([0,0,j?1:-1],0,0,0,c.yaw);m.quad(p,q,center,center,c.color,n)}
}
function wheel(m,c,side,z){let n=16,xx=side*.96;for(let i=0;i<n;i++){let a=TAU*i/n,b=TAU*(i+1)/n,pt=(x,r,t)=>rotate([x,.37+Math.cos(t)*r,z+Math.sin(t)*r],c.x,0,c.z,c.yaw),nr=t=>rotate([0,Math.cos(t),Math.sin(t)],0,0,0,c.yaw),x1=xx-side*.13,x2=xx+side*.12;
 m.smooth([pt(x1,.34,a),pt(x2,.34,a),pt(x2,.34,b),pt(x1,.34,b)],[nr(a),nr(a),nr(b),nr(b)],'#263039');let nrm=rotate([side,0,0],0,0,0,c.yaw);m.quad(pt(x2,.34,a),pt(x2,.34,b),pt(x2,.19,b),pt(x2,.19,a),'#303b42',nrm);m.quad(pt(x2,.19,a),pt(x2,.19,b),pt(x2,0,b),pt(x2,0,a),'#a2afb4',nrm)}}
function buildCar(m,c,own=false){m.plane(c.x,.065,c.z,2.1,4.4,'#37464b');let start=m.data.length;carShell(m,c);localQuad(m,c,[[-.74,1.04,1.02],[.74,1.04,1.02],[.65,1.62,.55],[-.65,1.62,.55]],'#507587');localQuad(m,c,[[.74,1.04,-1.23],[-.74,1.04,-1.23],[-.65,1.62,-.83],[.65,1.62,-.83]],'#426374');for(let side of [-1,1])localQuad(m,c,[[side*.74,1.04,-1.23],[side*.74,1.04,1.02],[side*.65,1.62,.55],[side*.65,1.62,-.83]],'#426b7c');ballLocal(m,c,0,1.61,-.14,.69,.085,.75,c.color,14,5);for(let side of [-1,1])localBox(m,c,side*.71,1.05,-.16,.06,.55,.09,c.color);
 for(let side of [-1,1])for(let z of [-1.34,1.34])wheel(m,c,side,z);for(let side of [-1,1]){localBox(m,c,side*.94,.92,-.38,.06,.055,.27,'#c7c9c4');localBox(m,c,side*.94,.92,.62,.06,.055,.24,'#c7c9c4')}
 for(let side of [-1,1]){
  // Window frames, sill trim and panel seams.
  localBox(m,c,side*.945,.52,-.12,.025,.055,2.5,'#39444b');
  localBox(m,c,side*.949,.79,-.22,.018,.23,.018,'#43515a');
  localBox(m,c,side*.949,.79,-1.12,.018,.20,.018,'#43515a');
  localBox(m,c,side*.735,1.055,-.15,.048,.045,2.12,'#b3bfc1');
  ballLocal(m,c,side*.86,1.12,.56,.14,.075,.19,c.color,12,6);
  localBox(m,c,side*.86,1.12,.40,.16,.09,.028,'#94aab6');
  // Brake calipers and spokes.
  for(let zz of [-1.34,1.34])for(let k=0;k<6;k++){
   let a=TAU*k/6,px=side*1.087;
   let p1=[px,.37+Math.cos(a)*.045,zz+Math.sin(a)*.045],p2=[px,.37+Math.cos(a)*.18,zz+Math.sin(a)*.18];
   limb(m,c,p1,p2,.025,.032,'#bec9cb');
  }
 }
 for(let x of [-.62,.62]){localBox(m,c,x,.66,2.085,.42,.18,.07,'#f3d9a0');localBox(m,c,x,.67,-2.085,.42,.17,.07,'#e47866');
  localBox(m,c,x,.785,2.09,.39,.025,.075,'#fff0c8');
  localBox(m,c,x,.785,-2.09,.39,.025,.075,'#fa8d74')}
 localBox(m,c,0,.47,2.10,.83,.13,.06,'#364650');
 for(let k=0;k<5;k++)localBox(m,c,0,.485+k*.022,2.136,.74,.008,.015,'#657278');
 localBox(m,c,0,.49,-2.11,.48,.12,.028,'#d7d4be');if(own){localBox(m,c,-.89,1.05,.48,.2,.13,.34,c.color);localBox(m,c,.89,1.05,.48,.2,.13,.34,c.color)}if(own){let cy=Math.cos(c.yaw),sy=Math.sin(c.yaw),rp=c.roll||0,pp=c.pitch||0,cr=Math.cos(rp),sr=Math.sin(rp),cp=Math.cos(pp),sp=Math.sin(pp);for(let i=start;i<m.data.length;i+=10){for(let normal=0;normal<2;normal++){let j=i+normal*3,dx=m.data[j]-(normal?0:c.x),dy=m.data[j+1]-(normal?0:.8),dz=m.data[j+2]-(normal?0:c.z),lx=dx*cy-dz*sy,lz=dx*sy+dz*cy,py=dy*cp-lz*sp,pz=dy*sp+lz*cp,rx=lx*cr-py*sr,ry=lx*sr+py*cr;m.data[j]=rx*cy+pz*sy+(normal?0:c.x);m.data[j+1]=ry+(normal?0:.8);m.data[j+2]=-rx*sy+pz*cy+(normal?0:c.z)}}}
}
const carCache=new Map();
function buildCarLite(m,c){
 localBox(m,c,0,.37,0,1.82,.64,4.0,c.color);
 localBox(m,c,0,1.0,-.15,1.40,.53,1.55,'#426b7c');
 localBox(m,c,0,1.52,-.15,1.36,.10,1.50,c.color);
 for(let side of [-1,1])for(let z of [-1.32,1.32])
  ballLocal(m,c,side*.92,.37,z,.13,.33,.33,'#263039',6,3);
 for(let x of [-.61,.61]){localBox(m,c,x,.68,2.01,.38,.16,.05,'#f3d9a0');localBox(m,c,x,.68,-2.01,.38,.16,.05,'#e47866')}
}
function drawCar(m,c,own=false){let lite=!own&&perfTier===0&&distance(player,c)>18,key=c.color+':'+(own?1:0)+':'+perfTier+':'+(lite?1:0),data=carCache.get(key);if(!data){let local=new Mesh(),origin={x:0,z:0,yaw:0,color:c.color};if(lite)buildCarLite(local,origin);else buildCar(local,origin,own);data=local.data;carCache.set(key,data)}
 let cy=Math.cos(c.yaw),sy=Math.sin(c.yaw),rp=own?(c.roll||0):0,pp=own?(c.pitch||0):0,cr=Math.cos(rp),sr=Math.sin(rp),cp=Math.cos(pp),sp=Math.sin(pp),out=m.data;
 for(let i=0;i<data.length;i+=10){let x=data[i],y=data[i+1],z=data[i+2],nx=data[i+3],ny=data[i+4],nz=data[i+5];if(own&&i>=60){let py=(y-.8)*cp-z*sp,pz=(y-.8)*sp+z*cp,rx=x*cr-py*sr,ry=x*sr+py*cr;x=rx;y=ry+.8;z=pz;let nyp=ny*cp-nz*sp,nzp=ny*sp+nz*cp;nx=nx*cr-nyp*sr;ny=data[i+3]*sr+nyp*cr;nz=nzp}out.push(c.x+x*cy+z*sy,y,c.z-x*sy+z*cy,nx*cy+nz*sy,ny,-nx*sy+nz*cy,data[i+6],data[i+7],data[i+8],data[i+9])}}
function drawPerson(m,x,z,yaw,shirt,phase=0){
 human(m,x,z,yaw,phase,0,'walker|'+shirt);
}
// Nigola is a distinct, articulated adult character.
function ballLocal(m,o,x,y,z,rx,ry,rz,col,seg=8,rings=5){let start=m.data.length;m.sphere(x,y,z,rx,ry,rz,col,seg,rings);for(let i=start;i<m.data.length;i+=10){let p=rotate([m.data[i],m.data[i+1],m.data[i+2]],o.x,0,o.z,o.yaw),n=rotate([m.data[i+3],m.data[i+4],m.data[i+5]],0,0,0,o.yaw);for(let k=0;k<3;k++){m.data[i+k]=p[k];m.data[i+3+k]=n[k]}}}
function limb(m,o,a,b,r1,r2,col){let axis=norm(sub(b,a)),u=norm(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),v=cross(axis,u),count=perfTier===0?8:12;let pt=(p,r,t)=>p.map((n,k)=>n+r*(u[k]*Math.cos(t)+v[k]*Math.sin(t))),normal=t=>rotate(norm(u.map((n,k)=>n*Math.cos(t)+v[k]*Math.sin(t))),0,0,0,o.yaw);for(let i=0;i<count;i++){let t=TAU*i/count,t2=TAU*(i+1)/count,q=[pt(a,r1,t),pt(a,r1,t2),pt(b,r2,t2),pt(b,r2,t)].map(p=>rotate(p,o.x,0,o.z,o.yaw));m.smooth(q,[normal(t),normal(t2),normal(t2),normal(t)],col)}}
function loft(m,o,levels,col,segments=16){let point=(j,t)=>[Math.cos(t)*levels[j][1],levels[j][0],Math.sin(t)*levels[j][2]+(levels[j][3]||0)];let n=(j,t)=>{let a=point(Math.max(0,j-1),t),b=point(Math.min(levels.length-1,j+1),t),tan=[-Math.sin(t)*levels[j][1],0,Math.cos(t)*levels[j][2]];let v=norm(cross(sub(b,a),tan));return rotate(v,0,0,0,o.yaw)};for(let j=0;j<levels.length-1;j++)for(let i=0;i<segments;i++){let a=TAU*i/segments,b=TAU*(i+1)/segments,indices=[[j,a],[j,b],[j+1,b],[j+1,a]];m.smooth(indices.map(([k,t])=>rotate(point(k,t),o.x,0,o.z,o.yaw)),indices.map(([k,t])=>n(k,t)),col)}}
// Smooth, non-graphic adult body silhouette.
function bareBody(m,o,col,variant){let profile=[[.79,.16,.115],[.86,.24,.155],[.95,.29,.18],[1.04,.255,.16],[1.14,.215,.14],[1.23,.25,.16],[1.32,.29,.17],[1.40,.285,.15],[1.46,.17,.11],[1.49,.10,.09]],N=perfTier===0?16:24,R=perfTier===0?15:24,shape=variant==='hostess1'?[1.06,.96]:variant==='hostess2'?[.94,1.04]:[1,1];
 function pos(y,t){let j=0;while(j<profile.length-2&&y>profile[j+1][0])j++;let a=profile[j],b=profile[j+1],f=Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0])));f=f*f*(3-2*f);let rx=a[1]+(b[1]-a[1])*f,rz=a[2]+(b[2]-a[2])*f,x=Math.cos(t)*rx*shape[0],z=Math.sin(t)*rz*shape[1];
 let front=Math.max(0,Math.sin(t)),back=Math.max(0,-Math.sin(t));let chest=(Math.exp(-Math.pow((x-.125)/.095,2))+Math.exp(-Math.pow((x+.125)/.095,2)))*Math.exp(-Math.pow((y-1.30)/.115,2))*.105;
 let hip=(Math.exp(-Math.pow((x-.145)/.105,2))+Math.exp(-Math.pow((x+.145)/.105,2)))*Math.exp(-Math.pow((y-.93)/.135,2))*.085;z+=chest*front*front-hip*back*back;return [x,y,z]}
 function normal(y,t){let dy=sub(pos(Math.min(1.49,y+.002),t),pos(Math.max(.79,y-.002),t)),dt=sub(pos(y,t+.01),pos(y,t-.01));return norm(cross(dy,dt))}
 for(let j=0;j<R;j++)for(let k=0;k<N;k++){let a=.79+.70*j/R,b=.79+.70*(j+1)/R,t=TAU*k/N,u=TAU*(k+1)/N,coords=[[a,t],[a,u],[b,u],[b,t]];m.smooth(coords.map(([y,v])=>rotate(pos(y,v),o.x,0,o.z,o.yaw)),coords.map(([y,v])=>rotate(normal(y,v),0,0,0,o.yaw)),col)}
}
function humanHead(m,o,bob,skin,hair,female,softness,own=false){
 ballLocal(m,o,0,1.51+bob,0,.09,.14,.09,skin);ballLocal(m,o,0,1.73+bob,.01,.205,.26,.195,skin,16,10);if(own)drawHair(m,o,bob,hair);else{ballLocal(m,o,0,1.87+bob,-.035,.22,.16,.215,hair,16,8);ballLocal(m,o,0,1.73+bob,-.15,.20,female?.25:.14,.13,hair,14,7)}
 for(let side of [-1,1]){ballLocal(m,o,side*.205,1.71+bob,0,.05,.075,.048,skin);ballLocal(m,o,side*.082,1.765+bob,.183,.042,.024,.021,'#e3c9b8',8,4);ballLocal(m,o,side*.082,1.765+bob,.199,.017,.021,.014,'#40352d',8,4);ballLocal(m,o,side*.083,1.805+bob,.18,.052,.014,.016,hair,8,4)}ballLocal(m,o,0,1.70+bob,.198,.038,.05,.042,skin);ballLocal(m,o,0,1.63+bob,.174,.058,.018,.021,'#a25c59');
 if(female){ballLocal(m,o,softness*.12,1.48+bob,-.29,.15,.28,.14,hair,12,7);ballLocal(m,o,softness*.22,1.23+bob,-.36,.115,.22,.12,'#47322d',12,7);ballLocal(m,o,0,1.66+bob,-.25,.12,.08,.11,'#c79765',9,5)}
}
function modelHand(m,o,wrist,side,skin){
 let [x,y,z]=wrist;
 ballLocal(m,o,x,y-.045,z,.064,.082,.046,skin,10,7);
 for(let k=0;k<4;k++){
  let xx=x+(k-1.5)*.027,tip=[xx,y-.155+Math.abs(k-1)*.012,z+.008];
  limb(m,o,[xx,y-.085,z],tip,.016,.012,skin);ballLocal(m,o,...tip,.012,.014,.012,skin,7,4);
 }
 limb(m,o,[x-side*.045,y-.035,z+.01],[x-side*.075,y-.09,z+.035],.023,.015,skin);
}
function buildHuman(m,x,z,yaw,phase,softness,variant='nigola'){let underwear=variant.startsWith('underwear|');if(underwear)variant=variant.slice(10);let o={x,z,yaw},female=variant!=='hero'&&(!variant.startsWith('walker|')||parseInt(variant.slice(8,10),16)%2===0),stride=Math.sin(phase)*.24,bob=phase?Math.abs(Math.cos(phase))*.035:0,skin=variant==='hostess1'?'#ad795f':variant==='hostess2'?'#e1b095':female?'#d8a384':'#ba886c',denim='#3e536b',jacket=variant.startsWith('walker|')?variant.slice(7):variant==='tenant'?'#d09a69':female?'#9e526c':'#526d83',hair=variant==='hostess1'?'#292329':variant==='hostess2'?'#765039':female?'#382b29':'#332d29',boot=female?'#d5a48b':shoeColor(),bare=variant.startsWith('hostess')||(variant==='tenant'&&(plumb===2||plumb===3)&&inPipeHouse()&&Math.hypot(player.x-407,player.z-288)<8);if(underwear){bare=false;denim=skin;jacket=skin;boot=skin}else if(variant.startsWith('hostess')&&!intimateScene){bare=false}if(bare){denim=skin;jacket=skin;boot=skin}let hero=variant==='hero',sleeve=null,shin=null;if(variant.startsWith('hero'))hair=lookItem('hairColor').color;if(hero){jacket=lookItem('top').color;denim=lookItem('bottom').color;if(lookItem('top').style==='tee'||lookItem('top').style==='hawaii')sleeve=skin;if(lookItem('bottom').style==='shorts')shin=skin}m.plane(x,.071,z,.75,.9,'#536260');
 if(variant==='heroBare'){female=false;bare=true;skin='#ba886c';denim=skin;jacket=skin;boot=skin}
 for(let side of [-1,1]){let step=stride*side,hip=[side*.145,.94,0],knee=[side*.145,.52,step*.55],ankle=[side*.145,.17,step];limb(m,o,hip,knee,.14,.105,denim);limb(m,o,knee,ankle,shin?.095:.105,.073,shin||denim);if(hero&&lookItem('bottom').style==='track')limb(m,o,[hip[0]+side*.13,hip[1],hip[2]],[knee[0]+side*.095,knee[1],knee[2]],.016,.016,'#e9e6df');ballLocal(m,o,...knee,.103,.105,.103,denim,9,5);if(bare||underwear){ballLocal(m,o,side*.145,.105,step+.065,.085,.075,.19,skin)}else{ballLocal(m,o,side*.145,.10,step+.07,.11,.07,.235,'#e1d7c7');ballLocal(m,o,side*.145,.16,step+.065,.103,.11,.215,boot)}if(!bare&&!female&&shoe==='boot')ballLocal(m,o,side*.145,.23,step-.04,.088,.16,.09,boot);if(!bare&&!female&&shoe==='sand')localBox(m,o,side*.145,.22,step+.12,.20,.035,.075,'#e1c2a8')}
 if(variant==='heroBare'){ballLocal(m,o,0,.94,0,.29,.18,.17,skin);loft(m,o,[[.99,.27,.15],[1.10,.27,.15],[1.28,.35,.185],[1.43,.36,.16],[1.48,.13,.12]],skin);
  limb(m,o,[0,.95,.15],avatarPose?[0,.99,.32]:[0,.78,.20],.048,.038,skin);
  if(avatarPose)ballLocal(m,o,0,.99,.32,.038,.038,.045,skin,12,8);
  else ballLocal(m,o,0,.78,.20,.038,.045,.038,skin,12,8);
  ballLocal(m,o,0,.94,.18,.041,.018,.041,'#ca8982',12,6);
  for(let side of [-1,1])ballLocal(m,o,side*.038,.87,.135,.045,.055,.05,skin,12,8);
 }else if(underwear){bareBody(m,o,skin,variant)}else if(bare){bareBody(m,o,skin,variant)}else{ballLocal(m,o,0,.94,0,female?.265:.29,.18,.17,denim);loft(m,o,[[.99,female?.245:.27,.15],[1.10,female?.23:.27,.15],[1.28,female?.30:.35,.185],[1.43,female?.29:.36,.16],[1.48,.13,.12]],jacket)}
 if(hero)drawTopDetails(m,o,bob);else if(!bare&&!underwear){ballLocal(m,o,0,1.27+bob,.15,.115,.22,.038,'#e5cfc0');localBox(m,o,0,1.05,.17,.022,.37,.025,'#c7a896')}
 for(let side of [-1,1]){let shoulder=[side*(female?.27:.33),1.41,0],elbow=[side*(female?.36:.42),1.17,-stride*side*.8],wrist=[side*(female?.34:.4),.96,-stride*side*1.1];if(intimateScene&&(variant==='hero'||variant==='nigola')){elbow=[side*.31,1.22,.24];wrist=[side*.24,1.30,.48]}if(!female&&danceMode&&inClub()){elbow=[side*.49,1.58+side*Math.sin(phase)*.18,0];wrist=[side*.40,1.82+side*Math.sin(phase)*.19,.08]}if((variant==='hero'&&heroArmed())||(foePose&&variant.startsWith('walker|'))){elbow=side>0?[.37,1.20,.20]:[-.27,1.18,.30];wrist=side>0?[.27,1.38,.50]:[.17,1.36,.68]}limb(m,o,shoulder,elbow,.12,.09,jacket);ballLocal(m,o,...elbow,.09,.09,.09,jacket);limb(m,o,elbow,wrist,sleeve?.075:.09,.06,sleeve||jacket);modelHand(m,o,wrist,side,skin)}
 humanHead(m,o,bob,skin,hair,female,softness,variant.startsWith('hero'));
}

const tenant={x:418,z:312,yaw:Math.PI,phase:0};
function updateTenant(dt){if(kneelActive(tenant))return;let tx=418,tz=312;if((plumb===2||plumb===3)&&inPipeHouse()){tx=player.x-Math.sin(player.yaw)*1.8+Math.cos(player.yaw)*.65;tz=player.z-Math.cos(player.yaw)*1.8-Math.sin(player.yaw)*.65;if(blocked(tx,tz,.3)){tx=player.x+Math.cos(player.yaw)*1.8;tz=player.z-Math.sin(player.yaw)*1.8}}
 let dx=tx-tenant.x,dz=tz-tenant.z,d=Math.hypot(dx,dz);if(d>.5){let v=Math.min(d,dt*2);move(tenant,dx/d*v,dz/d*v,.3);tenant.yaw+=angleDiff(tenant.yaw,Math.atan2(dx,dz))*Math.min(1,dt*6);tenant.phase+=dt*8}else tenant.phase=0;
}
const humanCache=new Map();
function human(m,x,z,yaw,phase,softness,variant='nigola'){let frame=phase?Math.floor(((phase%TAU)+TAU)%TAU/TAU*8):0,sw=Math.max(-1,Math.min(1,Math.round(softness*3))),bare=variant.startsWith('hostess')||(variant==='tenant'&&(plumb===2||plumb===3)&&inPipeHouse()&&Math.hypot(player.x-407,player.z-288)<8);
 let key=[variant,frame,sw,shoe,perfTier===0?0:1,bare?1:0,variant==='heroBare'&&avatarPose?1:0,danceMode&&inClub()?1:0,intimateScene?1:0,foePose||(variant==='hero'&&heroArmed())?1:0,variant.startsWith('hero')?lookKey():''].join(':');let data=humanCache.get(key);
 if(!data){let local=new Mesh();buildHuman(local,0,0,0,frame*TAU/8,sw/3,variant);data=local.data;if(humanCache.size>=160)humanCache.delete(humanCache.keys().next().value);humanCache.set(key,data)}
 let c=Math.cos(yaw),s=Math.sin(yaw),out=m.data,grab=headTarget&&Math.hypot(headTarget.x-x,headTarget.z-z)<.05;
 for(let i=0;i<data.length;i+=10){let weight=grab?Math.max(0,Math.min(1,(data[i+1]-1.05)/.55)):0;
  out.push(x+data[i]*c+data[i+2]*s+handSide*weight*.22,data[i+1],z-data[i]*s+data[i+2]*c+headTurn*weight*.22,data[i+3]*c+data[i+5]*s,data[i+4],-data[i+3]*s+data[i+5]*c,data[i+6],data[i+7],data[i+8],data[i+9])}}
function repairHuman(m,x,z,t){let o={x,z,yaw:Math.PI},skin='#ba886c',shirt='#526d83',pants='#3e536b',s=Math.sin(t*7)*.10;
 for(let side of [-1,1]){let hip=[side*.14,.60,0],knee=[side*.19,.32,.27],ankle=[side*.17,.14,-.08];limb(m,o,hip,knee,.14,.10,pants);limb(m,o,knee,ankle,.10,.07,pants);ballLocal(m,o,...knee,.10,.10,.10,pants);ballLocal(m,o,side*.17,.10,-.01,.105,.08,.23,shoeColor())}
 loft(m,o,[[.55,.25,.16,0],[.73,.27,.15,.06],[.96,.34,.18,.18],[1.10,.33,.15,.26],[1.15,.12,.10,.28]],shirt);ballLocal(m,o,0,1.31,.33,.20,.25,.19,skin,14,9);ballLocal(m,o,0,1.45,.29,.21,.15,.21,'#332d29',12,7);
 for(let side of [-1,1]){let shoulder=[side*.29,1.07,.23],elbow=[side*.34,1.03+s*side,.48],hand=[side*.18,1.32+s*side,.70];limb(m,o,shoulder,elbow,.12,.09,shirt);limb(m,o,elbow,hand,.09,.065,shirt);ballLocal(m,o,...hand,.07,.08,.09,skin)}
 let tool=rotate([0,1.3,.74+s],x,0,z,Math.PI);m.cylinder(tool[0],tool[1]-.12,tool[2],.055,.3,plumb===2?'#a38258':'#a8b7bd',9);if(plumb===2)m.cylinder(tool[0],tool[1]+.15,tool[2],.19,.12,'#a95d43',12,.07);
}
function performer(m,x,z,yaw,t,index){let start=m.data.length,o={x,z,yaw},beat=t*2.8+index*1.8,s=Math.sin(beat),c=Math.cos(beat),skin=['#ce9778','#a97458','#dfae91'][index%3],outfit=['#ae477f','#7159ac','#c26077'][index%3];
 let hip=[s*.10,.94,0];for(let side of [-1,1]){let h=[hip[0]+side*.12,.94,0],k=[side*.19,.52,side*s*.12],a=[side*.20,.15,side*s*.19];limb(m,o,h,k,.12,.085,skin);limb(m,o,k,a,.085,.06,skin);ballLocal(m,o,side*.20,.10,side*s*.19+.07,.09,.09,.20,'#382c45',9,5)}
 loft(m,o,[[.80,.29,.16],[.99,.23,.15],[1.23,.29,.18],[1.42,.27,.15],[1.48,.12,.11]],outfit);ballLocal(m,o,0,1.51,0,.09,.12,.09,skin);ballLocal(m,o,0,1.72,.01,.20,.25,.19,skin,14,9);ballLocal(m,o,0,1.85,-.03,.22,.16,.21,'#3b292c',14,7);ballLocal(m,o,s*.06,1.56,-.22,.16,.27,.13,'#3b292c');
 for(let side of [-1,1]){let shoulder=[side*.26,1.41,0],elbow=[side*(.4+.12*c),1.48+side*s*.16,0],hand=[side*(.43+.08*s),1.70+side*s*.23,.04];limb(m,o,shoulder,elbow,.10,.075,skin);limb(m,o,elbow,hand,.075,.05,skin);ballLocal(m,o,...hand,.065,.09,.065,skin,7,4)}
 for(let i=start;i<m.data.length;i+=10)m.data[i+1]+=1.39;
}
function drawNight(m,n,t){let o={x:n.x,z:n.z,yaw:Math.PI},s=Math.sin(t*1.6+n.x)*.22;drawPerson(m,n.x,n.z,Math.PI,n.col,0,'#40313b');ballLocal(m,o,0,.96,0,.29,.26,.18,n.col);ballLocal(m,o,0,.82,0,.32,.20,.20,n.col);ballLocal(m,o,0,1.76,-.13,.24,.25,.16,'#45332f');ballLocal(m,o,s*.15,1.48,-.25,.17,.29,.15,'#45332f')}
function ring(m,x,z,r,y,col){for(let i=0;i<32;i++){let a=TAU*i/32,b=TAU*(i+1)/32;let p=(rr,t)=>[x+Math.cos(t)*rr,y,z+Math.sin(t)*rr];m.quad(p(r,a),p(r,b),p(r-.22,b),p(r-.22,a),col,[0,1,0])}}
function marker(m,x,z,t){ring(m,x,z,3.3,.085,'#f2ba62');ring(m,x,z,2.7,.085,'#f4cd83');let y=3.4+Math.sin(t*2.7)*.35;for(let i=0;i<6;i++){let a=TAU*i/6,b=TAU*(i+1)/6,p=[x+Math.cos(a)*.58,y,z+Math.sin(a)*.58],q=[x+Math.cos(b)*.58,y,z+Math.sin(b)*.58];m.quad(p,q,[x,y+1,z],[x,y+1,z],'#f4c578');m.quad(q,p,[x,y-.85,z],[x,y-.85,z],'#e9a64e')}}
const dynamicBuffer=gl.createBuffer();
// Directional shadow map and atmospheric sky.
function makeProgram(v,f){let p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
const depthProgram=makeProgram(`attribute vec3 aPos;uniform mat4 uLight;uniform vec4 uModel;uniform vec4 uTilt;vec3 tip(vec3 p){float c=cos(uTilt.y),s=sin(uTilt.y);p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);c=cos(uTilt.x);s=sin(uTilt.x);return vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z);}vec3 turn(vec3 p){return vec3(p.x*uModel.z+p.z*uModel.w,p.y,p.z*uModel.z-p.x*uModel.w);}void main(){vec3 piv=vec3(0.0,uTilt.z,0.0);gl_Position=uLight*vec4(turn(tip(aPos-piv)+piv)+vec3(uModel.x,uTilt.w,uModel.y),1.0);}`,
 `precision highp float;void main(){vec4 e=fract(gl_FragCoord.z*vec4(16777216.0,65536.0,256.0,1.0));e-=e.xxyz*vec4(0.0,0.00390625,0.00390625,0.00390625);gl_FragColor=e;}`);
const depthPos=gl.getAttribLocation(depthProgram,'aPos'),depthLight=gl.getUniformLocation(depthProgram,'uLight'),depthModel=gl.getUniformLocation(depthProgram,'uModel'),depthTilt=gl.getUniformLocation(depthProgram,'uTilt');gl.useProgram(depthProgram);gl.uniform4f(depthModel,0,0,1,0);gl.useProgram(program);
const shadowSize=1024,shadowTex=gl.createTexture(),shadowFB=gl.createFramebuffer(),shadowDepth=gl.createRenderbuffer();
gl.bindTexture(gl.TEXTURE_2D,shadowTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,shadowSize,shadowSize,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFB);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,shadowTex,0);gl.bindRenderbuffer(gl.RENDERBUFFER,shadowDepth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,shadowSize,shadowSize);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,shadowDepth);
const shadowsOK=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);
function ortho(l,r,b,t,n,f){return new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1])}
function lightMatrix(){let x=Math.round(player.x),z=Math.round(player.z);return multiply(ortho(-82,82,-82,82,1,310),lookAt([x-68,102,z+40],[x,0,z]))}
function depthDraw(g){gl.bindBuffer(gl.ARRAY_BUFFER,g.buf);gl.enableVertexAttribArray(depthPos);gl.vertexAttribPointer(depthPos,3,gl.FLOAT,false,40,0);gl.drawArrays(gl.TRIANGLES,0,g.count)}
function shadowPass(light,dynamic){if(!shadowsOK)return;attrs.forEach(a=>gl.disableVertexAttribArray(a));gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFB);gl.viewport(0,0,shadowPixels,shadowPixels);gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(depthProgram);gl.uniformMatrix4fv(depthLight,false,light);
 for(const ch of chunks)if(Math.hypot(ch.x-player.x,ch.z-player.z)<170){depthDraw(ch.g);if(!ultraOn||!ultraTrees)depthDraw(ch.p);else if(Math.hypot(ch.x-player.x,ch.z-player.z)<150){for(const [x,z] of ch.props.trees){setModel(depthModel,depthTilt,{x,z,yaw:x*3+z});depthDraw(ultraTrees[Math.abs(Math.round(x*7+z*3))%3])}for(const [x,z] of ch.props.lamps){setModel(depthModel,depthTilt,{x,z});depthDraw(ultraLamp)}setModel(depthModel,depthTilt,flatModel);if(ch.detail?.count)depthDraw(ch.detail)}}
 for(const q of ultraQueue){setModel(depthModel,depthTilt,q);depthDraw(q.g)}setModel(depthModel,depthTilt,flatModel);depthDraw(dynamic);gl.disableVertexAttribArray(depthPos);gl.bindFramebuffer(gl.FRAMEBUFFER,null);}
let skyProgram=null,skyBuffer=null,skyLoc={};
try{
 skyProgram=makeProgram(`attribute vec2 aClip;varying vec2 vUV;void main(){vUV=aClip;gl_Position=vec4(aClip,0.999,1.0);}`,
 `precision highp float;varying vec2 vUV;uniform vec3 uF;uniform vec3 uR;uniform vec3 uU;uniform float uAspect;uniform float uTan;uniform float uT;
 float hash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
 float fbm(vec2 p){return noise(p)*.54+noise(p*2.03)*.27+noise(p*4.11)*.13+noise(p*8.21)*.06;}
 void main(){vec3 ray=normalize(uF+uR*vUV.x*uAspect*uTan+uU*vUV.y*uTan);vec3 sun=normalize(vec3(-.55,.82,.32));float h=max(ray.y,0.0),s=max(dot(ray,sun),0.0);
 vec3 horizon=vec3(.65,.76,.81),zenith=vec3(.20,.42,.64);vec3 col=mix(horizon,zenith,pow(h,.55));col+=vec3(.30,.16,.07)*pow(s,12.0);col+=vec3(1.0,.76,.42)*smoothstep(.9982,.9988,s);
 if(ray.y>.025){vec2 p=ray.xz/max(ray.y,.07)*1.6+vec2(uT*.006,0.0);float clouds=fbm(p);float alpha=smoothstep(.53,.73,clouds)*smoothstep(.025,.16,ray.y)*.65;col=mix(col,vec3(.89,.88,.84)+vec3(.12,.06,0.0)*pow(s,5.0),alpha);}
 gl_FragColor=vec4(col,1.0);}`);
 skyBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
 for(const n of ['aClip','uF','uR','uU','uAspect','uTan','uT'])skyLoc[n]=n==='aClip'?gl.getAttribLocation(skyProgram,n):gl.getUniformLocation(skyProgram,n);
}catch(e){skyProgram=null}
function drawSky(cam,t){if(!skyProgram)return;let f=norm(sub(cam.at,cam.eye)),r=norm(cross([0,1,0],f)),u=norm(cross(f,r));attrs.forEach(a=>gl.disableVertexAttribArray(a));gl.disable(gl.DEPTH_TEST);gl.useProgram(skyProgram);gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);gl.enableVertexAttribArray(skyLoc.aClip);gl.vertexAttribPointer(skyLoc.aClip,2,gl.FLOAT,false,0,0);gl.uniform3fv(skyLoc.uF,f);gl.uniform3fv(skyLoc.uR,r);gl.uniform3fv(skyLoc.uU,u);gl.uniform1f(skyLoc.uAspect,canvas.width/canvas.height);gl.uniform1f(skyLoc.uTan,Math.tan(Math.PI/6.3));gl.uniform1f(skyLoc.uT,t/1000);gl.drawArrays(gl.TRIANGLES,0,6);gl.disableVertexAttribArray(skyLoc.aClip);}
function applyPerf(){if(perfSetting==='low'){perfTier=0;renderScale=.55}else if(perfSetting==='medium'){perfTier=1;renderScale=.80}else if(perfSetting==='high'){perfTier=2;renderScale=1}else{perfTier=0;renderScale=.72}cachedLight=null;shadowStamp=-1;resize()}
function resize(){let dpr=Math.min(devicePixelRatio||1,1.25)*renderScale,w=Math.max(1,Math.round(innerWidth*dpr)),h=Math.max(1,Math.round(innerHeight*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}}
addEventListener('resize',resize);applyPerf();
let bedHeadCache=null;
// Smooth, stylized figures in a resting embrace.
let seatedBedMesh=null;
function toggleBedHand(){
 if(!intimateScene||!intimateScene.bed)return;
 if(intimateScene.handMode)saveBedGrab();
 intimateScene.handMode=!intimateScene.handMode;
 if(!intimateScene.handMode){intimateScene.armGrab=false;intimateScene.jointGrab=null;intimateScene.headGrab=null}
 if(intimateScene.handMode){intimateScene.handU=0;intimateScene.handV=0;intimateScene.handReach=0}
 let b=intimateScene.controls.querySelector('[data-hand]');b.classList.toggle('selected',intimateScene.handMode);b.setAttribute('aria-pressed',String(intimateScene.handMode));
 toast(intimateScene.handMode?'Porusz myszką, aby przesunąć dłoń':'Sterowanie dłonią wyłączone');
}
function drawBedHand(m){
 let u=intimateScene.handU||0,v=intimateScene.handV||0;
 let pose=intimateScene.pose,shoulder=pose===1?[539.40,1.23,288.83]:[539.32,1.59,pose===2?289.45:289.52];
 let palm=bedHandPoint(),wrist=[palm[0]-.065,palm[1]+.02,palm[2]];
 let o={x:0,z:0,yaw:0},skin='#ba886c',el=shoulder.map((q,i)=>(q+wrist[i])/2-(i===1?.13:0));
 limb(m,o,shoulder,el,.11,.08,skin);m.sphere(...el,.08,.08,.08,skin,10,6);
 limb(m,o,el,wrist,.08,.052,skin);limb(m,o,wrist,palm,.052,.045,skin);
 m.sphere(...palm,.075,.045,.085,skin,12,8);
 for(let k=0;k<4;k++)m.sphere(palm[0]+.045,palm[1]-.015,palm[2]+(k-1.5)*.032,.065,.022,.019,skin,8,5);
}
function setBedPose(pose){
 if(!intimateScene||!intimateScene.bed||![1,2,3].includes(pose))return;
 if(intimateScene.pose!==pose){saveBedGrab();intimateScene.dx=0;intimateScene.dz=0;intimateScene.turn=0;intimateScene.jointGrab=null;intimateScene.headGrab=null;intimateScene.armGrab=false}
 if(pose!==1){intimateScene.armGrab=false;intimateScene.jointGrab=null;intimateScene.headGrab=null}
 intimateScene.pose=pose;intimateScene.yaw=pose===1?.78:pose===2?1.15:Math.PI/2;
 intimateScene.pitch=pose===1?-.12:-.06;
 let controls=intimateScene.controls;
 if(controls)controls.querySelectorAll('[data-pose]').forEach(b=>b.classList.toggle('selected',Number(b.dataset.pose)===pose));
}
function updateBedMotion(dt){
 let b=intimateScene;if(!b||!b.bed)return;
 b.dx=Math.max(-.35,Math.min(.25,(b.dx||0)+((keys.d?1:0)-(keys.a?1:0))*dt*.45));
 b.dz=Math.max(-.30,Math.min(.65,(b.dz||0)+((keys.s?1:0)-(keys.w?1:0))*dt*.55));
 b.turn=Math.max(-.8,Math.min(.8,(b.turn||0)+((keys.e?1:0)-(keys.q?1:0))*dt*1.1));
}
function drawBedPlayer(m,hideHead=false){
 let b=intimateScene,body=new Mesh();human(body,0,0,0,0,0,playerUndressed?'heroBare':'hero');
 let a=b.turn||0,c=Math.cos(a),s=Math.sin(a),cx=539.15+(b.dx||0),cz=288.95+(b.dz||0);
 for(let i=60;i<body.data.length;i+=30){
  if(controlledArmTriangle(body.data,i))continue;
  if(hideHead&&(body.data[i+1]>1.51||body.data[i+11]>1.51||body.data[i+21]>1.51))continue;
  for(let j=0;j<30;j+=10){let k=i+j,d=body.data,x=d[k],y=d[k+1],z=d[k+2],lx=x*c+(y-.9)*s,lz=-x*s+(y-.9)*c;
   let nx=d[k+3]*c+d[k+4]*s,nz=-d[k+3]*s+d[k+4]*c;
   m.data.push(cx+lx,1.22+z,cz-lz,nx,d[k+5],-nz,d[k+6],d[k+7],d[k+8],d[k+9]);
  }
 }
}
function controlledArmTriangle(data,i){
 if(!intimateScene||!intimateScene.handMode)return false;
 return [i,i+10,i+20].every(k=>data[k]>.34&&data[k+1]>.75&&data[k+1]<1.46);
}
function seatedCompanion(m,pose){
 if(!seatedBedMesh){seatedBedMesh=new Mesh();buildHuman(seatedBedMesh,0,0,0,0,0,'hostess0')}
 let data=seatedBedMesh.data,angle=pose===2?-.4:-Math.PI/2,co=Math.cos(angle),si=Math.sin(angle);
 let ox=540.6,oz=pose===2?290.2:289.8;
 let grab=intimateScene.jointGrab;
 let left=bedOffset('leftThigh',grab?.key==='leftThigh'?grab.anchor:null),right=bedOffset('rightThigh',grab?.key==='rightThigh'?grab.anchor:null);
 let head=bedOffset('head',intimateScene.headGrab?.anchor,.12);
 // Bend the legs at the hips and knees while keeping the original NPC model.
 for(let i=60;i<data.length;i+=10){
  let x=data[i],y=data[i+1],z=data[i+2],nx=data[i+3],ny=data[i+4],nz=data[i+5];
  let yy,zz;
  if(y>=.95){yy=1.16+y-.95;zz=z}
  else if(y>=.5){yy=1.16+z*.8;zz=(.95-y)*.95;let tmp=ny;ny=nz;nz=-tmp}
  else{yy=1.16-(.5-y);zz=.4275+z}
  let weight=pose===3?Math.max(0,Math.min(1,(.98-y)*12,(y-.35)*8)):0;
  let delta=x<0?left:right,hw=pose===3?Math.max(0,Math.min(1,(y-1.48)*6)):0;
  m.data.push(ox+x*co+zz*si+delta[0]*weight+head[0]*hw,yy+delta[1]*weight+head[1]*hw,oz-x*si+zz*co+delta[2]*weight+head[2]*hw,nx*co+nz*si,ny,-nx*si+nz*co,data[i+6],data[i+7],data[i+8],data[i+9]);
 }
}
function seatedBedPlayer(m,pose){
 let body=new Mesh();human(body,0,0,0,0,0,playerUndressed?'heroBare':'hero');
 let angle=(pose===2?0:Math.PI/2)+(intimateScene.turn||0),co=Math.cos(angle),si=Math.sin(angle),ox=(pose===2?539.45:538.9)+(intimateScene.dx||0),oz=(pose===2?290.2:289.8)+(intimateScene.dz||0);
 for(let i=60;i<body.data.length;i+=30){
  if(controlledArmTriangle(body.data,i))continue;
  if(!intimateScene.third&&(body.data[i+1]>1.51||body.data[i+11]>1.51||body.data[i+21]>1.51))continue;
  for(let k=i;k<i+30;k+=10){let d=body.data,x=d[k],y=d[k+1],z=d[k+2],nx=d[k+3],ny=d[k+4],nz=d[k+5],yy,zz;
   if(y>=.95){yy=1.16+y-.95;zz=z}
   else if(y>=.5){yy=1.16+z*.8;zz=(.95-y)*.95;let tmp=ny;ny=nz;nz=-tmp}
   else{yy=1.16-(.5-y);zz=.4275+z}
   m.data.push(ox+x*co+zz*si,yy,oz-x*si+zz*co,nx*co+nz*si,ny,-nx*si+nz*co,d[k+6],d[k+7],d[k+8],d[k+9]);
  }
 }
}
function bedEmbrace(m,t){
 let skin='#b87f65',hero='#a9755d',hair='#392830',o={x:0,z:0,yaw:0},sway=Math.sin(t*1.5)*.012;
 // Reuse the same head mesh as the walking NPC, rotated onto the pillow.
 if(!bedHeadCache){bedHeadCache=new Mesh();humanHead(bedHeadCache,{x:0,z:0,yaw:0},0,'#d8a384','#382b29',true,0)}let head=bedHeadCache;
 let headDelta=bedOffset('head',intimateScene.headGrab?.anchor,.12);
 for(let i=0;i<head.data.length;i+=10){
  let d=head.data,x=d[i],y=d[i+1]-1.73,z=d[i+2]-.01,nx=d[i+3],ny=d[i+4],nz=d[i+5];
  m.data.push(540.08-z+headDelta[0],1.36+x+headDelta[1],288.26-y+headDelta[2],-nz,nx,-ny,d[i+6],d[i+7],d[i+8],d[i+9]);
 }
 m.sphere(540.19,1.29,288.63,.18,.17,.24,skin,16,10);
 m.sphere(540.23,1.23+sway,289.02,.29,.19,.49,skin,24,14);
 // Soft transitions between shoulder, chest and waist.
 m.sphere(540.08,1.24+sway,288.87,.17,.16,.22,skin,20,12);
 m.sphere(540.08,1.23+sway,289.12,.17,.15,.22,skin,20,12);
 m.sphere(540.26,1.19,289.52,.24,.17,.38,skin,18,10);
 m.sphere(540.28,1.17,289.86,.27,.18,.30,skin,18,10);
 for(let side of [-1,1]){
  let x=540.27+side*.13;
  let hip=[x,1.17,289.95],knee=[x-.08,1.14,290.49],ankle=[x+.02,1.12,291.05],foot=[x+.02,1.10,291.16];
  let grab=intimateScene.jointGrab;
  let kk=side<0?'leftKnee':'rightKnee',tk=side<0?'leftThigh':'rightThigh';
  let kd=bedOffset(kk,grab?.key===kk?grab.anchor:null),td=bedOffset(tk,grab?.key===tk?grab.anchor:null);
  hip=hip.map((v,i)=>v+td[i]*.3);knee=knee.map((v,i)=>v+kd[i]+td[i]*.8);
  ankle=ankle.map((v,i)=>v+kd[i]*.5+td[i]*.4);foot=foot.map((v,i)=>v+kd[i]*.5+td[i]*.4);
  limb(m,o,hip,knee,.13,.095,skin);
  m.sphere(...knee,.10,.10,.10,skin,12,7);
  limb(m,o,knee,ankle,.095,.055,skin);
  m.sphere(...foot,.075,.065,.16,skin,12,7);
 }
 // An arm reaches across the viewer in a gentle embrace.
 let sh=[540.15,1.40,288.76],el=[539.96,1.40+sway,288.88],hand=[539.72,1.42,289.00];
 let delta=bedOffset('arm',intimateScene.armGrab?intimateScene.armAnchor:null,.30);
 el=el.map((v,i)=>v+delta[i]*.5);hand=hand.map((v,i)=>v+delta[i]);
 limb(m,o,sh,el,.105,.08,skin);m.sphere(...el,.082,.082,.082,skin,12,7);
 limb(m,o,el,hand,.08,.052,skin);m.sphere(...hand,.09,.055,.12,skin,12,8);
 // The player is drawn separately for both camera modes.
}
function pronePlayer(m,hideHead=false){
 let body=new Mesh();human(body,player.x,player.z,player.yaw,anim,soft.x,playerUndressed?'heroBare':'hero');
 let c=Math.cos(player.yaw),s=Math.sin(player.yaw),a=proneAmount*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);
 let roll=proneAmount*Math.PI,rc=Math.cos(roll),rs=Math.sin(roll);
 for(let i=60;i<body.data.length;i+=30){
  if(hideHead&&(body.data[i+1]>1.51||body.data[i+11]>1.51||body.data[i+21]>1.51))continue;
  for(let j=0;j<30;j+=10){let k=i+j,dx=body.data[k]-player.x,dz=body.data[k+2]-player.z,y=body.data[k+1],lx0=dx*c-dz*s,lz0=dx*s+dz*c,lx=lx0*rc+lz0*rs,lz=-lx0*rs+lz0*rc;
   let nx0=body.data[k+3]*c-body.data[k+5]*s,nz0=body.data[k+3]*s+body.data[k+5]*c;
   let ny=y*ca-lz*sa+.24*sa,nz=y*sa+lz*ca,nx=nx0*rc+nz0*rs,nnz=-nx0*rs+nz0*rc,nny=body.data[k+4];
   let ry=nny*ca-nnz*sa,rz=nny*sa+nnz*ca;
   m.data.push(player.x+lx*c+nz*s,ny,player.z-lx*s+nz*c,nx*c+rz*s,ry,-nx*s+rz*c,...body.data.slice(k+6,k+10));
  }
 }
}
function firstPersonBody(m){
 if(proneAmount>.01){pronePlayer(m,true);return}
 let body=new Mesh();human(body,player.x,player.z,player.yaw,danceMode&&inClub()?performance.now()/200:anim,soft.x,playerUndressed?'heroBare':'hero');
 // Lean the upper body back slightly in the first-person view to keep the feet visible.
 let sx=Math.sin(player.yaw),sz=Math.cos(player.yaw);
 for(let i=0;i<body.data.length;i+=30){
  if(body.data[i+1]>1.51||body.data[i+11]>1.51||body.data[i+21]>1.51)continue;
  for(let j=0;j<30;j+=10){
   let k=i+j,y=body.data[k+1],f=Math.max(0,Math.min(1,(y-.75)/.76)),offset=.07-.28*f;
   m.data.push(body.data[k]+sx*offset,y,body.data[k+2]+sz*offset,...body.data.slice(k+3,k+10));
  }
 }
}
function camera(dt){if(mode==='look')return lookCamera();
 if(intimateScene&&intimateScene.bed){
 if(intimateScene.third){let b=intimateScene,x=(b.pose===1?539.15:539.45)+(b.dx||0),z=(b.pose===1?288.95:290.2)+(b.dz||0);
  return {eye:[x+Math.sin(b.yaw)*3,2.1+Math.max(0,-b.pitch),z+Math.cos(b.yaw)*3],at:[x,1.25,z]};
 }
 let {yaw,pitch,pose}=intimateScene,eye=pose===1?[539.2,1.47,288.25]:pose===2?[539.55,2.00,290.38]:[539.10,2.00,289.8],cp=Math.cos(pitch);
 eye[0]+=intimateScene.dx||0;eye[2]+=intimateScene.dz||0;yaw+=intimateScene.turn||0;
 return {eye,at:[eye[0]+Math.sin(yaw)*cp,eye[1]+Math.sin(pitch),eye[2]+Math.cos(yaw)*cp]};
 }
 if(firstPerson&&!player.car&&!intimateScene){let forward=.12+proneAmount*1.5,eye=[player.x+Math.sin(player.yaw)*forward,1.66-proneAmount*1.26,player.z+Math.cos(player.yaw)*forward],cp=Math.cos(pitch);
  return {eye,at:[eye[0]+Math.sin(cameraYaw)*cp,eye[1]-Math.sin(pitch),eye[2]+Math.cos(cameraYaw)*cp]};
 }
 if(armed())return weaponCamera(dt);
 if(intimateScene){let a=(performance.now()-intimateScene.start)/3500,ang=player.yaw+Math.sin(a*Math.PI)*.35;return {eye:[player.x+Math.cos(ang)*2.8,1.65,player.z+Math.sin(ang)*2.8],at:[player.x,1.25,player.z]}}let driving=!!player.car,dist=driving?8.3+Math.abs(player.car.speed)*.035:5.7,height=driving?4.1:2.9;let sx=Math.sin(cameraYaw),sz=Math.cos(cameraYaw),tx=player.x,tz=player.z,actual=dist;
 // Shorten the camera distance when a building blocks its view.
 for(let i=1;i<=16;i++){let d=dist*i/16,x=tx-sx*d,z=tz-sz*d;if(blocked(x,z,.2)){actual=Math.max(.65,d-.55);break}}
 let shoulder=shiftLock&&!driving ? .72 : 0;
 let desired=[tx-sx*actual+sz*shoulder,Math.max(1.1,height+Math.sin(pitch)*actual-proneAmount*1.3),tz-sz*actual-sx*shoulder];
 if(blocked(desired[0],desired[2],.18)){desired[0]=tx-sx*actual;desired[2]=tz-sz*actual;shoulder=0}
 let blend=Math.min(1,dt*15);for(let i=0;i<3;i++)camEye[i]+=(desired[i]-camEye[i])*blend;
 return {eye:camEye,at:[tx+sx*(driving?2.4:.35)+sz*shoulder,driving?1.15:1.28,tz+sz*(driving?2.4:.35)-sx*shoulder]};
}
function render(dt,t){updateProps(dt);resize();let cam=camera(dt);weaponCam=cam;
 let m=new Mesh();frameMesh=m;frameDt=dt;ultraQueue.length=0;ultraBuilds=0;for(const c of cars)if(distance(player,c)<(ultraOn?150:perfTier===0?48:85))drawCar(m,c);for(const p of walkers)if(distance(player,p)<(ultraOn?100:perfTier===0?28:55)){ultraSeed=p.seed||0;if(p.dead)drawFallen(m,p);else if(kneelActive(p))drawKneel(m,p,npcOutfit(p,'walker|'+p.color));else human(m,p.x,p.z,walkerYaw(p),p.phase,0,npcOutfit(p,'walker|'+p.color))}ultraSeed=1;
 for(let s of rpStations)if(distance(player,s)<65)drawRpStation(m,s);
 for(let s of stores)if(distance(player,s)<45){human(m,s.x+(s.type==='food'?-.6:0),s.z+1.4,0,0,0,storeTypes[s.type].keeper);ring(m,s.point[0],s.point[1],1.5,.27,storeTypes[s.type].color)}
 for(let h of districtHomes){if(Math.hypot(player.x-h.x,player.z-h.z)>65)continue;
  if(districtUnlocked.has(h.id))m.box(h.x-1.42,.25,h.z+10.55,.14,2.9,2.8,'#785e50');
  else{m.box(h.x,.25,h.z+12,2.9,2.95,.16,'#785e50');m.sphere(h.x+1.05,1.35,h.z+12.15,.10,.10,.10,'#d7b778',8,5)}
  if(!districtState.visitBackup||companion.name!==h.name){let n=districtResidents.get(h.id);if(kneelActive(n))drawKneel(m,n,npcOutfit(n,'nigola'));else human(m,n.x,n.z,n.yaw,0,0,npcOutfit(n,'nigola'))}
  let q=districtState.active;if(q&&q.step===0&&q.home===h.id){m.cylinder(h.x+5,1.6,h.z-5,.12,.65,'#efbb69',10);m.sphere(h.x+5,2.4,h.z-5,.17,.17,.17,'#efbb69',10,6)}
 }
 if(Math.hypot(player.x-300,player.z-179)<(perfTier===0?38:80)){for(let i=0;i<3;i++){let px=[278,300,322][i],a=t/1000*.62+i;performer(m,px+Math.cos(a)*1.1,159+Math.sin(a)*1.1,-a,t/1000,i)}}
 if(Math.hypot(player.x-420,player.z-302)<45){if(plumb<3){if(mode==='repair'){for(let k=0;k<8;k++){let a=t/260+k*2.4,rr=.15+(k%4)*.16;m.sphere(407+Math.cos(a)*rr,1.38+Math.abs(Math.sin(a*1.7))*.26,285.5+Math.sin(a)*rr,.025,.045,.025,'#a8cbd1',6,3)}}m.plane(407,1.335,285.5,2.4,1.65,'#709a9e');for(let j=0;j<3;j++){let rr=.14+((t/1000*.35+j/3)%1)*.52;ring(m,407,285.5,rr,1.35,'#9db9b6')}}if(kneelActive(tenant))drawKneel(m,tenant,npcOutfit(tenant,'tenant'));else human(m,tenant.x,tenant.z,tenant.yaw,tenant.phase,0,npcOutfit(tenant,'tenant'));if(plumb<2)plungerModel(m,437,299)}
 if(Math.hypot(player.x-540,player.z-301)<35){for(let i=0;i<houseGuests.length;i++){if(i===hiredGuest)continue;let n=houseGuests[i];if(kneelActive(n))drawKneel(m,n,npcOutfit(n,'hostess'+i));else human(m,n.x,n.z,n.yaw,0,0,npcOutfit(n,'hostess'+i))}}
 for(const n of nightlife)if(distance(player,n)<30){if(kneelActive(n))drawKneel(m,n,npcOutfit(n,'nigola'));else if(changedOutfits.has(n))human(m,n.x,n.z,Math.PI,0,0,npcOutfit(n,'nigola'));else drawNight(m,n,t/1000)}
 if(!intimateScene&&!companion.inside&&distance(player,companion)<45){let variant=hiredGuest>=0?'hostess'+hiredGuest:'nigola';if(kneelActive(companion))drawKneel(m,companion,npcOutfit(companion,variant));else human(m,companion.x,companion.z,companion.yaw,companion.phase,companion.soft,npcOutfit(companion,variant))}
 if(intimateScene&&intimateScene.bed){
  if(intimateScene.pose===1){bedEmbrace(m,t/1000);drawBedPlayer(m,!intimateScene.third)}
  else{seatedCompanion(m,intimateScene.pose);seatedBedPlayer(m,intimateScene.pose)}
  if(intimateScene.handMode)drawBedHand(m);
 }else if(intimateScene){let dx=Math.sin(player.yaw),dz=Math.cos(player.yaw);human(m,player.x-dx*.29,player.z-dz*.29,player.yaw,0,0,'hero');human(m,player.x+dx*.29,player.z+dz*.29,player.yaw+Math.PI,0,0,'nigola')}
 else if(player.car)drawCar(m,player.car,true);else if(mode==='repair')repairHuman(m,player.x,player.z,t/1000);else if(firstPerson&&mode!=='look')firstPersonBody(m);else if(proneAmount>.01)pronePlayer(m);else human(m,player.x,player.z,player.yaw,danceMode&&inClub()?t/1000*5:anim,soft.x,playerUndressed?'heroBare':'hero');
 let goal=navTarget();if(Math.hypot(player.x-goal[0],player.z-goal[1])<130)marker(m,goal[0],goal[1],t/1000);if(Math.hypot(player.x-shopPoint[0],player.z-shopPoint[1])<90)ring(m,shopPoint[0],shopPoint[1],2.7,.26,'#ed91b6');
 drawProps(m);drawWorldHand(m);drawStream(m,t);drawWater(m,t);drawCartoonSplashes(m);drawWeapons(m,t);
 let dynamic=upload(m,dynamicBuffer);let useShadow=shadowsOK&&perfTier>0;
 if(useShadow&&(!cachedLight||Math.hypot(player.x-shadowX,player.z-shadowZ)>3||ultraOn||t-shadowStamp>(perfTier===2?700:1500))){cachedLight=lightMatrix();shadowX=player.x;shadowZ=player.z;shadowStamp=t;shadowPass(cachedLight,dynamic)}
 let light=cachedLight||lightMatrix();
 let usePost=ultraOn&&setupPost(canvas.width,canvas.height);gl.bindFramebuffer(gl.FRAMEBUFFER,usePost?post.buffers[0]:null);gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);if(perfTier===2)drawSky(cam,t);gl.enable(gl.DEPTH_TEST);gl.useProgram(program);
 let vp=multiply(perspective(weaponFov(),canvas.width/canvas.height,.12,450),lookAt(cam.eye,cam.at));if(intimateScene&&intimateScene.bed&&bedBlur){
 let layer=intimateScene.layer,pt=intimateScene.pose===1?[540.2,1.26,289.1,1]:[540.6,1.65,290.1,1],q=[0,0,0,0];
 for(let r=0;r<4;r++)for(let c=0;c<4;c++)q[r]+=vp[c*4+r]*pt[c];
 if(q[3]>.15&&Math.abs(q[0]/q[3])<1.5&&Math.abs(q[1]/q[3])<1.5){
 layer.style.display='block';layer.style.left=(50+50*q[0]/q[3])+'%';layer.style.top=(50-50*q[1]/q[3])+'%';
 layer.style.width=Math.min(65,30/q[3])+'vw';layer.style.height=Math.min(60,42/q[3])+'vh';
 }else layer.style.display='none';
 }
 gl.uniformMatrix4fv(uVP,false,vp);gl.uniform3fv(uEye,cam.eye);gl.uniformMatrix4fv(uLightVP,false,light);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,shadowTex);gl.uniform1i(uShadow,0);gl.uniform1f(uShadows,useShadow?1:0);gl.uniform1f(uQuality,ultraOn?3:perfTier);gl.uniform1f(uWind,ultraOn?t/1000+1:0);gl.uniform1f(uTime,t/1000);draw(roadGPU);
 // Reject chunks behind the camera and outside its horizontal field of view.
 let fx=cam.at[0]-cam.eye[0],fz=cam.at[2]-cam.eye[2],fl=Math.hypot(fx,fz)||1;fx/=fl;fz/=fl;
 let cone=Math.tan(Math.PI/6.3)*canvas.width/canvas.height;
 function visible(ch,radius){let x=ch.x-cam.eye[0],z=ch.z-cam.eye[2],forward=x*fx+z*fz,side=Math.abs(x*fz-z*fx);
  return forward>-radius&&side<Math.max(0,forward)*cone+radius*1.5;
 }
 for(const ch of detailChunks)if(Math.hypot(ch.x-player.x,ch.z-player.z)<(perfTier===0?115:185)&&visible(ch,90))draw(ch.g);
 for(const ch of chunks){let d=Math.hypot(ch.x-player.x,ch.z-player.z);if(d<(ultraOn?420:335)&&visible(ch,100)){if(d>=(ultraOn?420:perfTier===0?115:180))draw(ch.low);else{draw(ch.g);if(ultraOn&&d<270)ultraChunk(ch,d);else draw(ch.p)}}}if(Math.hypot(player.x-armoryPoint[0],player.z-armoryPoint[1])<200)draw(armoryGPU);drawStores();drawUltraQueue();draw(dynamic);if(usePost)runPost();
}
function sneakerIcon(c,x,y,size){c.save();c.translate(x,y);c.scale(size/24,size/24);c.fillStyle='#ed91b6';c.beginPath();c.roundRect(-12,-12,24,24,4);c.fill();c.fillStyle='#20242e';c.beginPath();c.moveTo(-8,1);c.lineTo(-7,-6);c.lineTo(-3,-5);c.lineTo(0,-1);c.lineTo(4,1);c.lineTo(8,2);c.quadraticCurveTo(10,3,9,6);c.lineTo(-9,6);c.closePath();c.fill();c.strokeStyle='#ed91b6';c.lineWidth=1.1;c.beginPath();c.moveTo(-8,4);c.lineTo(8,4);c.moveTo(-2,-2);c.lineTo(-4,0);c.moveTo(1,0);c.lineTo(-1,2);c.stroke();c.restore()}
function clubIcon(c,x,y,size){c.save();c.translate(x,y);c.scale(size/24,size/24);c.fillStyle='#87c9eb';c.beginPath();c.roundRect(-12,-12,24,24,4);c.fill();c.fillStyle='#234561';c.beginPath();c.moveTo(0,7);c.bezierCurveTo(-3,4,-9,0,-9,-4);c.bezierCurveTo(-9,-9,-3,-10,0,-5);c.bezierCurveTo(3,-10,9,-9,9,-4);c.bezierCurveTo(9,0,3,4,0,7);c.fill();c.restore()}
function pipeIcon(c,x,y,size){c.save();c.translate(x,y);c.scale(size/24,size/24);c.fillStyle='#e7a74f';c.beginPath();c.roundRect(-12,-12,24,24,4);c.fill();c.strokeStyle='#40352b';c.lineWidth=3.6;c.lineCap='round';c.beginPath();c.moveTo(-6,7);c.lineTo(3,-2);c.stroke();c.lineWidth=2.8;c.beginPath();c.arc(5,-5,4,0.2,4.5);c.stroke();c.restore()}
function drawMap(c,w,h,large=false){let sx=w/W,sz=h/D;c.fillStyle='#465661';c.fillRect(0,0,w,h);for(let ix=0;ix<NX;ix++)for(let iz=0;iz<NZ;iz++){let x=ix*SIZE,z=iz*SIZE;c.fillStyle=(ix+iz*3)%9===3?'#66885f':'#819399';c.fillRect((x+15)*sx,(z+15)*sz,90*sx,90*sz)}let t=navTarget();c.fillStyle='#f9c373';c.beginPath();c.arc(t[0]*sx,t[1]*sz,large?6:3.5,0,TAU);c.fill();sneakerIcon(c,shopPoint[0]*sx,shopPoint[1]*sz,large?24:15);clubIcon(c,clubPoint[0]*sx,clubPoint[1]*sz,large?24:15);pipeIcon(c,plumbPoint[0]*sx,plumbPoint[1]*sz,large?24:15);for(let [p,label,col] of [[racePoint,'R','#e47756'],[taxiPoint,'T','#e8bf59'],[photoPoint,'F','#8db2d7']]){c.fillStyle=col;c.beginPath();c.arc(p[0]*sx,p[1]*sz,large?10:6,0,TAU);c.fill();c.fillStyle='#283641';c.font='bold '+(large?12:8)+'px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(label,p[0]*sx,p[1]*sz);c.textAlign='left';c.textBaseline='alphabetic'}clubIcon(c,nightHouse[0]*sx,nightHouse[1]*sz,large?24:15);if(waypoint){c.strokeStyle='#9df5df';c.lineWidth=2;c.beginPath();c.arc(waypoint[0]*sx,waypoint[1]*sz,large?15:9,0,TAU);c.stroke()}c.save();c.translate(player.x*sx,player.z*sz);c.rotate(-player.yaw+Math.PI/2);c.fillStyle='#89f0db';c.beginPath();c.moveTo(large?9:5,0);c.lineTo(large?-6:-4,large?-6:-3);c.lineTo(large?-6:-4,large?6:3);c.closePath();c.fill();c.restore()}
function updateUI(){let t=navTarget(),d=Math.round(Math.hypot(player.x-t[0],player.z-t[1]));$('#cash').textContent='$ '+cash.toLocaleString('pl-PL');$('#distance').textContent=d+' m';$('#bearingDistance').textContent=d+' m';let bearing=Math.atan2(t[0]-player.x,t[1]-player.z)-cameraYaw;$('#bearingArrow').style.transform='rotate('+bearing+'rad)';
 const tasks=['Porozmawiaj z Martą w domu.','Znajdź przepychaczkę w łazience.','Podejdź do zlewu i użyj przepychaczki.','Dokończ naprawę odpływu kluczem.','Wróć do Marty po zapłatę.'];
 if(bedroomTrip){$('#missionTitle').textContent='Spotkanie · '+companion.name;$('#missionStep').textContent='DOM';$('#missionText').textContent='Podejdź z '+(hiredGuest>=0?'towarzyszką':'Nigolą')+' do łóżka w Domu Nocy. Naciśnij E.'}
 else if(districtState.active){let q=districtState.active;$('#missionTitle').textContent=districtTitles[q.home][q.slot];$('#missionStep').textContent='ETAP '+(q.step+1)+' / 2';$('#missionText').textContent=q.step===0?'Wejdź do domu '+homeById(q.home).name+' i naciśnij E przy terminalu.':'Przekaż wynik mieszkańcowi '+homeById(questRecipient(q)).name+'.'}
 else if(rpGoal()){let s=rpStations[rpState.route??rpState.delivery?.to];$('#missionTitle').textContent=rpState.delivery?'Dostawa RP':'Rynek RP';$('#missionStep').textContent='PUNKT '+(s.id+1);$('#missionText').textContent='Dotrzyj do zaznaczonego punktu i naciśnij E.'}
 else if(extraJob){let names={race:'Wyścig uliczny',taxi:'Kurs taxi',photo:'Fotoreportaż'};$('#missionTitle').textContent=names[extraJob];$('#missionStep').textContent=extraJob==='race'?Math.ceil(extraTime)+' s':('PUNKT '+(extraStep+1));$('#missionText').textContent=extraJob==='race'?'Przejedź przez kolejne punkty przed końcem czasu.':extraJob==='taxi'?'Dostarcz pasażera pod wskazany adres.':'Podejdź do punktu i naciśnij E, aby zrobić zdjęcie.'}
 else if(plumbActive()){$('#missionTitle').textContent='Praca hydraulika';$('#missionStep').textContent='ETAP '+(plumb+1)+' / 5';$('#missionText').textContent=tasks[plumb]}
 else if(waypoint){$('#missionTitle').textContent=waypoint===racePoint?'Wyścig uliczny':waypoint===taxiPoint?'Kurs taxi':waypoint===photoPoint?'Fotoreportaż':waypoint===nightHouse?'Dom Nocy':waypoint===plumbPoint?'Praca hydraulika':waypoint===clubPoint?'Klub Nocne Serce':'Sklep z butami';$('#missionStep').textContent='TRASA';$('#missionText').textContent=[racePoint,taxiPoint,photoPoint].includes(waypoint)?'Dotrzyj do startu i naciśnij E.':waypoint===nightHouse?'Podążaj do Domu Nocy.':waypoint===plumbPoint?'Jedź do domu Marty i zapukaj do drzwi.':waypoint===clubPoint?'Podążaj do niebieskiego serca.':'Podążaj do różowego znacznika sklepu.'}
 else{$('#missionStep').textContent='ETAP '+(stage+1)+' / 3';$('#missionTitle').textContent=stage===0?'Pierwszy kurs':stage===1?'Odbiór przesyłki':'Dostawa w mieście';$('#missionText').textContent=stage===0?'Wsiądź do żółtego samochodu przed Tobą.':stage===1?'Jedź do złotego punktu i odbierz przesyłkę.':'Dostarcz przesyłkę do złotego punktu na mapie.'}
 let sp=player.car?Math.round(Math.abs(player.car.speed)*3.6):0;$('#speed').textContent=sp;$('#speedBar').style.width=Math.min(100,sp/105*100)+'%';$('#vehicleLabel').textContent=player.car?'POJAZD':'PIESZO';let p=$('#prompt'),near=!player.car&&nearestCar();p.textContent=(!extraJob&&Math.hypot(player.x-racePoint[0],player.z-racePoint[1])<5)?'E · Start wyścigu':(!extraJob&&Math.hypot(player.x-taxiPoint[0],player.z-taxiPoint[1])<5)?'E · Zabierz pasażera':(!extraJob&&Math.hypot(player.x-photoPoint[0],player.z-photoPoint[1])<5)?'E · Rozpocznij fotoreportaż':(extraJob==='photo'&&closeTo(extraTarget(),5))?'E · Zrób zdjęcie':bedroomTrip&&!player.car&&player.x>522&&player.x<558&&player.z>282&&player.z<320&&Math.hypot(player.x-540,player.z-290)<3?'E · Podejdź do łóżka':closeTo(nightHouse,4)?'E · Wejdź do Domu Nocy':(!player.car&&player.x>536&&player.x<544&&player.z>316&&player.z<320)?'E · Wyjdź z Domu Nocy':(!player.car&&houseGuests.some(n=>Math.hypot(n.x-player.x,n.z-player.z)<2.5))?'E · Porozmawiaj':closeTo(plumbPoint,4)&&!inPipeHouse()?'E · Wejdź do domu Marty':inPipeHouse()&&Math.abs(player.x-420)<3&&player.z>317?'E · Wyjdź z domu':inPipeHouse()&&plumbActive()&&closeTo(pipeTarget(),3)?(['E · Porozmawiaj z Martą','E · Weź przepychaczkę','E · Użyj przepychaczki','E · Napraw odpływ','E · Odbierz zapłatę'][plumb]):inClub()&&Math.abs(player.x-300)<4&&player.z>201?'E · Wyjście z klubu':inClub()&&player.x>323?'E · Zamów przy barze':inClub()&&player.z>170&&player.z<190?'E · Taniec':(!player.car&&Math.hypot(player.x-clubPoint[0],player.z-clubPoint[1])<4)?'E · Klub Nocne Serce':(!player.car&&nearCompanion()&&!nearestCar()&&!inShop())?'E · Porozmawiaj z Nigolą':(!player.car&&nearNight())?'E · Porozmawiaj':inShop()?'E · Obejrzyj buty':player.car?'E · Wysiądź z pojazdu':near?'E · Wsiądź do pojazdu':'Kliknij świat, aby obracać kamerę myszą';p.classList.add('show');let mins=Math.floor(clock)%1440;$('#time').textContent=String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0');drawMap($('#mini').getContext('2d'),230,170);if(mode==='map'){let big=$('#bigMap');if(big)drawMap(big.getContext('2d'),big.width,big.height,true)}}
function release(){if(document.pointerLockElement===canvas)document.exitPointerLock();keys={}}
function show(modeName){paused=true;mode=modeName;release();$('#overlay').classList.toggle('repair-mode',modeName==='repair');$('#overlay').classList.remove('hidden');let body=$('#dialogBody');if(mode==='map'){body.innerHTML='<h1>Mapa miasta</h1><p>Złoty punkt to misja. Różowy but oznacza sklep. Niebieskie serce oznacza klub. Pomarańczowy klucz oznacza misję hydraulika.</p><canvas id="bigMap" width="720" height="600"></canvas><div class="menu-actions"><button id="routeShop">Trasa do sklepu 👟</button><button id="routeClub">Trasa do klubu</button><button id="routePipe">Misja hydraulika</button><button id="routeHouse">Dom Nocy</button><button id="routeRace">Wyścig</button><button id="routeTaxi">Taxi</button><button id="routePhoto">Fotoreportaż</button><button id="abortExtra">Zakończ dodatkowe zlecenie</button><button id="routeMission">Trasa do misji</button></div>';drawMap($('#bigMap').getContext('2d'),720,600,true);$('#routeShop').onclick=()=>{waypoint=shopPoint;close();toast('Wyznaczono trasę do sklepu')};for(let [id,point,name] of [['routeRace',racePoint,'wyścigu'],['routeTaxi',taxiPoint,'taxi'],['routePhoto',photoPoint,'fotoreportażu']])$('#'+id).onclick=()=>{if(extraJob){toast('Najpierw zakończ bieżące zlecenie');return}waypoint=point;close();toast('Trasa do '+name)};$('#abortExtra').onclick=()=>{extraJob=null;extraStep=0;extraTime=0;waypoint=null;close();saveProgress();toast('Zakończono dodatkowe zlecenie')};$('#routeHouse').onclick=()=>{waypoint=nightHouse;close();toast('Trasa do Domu Nocy')};$('#routePipe').onclick=()=>{waypoint=plumbPoint;close();toast('Trasa do domu Marty')};$('#routeClub').onclick=()=>{waypoint=clubPoint;close();toast('Wyznaczono trasę do klubu')};$('#routeMission').onclick=()=>{waypoint=null;close();toast('Trasa do misji')}}else if(mode==='shop'){shopSelection=shoe;renderShop()}else if(mode==='graphics'){body.innerHTML='<h1>Wydajność grafiki</h1><p>Aktualnie '+Math.round(fpsAvg)+' FPS. Tryb niski zmniejsza rozdzielczość i liczbę szczegółów. Ultra ma nowe modele aut, postaci i miasta. Wymaga mocnej karty graficznej.</p><div class="menu-actions" id="qualityOptions"></div>';for(const [id,label] of [['auto','Auto'],['low','Niska'],['medium','Średnia'],['high','Wysoka'],['ultra','Ultra (eksperymentalna)']]){let b=document.createElement('button');b.textContent=label+(perfSetting===id?' ✓':'');b.onclick=()=>{perfSetting=id;try{localStorage.setItem('neon-graphics',id)}catch{}applyPerf();close();toast('Ustawiono jakość: '+label)};$('#qualityOptions').appendChild(b)}}else if(mode==='tenant'){body.innerHTML='<h1>Marta · zlecenie</h1><p>„Dobrze, że jesteś. Woda w kuchni nie odpływa. Przepychaczka powinna być w łazience. Naprawisz to, zanim rozliczymy czynsz?”</p><div class="menu-actions"><button id="startPipe">Podejmij się naprawy</button><button id="laterPipe">Później</button></div>';$('#startPipe').onclick=()=>{plumb=1;close();saveProgress();toast('Znajdź przepychaczkę w łazience')};$('#laterPipe').onclick=close}else if(mode==='payment'){body.innerHTML='<h1>Marta · rozliczenie</h1><p>„Działa! Dzięki za pomoc. Oto zapłata za naprawę.”</p><div class="menu-actions"><button id="collectPipe">Odbierz $500</button></div>';$('#collectPipe').onclick=()=>{plumb=5;cash+=500;saveStyle();saveProgress();close();toast('Naprawa ukończona! +$500')}}else if(mode==='repair'){renderRepair()}else if(mode==='bar'){body.innerHTML='<h1>Bar · Nocne Serce</h1><p>Owocowy mocktail z lodem kosztuje $25.</p><div class="menu-actions"><button id="orderDrink" '+(cash<25?'disabled':'')+'>Zamów · $25</button><button id="leaveBar">Zamknij</button></div>';$('#orderDrink').onclick=()=>{if(cash>=25){cash-=25;saveStyle();close();toast('Mocktail gotowy!')}};$('#leaveBar').onclick=close}else if(mode==='club'){body.innerHTML='<h1>Klub Nocne Serce</h1><p>Wejście do klubu. Tutaj możesz spotkać Nigolę i porozmawiać z dorosłymi gośćmi.</p><div class="menu-actions"><button id="clubEnter">Wejdź</button><button id="clubLeave">Odejdź</button></div>';$('#clubEnter').onclick=()=>{close();toast('Witaj w Nocnym Sercu')};$('#clubLeave').onclick=close}else if(mode==='companion'){body.innerHTML='<h1>Nigola</h1><p>26 lat · Twoja towarzyszka</p><p>„Co robimy dalej?”</p><div class="menu-actions"><button id="follow">Chodź ze mną</button><button id="stay">Zostań tutaj</button><button id="inviteIntimacy">Zaproś na intymną chwilę</button></div>';$('#follow').onclick=()=>{companion.follow=true;close();toast('Nigola idzie z Tobą')};$('#stay').onclick=()=>{companion.follow=false;close();toast('Nigola zostaje tutaj')};$('#inviteIntimacy').onclick=()=>{body.innerHTML='<h1>Wyjazd z Nigolą</h1><p>„Jedźmy do domu. Mam ochotę spędzić z Tobą noc.”</p><div class="menu-actions"><label class="fade-option"><input id="useBlur" type="checkbox" checked> Rozmyj scenę w łóżku</label><button id="agreeIntimacy">Jedźmy do Domu Nocy</button><button id="declineIntimacy">Zrezygnuj</button></div>';$('#agreeIntimacy').onclick=()=>{bedBlur=$('#useBlur').checked;bedroomTrip=true;companion.follow=true;waypoint=null;close();saveProgress();toast('Jedź z Nigolą do Domu Nocy. Trasa na mapie M.')};$('#declineIntimacy').onclick=close}}else if(mode==='guest'&&selectedNight){body.innerHTML='<h1>'+selectedNight.name+'</h1><p>'+selectedNight.age+' lat · Dom Nocy</p><p>„Witaj. Miło Cię poznać.”</p><div class="menu-actions"><button id="guestClose">Zamknij</button></div>';$('#guestClose').onclick=close}else if(mode==='night'&&selectedNight){body.innerHTML='<h1>'+selectedNight.name+'</h1><p>'+selectedNight.age+' lat · osoba świadcząca usługi towarzyskie</p><p>„Dobry wieczór. W mieście jest dziś sporo ludzi. Miło Cię poznać.”</p><div class="menu-actions"><button id="nightClose">Pożegnaj się</button></div>';$('#nightClose').onclick=close}else body.innerHTML='<h1>Grand Theft Pohno VI</h1><p>Miasto w perspektywie trzeciej osoby. Kliknij świat, aby sterować kamerą myszą.</p><ul><li><b>WASD</b> — chodzenie lub jazda</li><li><b>Mysz / strzałki ← →</b> — obrót kamery</li><li><b>E</b> — wsiądź lub wysiądź</li><li><b>Shift</b> — bieg lub szybsza jazda</li><li><b>N</b> — rozmowa z Nigolą lub przywołanie</li><li><b>Spacja</b> — hamulec ręczny</li><li><b>M</b> — mapa miasta</li><li><b>Esc</b> — zwolnij mysz lub zamknij okno</li></ul><p class="subtle">Postęp zapisuje się automatycznie w tej przeglądarce.</p><div class="menu-actions"><button id="manualSave">Zapisz teraz</button></div>';if(mode==='help')$('#manualSave').onclick=()=>{saveProgress();toast('Zapisano postęp')}}
function shoeDrawing(f){let high=f.shape===1||f.shape===2,top=high?'M22 64 L24 24 Q35 14 51 24 L68 45':'M22 64 L26 41 Q40 31 52 42 L68 48';return `<svg viewBox="0 0 170 96" role="img" aria-label="Podgląd buta"><defs><linearGradient id="upper" x2="0.7" y2="1"><stop stop-color="${f.color}"/><stop offset="1" stop-color="#394455"/></linearGradient></defs><ellipse cx="84" cy="83" rx="71" ry="6" fill="#07151d55"/><path d="${top} Q83 55 96 58 L132 64 Q149 67 151 74 L148 78 L21 77 Z" fill="url(#upper)" stroke="#d5d9dc" stroke-opacity=".35" stroke-width="2"/><path d="M20 74 Q65 78 102 73 Q127 72 151 73 L152 80 Q126 85 103 83 L21 84 Q17 82 20 74Z" fill="#e2d9c9"/><path d="M35 64 Q52 70 66 64 L96 55 Q76 69 57 71Z" fill="#f2d8af" opacity=".8"/><g stroke="#e9dfd0" stroke-width="2.5" stroke-linecap="round"><path d="M58 44 l-8 9 M68 48 l-8 9 M78 52 l-8 9 M88 56 l-8 9"/></g></svg>`}
function renderShop(){let body=$('#dialogBody');if(!footwear.some(f=>f.id===shopSelection))shopSelection='street';let f=footwear.find(f=>f.id===shopSelection),owned=ownedShoes.includes(f.id);body.innerHTML='<h1>Buty · Neon Footwear</h1><p>Przejrzyj modele i wybierz parę do przymierzenia.</p><div class="shoe-preview">'+shoeDrawing(f)+'<div><small>'+f.type+'</small><b>'+f.name+'</b><span>'+(owned?'W szafie':'$ '+f.price)+'</span></div></div><div class="shoe-grid"></div><div class="menu-actions"><button id="buyShoe" '+((shoe===f.id||(!owned&&cash<f.price))?'disabled':'')+'>'+(shoe===f.id?'Założone':owned?'Załóż':'Kup i załóż')+'</button><span>Saldo $ '+cash.toLocaleString('pl-PL')+'</span></div>';let grid=body.querySelector('.shoe-grid');for(const item of footwear){let b=document.createElement('button');b.className='shoe-tile'+(item.id===f.id?' active':'');b.innerHTML='<i style="background:'+item.color+'"></i><span>'+item.name+'<small>'+item.type+'</small></span>';b.onclick=()=>{shopSelection=item.id;renderShop()};grid.appendChild(b)}$('#buyShoe').onclick=()=>{if(!owned){if(cash<f.price)return;cash-=f.price;ownedShoes.push(f.id)}shoe=f.id;saveStyle();renderShop();toast('Założono '+f.name)}}

function renderRepair(){let body=$('#dialogBody'),isPump=plumb===2,need=isPump?6:5;body.innerHTML='<h1>'+(isPump?'Odetkaj zlew':'Napraw odpływ')+'</h1><p>'+(isPump?'Naciskaj przycisk, aby pracować przepychaczką.':'Obracaj kluczem, aby dokończyć naprawę.')+'</p><div class="repair-visual"><span id="repairTool">'+(isPump?'🪠':'🔧')+'</span></div><div class="repair-track"><i id="repairBar"></i></div><div class="menu-actions"><button id="repairPress">'+(isPump?'Naciśnij przepychaczkę':'Obróć klucz')+'</button><span id="repairCount">0 / '+need+'</span></div>';$('#repairPress').onclick=pumpRepair;$('#repairBar').style.width=Math.min(100,pumpCount/need*100)+'%';$('#repairCount').textContent=pumpCount+' / '+need}
function pumpRepair(){if(mode!=='repair')return;let need=plumb===2?6:5;pumpCount++;saveProgress();let bar=$('#repairBar'),tool=$('#repairTool');if(bar)bar.style.width=Math.min(100,pumpCount/need*100)+'%';if(tool){tool.classList.remove('work');void tool.offsetWidth;tool.classList.add('work')}$('#repairCount').textContent=Math.min(pumpCount,need)+' / '+need;if(pumpCount>=need){plumb++;pumpCount=0;close();saveProgress();toast(plumb===3?'Woda opada. Dokończ naprawę odpływu.':'Zlew działa! Wróć do Marty.')}}
function intimateMoment(useFade=true){if(!useFade){intimateScene={start:performance.now()};mode='intimateScene';$('#overlay').classList.add('hidden');setTimeout(()=>{if(!intimateScene)return;intimateScene=null;intimateMoments++;clock+=30;saveProgress();close();toast('Spędziliście chwilę razem')},3500);return}let fade=document.createElement('div');fade.className='intimate-fade';document.body.appendChild(fade);requestAnimationFrame(()=>fade.classList.add('dark'));setTimeout(()=>{intimateMoments++;clock+=30;saveProgress();close();fade.textContent='Po wspólnej chwili';setTimeout(()=>{fade.classList.remove('dark');setTimeout(()=>fade.remove(),500);toast('Wróciliście do miasta')},700)},650)}
function finishBed(){if(!intimateScene||!intimateScene.bed)return;
 release();
 clearTimeout(intimateScene.timer);intimateScene.layer.remove();if(intimateScene.controls)intimateScene.controls.remove();if(intimateScene.curtain)intimateScene.curtain.remove();intimateScene=null;bedroomTrip=false;intimateMoments++;clock+=60;player.x=540;player.z=294;player.yaw=0;cameraYaw=0;camEye=[540,2.9,288.3];companion.x=543;companion.z=294;companion.inside=false;returnGuest();mode='';close();saveProgress();toast('Odpoczęliście razem w łóżku')}
 function close(){if(mode==='bedScene'){finishBed();return}leaveLook?.();paused=false;mode='';$('#overlay').classList.add('hidden');$('#overlay').classList.remove('repair-mode');keys={}}
document.addEventListener('keydown',e=>{let k=e.key.toLowerCase();
 if(k==='f'&&!e.repeat&&!paused){e.preventDefault();toggleNpcOutfit();return}
 if(k==='k'&&!e.repeat&&!paused){e.preventDefault();toggleWater();return}
 if(k==='o'&&!e.repeat&&!paused){e.preventDefault();startStream();return}
 if(k==='h'&&!e.repeat&&(mode===''||mode==='help')){e.preventDefault();if(mode==='help')close();else showBindings();return}
 if(k==='y'&&!paused&&!e.repeat){e.preventDefault();toggleWorldHand();return}
 if(k==='t'&&!paused&&!e.repeat){e.preventDefault();toggleGrab();return}
 if(k==='z'&&!e.repeat&&!paused){e.preventDefault();toggleProne();return}
 if(k==='n'&&!paused&&!e.repeat){e.preventDefault();toggleFirstPerson();return}
 if(k==='b'&&!paused&&!e.repeat){if(!companion.inside){if(nearCompanion())show('companion');else{companion.follow=true;toast('Towarzyszka będzie podążać')}}return}
 if(k==='g'&&!paused&&!e.repeat){e.preventDefault();toggleKneel();return}
 if(k==='x'&&!paused&&!e.repeat){e.preventDefault();toggleShiftLock();return}
 if(k==='j'&&!e.repeat&&!paused&&playerUndressed&&!player.car){avatarPose=!avatarPose;try{localStorage.setItem('neon-avatar-pose',String(avatarPose))}catch{}toast('Zmieniono ustawienie modelu');return}
 if(k==='u'&&!e.repeat&&!paused){e.preventDefault();toggleOutfit();return}
 if(mode==='bedScene'){
  if(['1','2','3'].includes(k)){e.preventDefault();setBedPose(Number(k))}
  else if(k==='n'&&!e.repeat){intimateScene.third=!intimateScene.third}
  else if(k==='t'&&!e.repeat){e.preventDefault();toggleGrab()}
  else if(k==='y'&&!e.repeat){e.preventDefault();toggleBedHand()}
  else if(k==='escape')finishBed();
  else if(['w','a','s','d','q','e'].includes(k)){e.preventDefault();keys[k]=true}
  return
 }
 if(mode==='repair'&&(k===' '||k==='e')){e.preventDefault();if(!e.repeat)pumpRepair();return}if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();if(e.repeat&&['e','m','h','escape'].includes(k))return;if(k==='escape'){if(paused)close();return}if(k==='m'){if(mode==='map')close();else show('map');return}if(k==='n'&&!paused){if(!companion.inside){if(nearCompanion())show('companion');else{companion.follow=true;toast('Nigola będzie podążać')}}return}if(k==='h'){if(mode==='help')close();else show('help');return}if(k==='e'){interact();return}if(!paused)keys[k]=true});document.addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);addEventListener('blur',()=>keys={});
$('#perfBtn').onclick=()=>show('graphics');$('#helpBtn').onclick=()=>show('help');$('#mapBtn').onclick=()=>show('map');$('#close').onclick=close;$('#overlay').onclick=e=>{if(e.target.id==='overlay')close()};
let pitch=0,dragging=false,prevX=0,prevY=0;
canvas.addEventListener('wheel',e=>{
 if(mode==='bedScene'&&intimateScene?.handMode&&[1,3].includes(intimateScene.pose)){
  e.preventDefault();intimateScene.handReach=Math.max(0,Math.min(1,(intimateScene.handReach||0)-e.deltaY*.0015));
 }
},{passive:false});
function clampLookPitch(value){return armed()&&!firstPerson?Math.max(-1.1,Math.min(1.1,value)):firstPerson?Math.max(-1.55,Math.min(1.55,value)):Math.max(-.55,Math.min(.6,value))}
canvas.addEventListener('click',()=>{if((!paused||mode==='bedScene')&&matchMedia('(pointer:fine)').matches&&document.pointerLockElement!==canvas){try{let p=canvas.requestPointerLock();if(p&&p.catch)p.catch(()=>toast('Przytrzymaj mysz, aby obracać kamerę'))}catch{}}});
canvas.addEventListener('pointerdown',e=>{dragging=true;prevX=e.clientX;prevY=e.clientY});addEventListener('pointerup',()=>dragging=false);addEventListener('pointercancel',()=>dragging=false);
document.addEventListener('mousemove',e=>{
 if(worldHand&&!paused&&!player.car&&(document.pointerLockElement===canvas||dragging)){
  handSide=Math.max(-1,Math.min(1,handSide+(e.movementX||0)*.008));
  if(headTarget)headTurn=Math.max(-1,Math.min(1,headTurn-(e.movementY||0)*.008));
  else handReach=Math.max(0,Math.min(1,handReach-(e.movementY||0)*.008));
  return
 }
 if(mode==='bedScene'&&intimateScene&&intimateScene.handMode){
  if(document.pointerLockElement===canvas||dragging){intimateScene.handU=Math.max(-1,Math.min(1,(intimateScene.handU||0)+(e.movementX||0)*.009));intimateScene.handV=Math.max(-1,Math.min(1,(intimateScene.handV||0)-(e.movementY||0)*.009))}return
 }
 if(mode==='bedScene'&&intimateScene){if(document.pointerLockElement===canvas||dragging){intimateScene.yaw=Math.max(-.8,Math.min(2.2,intimateScene.yaw+(e.movementX||0)*.003));intimateScene.pitch=Math.max(-1.55,Math.min(.5,intimateScene.pitch-(e.movementY||0)*.002))}return}
 if(paused)return;if(document.pointerLockElement===canvas||dragging){if(!player.car)cameraYaw+=(e.movementX||0)*.003;pitch=clampLookPitch(pitch+(e.movementY||0)*.002)}});
canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch'&&dragging&&mode==='bedScene'&&intimateScene){intimateScene.yaw=Math.max(-.8,Math.min(2.2,intimateScene.yaw+(e.clientX-prevX)*.008));intimateScene.pitch=Math.max(-1.55,Math.min(.5,intimateScene.pitch-(e.clientY-prevY)*.005));prevX=e.clientX;prevY=e.clientY;return}
 if(e.pointerType==='touch'&&dragging&&!paused){if(!player.car)cameraYaw+=(e.clientX-prevX)*.008;pitch=clampLookPitch(pitch+(e.clientY-prevY)*.005);prevX=e.clientX;prevY=e.clientY}});
// Touch controls remain available on phones and tablets.
const touch=document.createElement('div');touch.className='touch';touch.innerHTML='<div class="pad"><button data-k="w">▲</button><button data-k="a">◀</button><button data-k="s">▼</button><button data-k="d">▶</button></div><button class="touch-action" data-k="e">E</button>';document.body.appendChild(touch);
touch.querySelectorAll('button').forEach(b=>{let k=b.dataset.k;b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(k==='e')interact();else keys[k]=true};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys[k]=false});
const progressKey='neon-district-progress-v3';
// The bed is solid. Resume a bed scene at its bedside after a reload.
function resumePosition(x,z){
 if(!Number.isFinite(x)||!Number.isFinite(z))return null;
 if(!blocked(x,z,.34))return [x,z];
 if(x>=522&&x<=558&&z>=282&&z<=320){
  if(!blocked(540,294,.34))return [540,294];
 }
 for(let r=.5;r<=8;r+=.5)for(let k=0;k<16;k++){
  let a=k*TAU/16,nx=x+Math.sin(a)*r,nz=z+Math.cos(a)*r;
  if(!blocked(nx,nz,.34))return [nx,nz];
 }
 return null;
}
function saveProgress(){try{let c=player.car;localStorage.setItem(progressKey,JSON.stringify({x:player.x,z:player.z,yaw:player.yaw,cameraYaw,cash,stage,round,clock,plumb,pumpCount,intimateMoments,bedroomTrip,bedBlur,extraJob,extraStep,extraTime,shoe,ownedShoes,waypoint:waypoint===racePoint?'race':waypoint===taxiPoint?'taxi':waypoint===photoPoint?'photo':waypoint===nightHouse?'house':waypoint===plumbPoint?'pipe':waypoint===clubPoint?'club':waypoint===shopPoint?'shop':null,companion:{x:companion.x,z:companion.z,yaw:companion.yaw,follow:companion.follow},car:c?{x:c.x,z:c.z,yaw:c.yaw,color:c.color}:null}));let badge=$('#saveStatus');if(badge)badge.textContent='● Zapisano'}catch{let badge=$('#saveStatus');if(badge)badge.textContent='Brak zapisu'}}
function restoreProgress(){try{let p=JSON.parse(localStorage.getItem(progressKey)||'null');if(!p)return;let pos=resumePosition(p.x,p.z);if(pos){player.x=pos[0];player.z=pos[1];player.yaw=Number.isFinite(p.yaw)?p.yaw:0;cameraYaw=Number.isFinite(p.cameraYaw)?p.cameraYaw:player.yaw;camEye=[player.x-Math.sin(cameraYaw)*5.7,3,player.z-Math.cos(cameraYaw)*5.7]}
 if(typeof p.bedroomTrip==='boolean')bedroomTrip=p.bedroomTrip;if(typeof p.bedBlur==='boolean')bedBlur=p.bedBlur;
 for(let [key,set] of Object.entries({cash:v=>cash=v,stage:v=>stage=v,round:v=>round=v,clock:v=>clock=v,plumb:v=>plumb=v,pumpCount:v=>pumpCount=v,intimateMoments:v=>intimateMoments=v,extraStep:v=>extraStep=v,extraTime:v=>extraTime=v}))if(Number.isFinite(p[key]))set(p[key]);if(['race','taxi','photo'].includes(p.extraJob))extraJob=p.extraJob;if(p.shoe)shoe=p.shoe;if(Array.isArray(p.ownedShoes))ownedShoes=p.ownedShoes;waypoint=p.waypoint==='race'?racePoint:p.waypoint==='taxi'?taxiPoint:p.waypoint==='photo'?photoPoint:p.waypoint==='house'?nightHouse:p.waypoint==='pipe'?plumbPoint:p.waypoint==='club'?clubPoint:p.waypoint==='shop'?shopPoint:null;
 if(p.companion&&Number.isFinite(p.companion.x)&&Number.isFinite(p.companion.z)){Object.assign(companion,p.companion);companion.inside=false}
 if(p.car&&Number.isFinite(p.car.x)&&Number.isFinite(p.car.z)&&!blocked(p.car.x,p.car.z,1)){let c={...p.car,parked:false,speed:0,roll:0,pitch:0};player.car=c;player.x=c.x;player.z=c.z;player.yaw=c.yaw;cameraYaw=c.yaw;if(companion.follow)companion.inside=true}
 saveStyle();toast('Wczytano zapis gry');}catch{}}
const baseDistrictMap=drawMap;
drawMap=function(c,w,h,large=false){
 baseDistrictMap(c,w,h,large);c.save();
 for(let s of rpStations){let x=s.x/W*w,z=s.z/D*h,r=large?4:2;c.fillStyle={work:'#65c8c0',buyer:'#e6ab60',courier:'#8bb6df',locker:'#b798cf'}[s.type];c.beginPath();c.arc(x,z,r,0,TAU);c.fill();if(large){c.font='9px system-ui';c.fillStyle='#182a36';c.fillText(String(s.id+1),x+r+1,z+3)}}
 for(let home of districtHomes){let x=home.x/W*w,z=home.z/D*h,r=large?5:2.5;c.fillStyle='#b9e8d1';c.strokeStyle='#294b47';c.lineWidth=1;c.beginPath();c.rect(x-r,z-r,r*2,r*2);c.fill();c.stroke();if(large){c.font='10px system-ui';c.fillStyle='#17382e';c.fillText(String(home.id+1),x+r+2,z+3)}}c.restore();
};
// ---------------------------------------------------------------------------
// Lokale w całym mieście: fryzjerzy, sklepy z ubraniami i kebaby.
const storeTypes={
 barber:{name:'Fryzjer',sign:'FRYZJER',color:'#c8484e',trim:'#e9e2d6',wall:'#57707c',pin:'F',keeper:'walker|#e1ded6',near:'najbliższego fryzjera'},
 clothes:{name:'Sklep z ubraniami',sign:'CIUCHY',color:'#8a5fb0',trim:'#e8dcc9',wall:'#6d6078',pin:'U',keeper:'walker|#8a5fb0',near:'najbliższego sklepu z ubraniami'},
 food:{name:'Kebab u Zenka',sign:'KEBAB',color:'#d98a2f',trim:'#f0dfbd',wall:'#7c6248',pin:'K',keeper:'walker|#b5563c',near:'najbliższego kebaba'}
};
const stores=[];
(()=>{
 let order=['barber','clothes','food'];
 for(let iz=0;iz<NZ;iz++)for(let ix=0;ix<NX;ix++){
  if((ix+2*iz)%5||(ix+iz*3)%9===3||districtBlocks.some(([a,b])=>a===ix&&b===iz)||(ix===4&&iz===2)||(ix===3&&iz===2)||(ix===2&&iz===1)||(ix===1&&iz===0))continue;
  let x=ix*SIZE+38,z=iz*SIZE+99;if(blocked(x,z,2.9)||blocked(x-3,z,2.9)||blocked(x+3,z,2.9))continue;
  stores.push({x,z,type:order[stores.length%3],point:[x,z+5]});
  obstacles.push({x:x-4.6,z:z-3,w:9.2,d:.2,h:3.4},{x:x-4.6,z:z-3,w:.2,d:6,h:3.4},{x:x+4.4,z:z-3,w:.2,d:6,h:3.4},{x:x-4.4,z:z+2.1,w:8.8,d:.7,h:1});
 }
})();
function buildStore(type){
 let t=storeTypes[type],m=new Mesh();
 m.plane(0,.24,0,9.2,6,'#9a8f84');m.box(0,.22,-2.9,9.2,3.4,.2,t.wall);for(let s of [-1,1])m.box(s*4.5,.22,0,.2,3.4,6,t.wall);
 m.box(0,3.6,.2,9.6,.2,6.8,'#39424a');m.box(0,3.05,3.05,9.4,.16,.12,t.trim);m.box(0,3.78,3.3,t.sign.length*.72+.9,1.15,.14,'#20282f');sign(m,t.sign,0,3.95,3.4,.115,t.trim);
 // Striped awning and counter.
 for(let k=0;k<12;k++){let x=-4.4+k*.8;m.quad([x-.4,3.5,3.2],[x+.4,3.5,3.2],[x+.4,3.02,4.35],[x-.4,3.02,4.35],k%2?t.color:t.trim,[0,.92,.38]);m.box(x,2.86,4.34,.8,.17,.03,k%2?t.color:t.trim)}
 m.box(0,.24,2.45,8.8,.9,.6,t.color);m.box(0,1.14,2.45,8.9,.08,.78,t.trim);for(let k=0;k<9;k++)m.box(-4+k,.34,2.77,.06,.7,.03,t.trim);
 m.box(0,3.5,0,5,.06,.22,'#f3d9a1');
 if(type==='barber'){
  for(let k=-1;k<=1;k++){let x=k*2.5;m.box(x,1.25,-2.76,1.5,1.5,.05,'#c8a06a');m.box(x,1.33,-2.72,1.34,1.34,.05,'#7594a2');m.box(x,1,-2.6,1.7,.08,.4,'#e1dccf');for(let j=0;j<4;j++)m.cylinder(x-.5+j*.3,1.08,-2.6,.045,.17,['#c8484e','#5686ae','#d0a452','#d2c8b8'][j],8);
   m.cylinder(x,.25,-1.3,.34,.07,'#b7c0c4',14);m.cylinder(x,.3,-1.3,.08,.35,'#8d979c',8);m.box(x,.65,-1.3,.68,.16,.66,'#2f2a2c');m.box(x,.8,-.98,.64,.75,.14,'#2f2a2c');for(let s of [-1,1])m.box(x+s*.37,.85,-1.3,.07,.06,.5,'#b7c0c4')}
  for(let j=0;j<9;j++){m.cylinder(4.15,1.3+j*.14,3.05,.13,.14,['#c8484e','#eee9df','#4c74a8'][j%3],12)}m.sphere(4.15,2.66,3.05,.15,.15,.15,'#b7c0c4',12,7);m.sphere(4.15,1.27,3.05,.15,.12,.15,'#b7c0c4',12,7);
 }else if(type==='clothes'){
  let cols=['#526d83','#a83f45','#e4e0d6','#33373d','#4d8a6a','#d0a452','#8a5fb0','#c77f9b'];
  for(let level of [0,1]){m.cylinder(-3.9,2.9-level*1.25,-2.45,.01,.01,'#b7c0c4',4);m.box(0,2.95-level*1.3,-2.5,8,.05,.05,'#b7c0c4');for(let k=0;k<17;k++){let x=-3.8+k*.475,c=cols[(k*3+level*2)%8];m.box(x,2.15-level*1.3,-2.5,.09,.76,.5,c);m.box(x,2.78-level*1.3,-2.5,.02,.16,.04,'#d8dde0')}}
  for(let s of [-1,1]){let x=s*3.2,c=s<0?'#a83f45':'#4d8a6a',o={x,z:-.3,yaw:0};m.cylinder(x,.25,-.3,.3,.05,'#39424a',14);m.cylinder(x,.3,-.3,.03,.65,'#b7c0c4',6);loft(m,o,[[.9,.25,.14],[1.1,.24,.14],[1.3,.32,.17],[1.45,.3,.14],[1.5,.09,.08],[1.62,.07,.07]],c);ballLocal(m,o,0,1.78,0,.12,.16,.13,'#e4ddd0',12,8)}
  m.box(0,.25,-.4,2.6,.75,1.2,'#8a6f57');for(let k=0;k<5;k++)for(let j=0;j<3;j++)m.box(-1+k*.5,1+j*.07,-.4,.42,.065,.55,cols[(k+j*2)%8]);
 }else{
  m.cylinder(-2.6,1.2,-1.9,.06,1.9,'#b7c0c4',8);m.cylinder(-2.6,1.45,-1.9,.24,1.15,'#a8683c',14,.42);m.box(-2.6,.25,-1.9,1.3,.95,.9,'#b7c0c4');m.box(-3.15,1.25,-2.1,.1,1.5,.6,'#d96a3a');
  m.box(1.4,.25,-2.2,5,.95,.9,'#b7c0c4');for(let k=0;k<6;k++)m.box(-.6+k*.8,1.2,-2.2,.65,.1,.6,['#6fa05a','#c8484e','#e9dfb8','#d98a2f','#8f5a8c','#a8683c'][k]);
  m.box(1.2,2,-2.77,5.6,1.05,.06,'#20282f');for(let k=0;k<3;k++){m.box(-.6+k*1.8,2.15,-2.72,1.4,.7,.05,['#d98a2f','#c8484e','#6fa05a'][k]);m.cylinder(-.6+k*1.8,2.3,-2.68,.3,.05,'#f0dfbd',12)}
  for(let k=0;k<4;k++)m.cylinder(2+k*.28,1.22,2.4,.05,.24,['#c8484e','#e9dfb8','#d98a2f','#4d8a6a'][k],8,.03);
 }
 return upload(m);
}
for(let id in storeTypes)storeTypes[id].gpu=buildStore(id);
function drawStores(){for(const s of stores)if(Math.hypot(player.x-s.x,player.z-s.z)<(perfTier===0?120:230))drawAt(storeTypes[s.type].gpu,s.x,s.z)}
function nearStore(){return player.car?null:stores.find(s=>Math.hypot(player.x-s.point[0],player.z-s.point[1])<3.4)||null}
function routeStore(type){
 let s=stores.filter(s=>s.type===type).sort((a,b)=>distance(player,a)-distance(player,b))[0];if(!s)return;
 waypoint=s.point;close();toast('Trasa do '+storeTypes[type].near);
}

// Wygląd gracza. Pierwsza pozycja na każdej liście jest darmowa.
const lookParts={
 hair:{title:'Fryzura',items:[{id:'short',name:'Krótkie',price:0},{id:'bald',name:'Łysy',price:20},{id:'buzz',name:'Na jeża',price:25},{id:'mohawk',name:'Irokez',price:60},{id:'afro',name:'Afro',price:70},{id:'long',name:'Długie',price:65},{id:'curly',name:'Loki',price:55}]},
 hairColor:{title:'Kolor włosów',items:[{id:'dark',name:'Ciemny',color:'#332d29',price:0},{id:'brown',name:'Brąz',color:'#6d4a33',price:30},{id:'blond',name:'Blond',color:'#d9b66b',price:40},{id:'ginger',name:'Rudy',color:'#b5562c',price:40},{id:'grey',name:'Siwy',color:'#a9abae',price:40},{id:'pink',name:'Różowy',color:'#e0609c',price:60},{id:'blue',name:'Niebieski',color:'#3f7fd0',price:60},{id:'green',name:'Zielony',color:'#4fae62',price:60}]},
 beard:{title:'Zarost',items:[{id:'none',name:'Bez zarostu',price:0},{id:'mustache',name:'Wąsy',price:20},{id:'goatee',name:'Kozia bródka',price:25},{id:'full',name:'Pełna broda',price:35}]},
 top:{title:'Góra',items:[{id:'blue',name:'Niebieska bluza',color:'#526d83',price:0},{id:'hoodie',name:'Czarna bluza z kapturem',color:'#2d3036',style:'hoodie',price:120},{id:'red',name:'Czerwona bluza z kapturem',color:'#a83f45',style:'hoodie',price:120},{id:'tee',name:'Biały T-shirt',color:'#e4e0d6',style:'tee',price:45},{id:'hawaii',name:'Koszula hawajska',color:'#2f8f8a',style:'hawaii',price:150},{id:'leather',name:'Kurtka skórzana',color:'#3b2f2b',style:'jacket',price:320},{id:'suit',name:'Garnitur',color:'#2b3142',style:'suit',price:600}]},
 bottom:{title:'Dół',items:[{id:'jeans',name:'Dżinsy',color:'#3e536b',price:0},{id:'black',name:'Czarne spodnie',color:'#27292e',price:60},{id:'khaki',name:'Bojówki',color:'#7c7350',price:80},{id:'track',name:'Dresy z paskiem',color:'#30343c',style:'track',price:90},{id:'shorts',name:'Szorty',color:'#b59a6b',style:'shorts',price:50}]},
 hat:{title:'Nakrycie głowy',items:[{id:'none',name:'Bez czapki',price:0},{id:'cap',name:'Czapka z daszkiem',color:'#a83f45',price:40},{id:'beanie',name:'Czapka zimowa',color:'#3d4a5c',price:35},{id:'fedora',name:'Kapelusz',color:'#4a3b31',price:130}]},
 glasses:{title:'Okulary',items:[{id:'none',name:'Bez okularów',price:0},{id:'dark',name:'Przeciwsłoneczne',color:'#15181c',price:70},{id:'gold',name:'Złote oprawki',color:'#c79a3f',price:180}]}
};
const look={owned:[]};for(let k in lookParts)look[k]=lookParts[k].items[0].id;
try{let s=JSON.parse(localStorage.getItem('gtp-look-v1')||'null');if(s){for(let k in lookParts)if(lookParts[k].items.some(i=>i.id===s[k]))look[k]=s[k];if(Array.isArray(s.owned))look.owned=s.owned}}catch{}
function saveLook(){try{localStorage.setItem('gtp-look-v1',JSON.stringify(look))}catch{}saveStyle();saveProgress()}
function lookItem(part){return lookParts[part].items.find(i=>i.id===look[part])}
function lookKey(){return Object.keys(lookParts).map(k=>look[k]).join(',')}
function drawHair(m,o,bob,hair){
 let y=bob,s=look.hat==='none'?look.hair:look.hair==='long'?'long':look.hair==='bald'?'bald':'buzz',b=(...a)=>ballLocal(m,o,a[0],a[1]+y,a[2],a[3],a[4],a[5],a[6]||hair,16,9);
 if(s==='buzz'){b(0,1.80,-.03,.213,.205,.205)}
 if(s==='short'){b(0,1.87,-.035,.22,.16,.215);b(0,1.73,-.15,.20,.14,.13)}
 if(s==='mohawk'){b(0,1.79,-.035,.209,.20,.20,'#8d6a55');for(let k=0;k<7;k++){let a=-.55+k*.36;b(0,1.78+Math.cos(a)*.26,-.02-Math.sin(a)*.22,.032,.10,.07)}}
 if(s==='afro'){b(0,1.93,-.06,.33,.27,.30);b(0,1.78,-.16,.31,.25,.22)}
 if(s==='curly')for(let k=0;k<26;k++){let a=k*2.4,h=k/25,r=.19*Math.sqrt(1-h*h*.9);b(Math.cos(a)*r,1.80+h*.20,-.05+Math.sin(a)*r*.9,.07,.065,.07)}
 if(s==='long'){b(0,1.87,-.035,.225,.165,.22);b(0,1.68,-.15,.215,.26,.12);for(let q of [-1,1])b(q*.17,1.62,-.07,.07,.24,.10);b(0,1.48,-.17,.19,.17,.08)}
 let brd=look.beard;
 if(brd==='mustache'||brd==='full')for(let q of [-1,1])b(q*.035,1.665,.185,.048,.017,.024);
 if(brd==='goatee'||brd==='full')b(0,1.545,.145,.062,.055,.05);
 if(brd==='full'){b(0,1.56,.075,.15,.09,.11);for(let q of [-1,1])b(q*.155,1.63,.055,.04,.11,.08)}
 let hat=lookItem('hat'),c=hat.color;
 if(hat.id==='cap'){b(0,1.86,-.015,.232,.165,.232,c);b(0,1.865,.25,.15,.018,.15,c);b(0,2.02,-.015,.025,.015,.025,c)}
 if(hat.id==='beanie'){b(0,1.87,-.02,.235,.20,.232,c);loft(m,o,[[1.80+y,.236,.232,-.02],[1.88+y,.24,.236,-.02]],'#566880')}
 if(hat.id==='fedora'){loft(m,o,[[1.85+y,.36,.38],[1.862+y,.36,.38],[1.868+y,.225,.24]],c,22);loft(m,o,[[1.865+y,.222,.235],[2.02+y,.20,.21],[2.06+y,.13,.15],[2.045+y,.01,.01]],c,22);loft(m,o,[[1.87+y,.226,.239],[1.915+y,.222,.235]],'#1f1a18',22)}
 if(look.glasses!=='none'){let g=lookItem('glasses').color;for(let q of [-1,1]){b(q*.085,1.765,.205,.066,.045,.02,look.glasses==='dark'?g:'#40545c');localBox(m,o,q*.195,1.755+y,.10,.012,.02,.22,g)}localBox(m,o,0,1.765+y,.215,.07,.014,.016,g)}
}
function drawTopDetails(m,o,bob){
 let t=lookItem('top'),b=(x,y,z,rx,ry,rz,c)=>ballLocal(m,o,x,y+bob,z,rx,ry,rz,c,10,6);
 if(t.style==='hoodie'){b(0,1.44,-.14,.19,.10,.10,t.color);b(0,1.45,-.15,.13,.05,.06,'#1c1e22');b(0,1.12,.13,.15,.065,.045,'#22252a');for(let q of [-1,1])localBox(m,o,q*.045,1.24+bob,.178,.012,.17,.012,'#e4e0d6')}
 else if(t.style==='suit'){b(0,1.30,.145,.085,.17,.045,'#e9e6df');localBox(m,o,0,1.16+bob,.185,.045,.27,.014,'#a83f45');for(let q of [-1,1]){b(q*.10,1.30,.155,.032,.16,.03,'#1f2431')}b(0,1.10,.165,.014,.014,.01,'#11131a')}
 else if(t.style==='jacket'){b(0,1.27,.15,.075,.20,.04,'#d8d2c6');for(let q of [-1,1]){b(q*.13,1.41,.10,.075,.04,.06,'#2a211e');localBox(m,o,q*.085,1.02+bob,.172,.012,.38,.012,'#aeb5b8')}}
 else if(t.style==='hawaii')for(let k=0;k<26;k++){let a=k*2.4,yy=1.02+(k%9)*.045,r=.02+yy*.0;b(Math.cos(a)*(yy>1.25?.34:.27),yy,Math.sin(a)*(yy>1.25?.18:.145),.035,.03,.022,['#f2b84b','#e8657f','#f3eee2'][k%3])}
 else if(t.style==='tee')b(0,1.30,.172,.07,.055,.012,'#c8484e');
 else{b(0,1.27,.15,.115,.22,.038,'#e5cfc0');localBox(m,o,0,1.05,.17,.022,.37,.025,'#c7a896')}
}
function lookCamera(){
 let s=Math.sin(player.yaw),c=Math.cos(player.yaw),d=lookZoom?1.15:3.0,y=lookZoom?1.78:1.25,side=innerWidth>760?d*.32:0;
 return {eye:[player.x+s*d+c*.15,y+.12,player.z+c*d-s*.15],at:[player.x-c*side,y,player.z+s*side]};
}
let lookZoom=false;
function showLookStore(s){
 if(playerUndressed){toast('Najpierw załóż strój (U)');return}
 const barber=s.type==='barber',parts=barber?['hair','hairColor','beard']:['top','bottom','hat','glasses'];
 let tab=parts[0],before={...look};show('look');mode='look';prone=false;proneAmount=0;player.x=s.point[0];player.z=s.point[1]+.4;player.yaw=0;cameraYaw=Math.PI;anim=0;
 $('#overlay').classList.add('look-mode');const body=$('#dialogBody');lookZoom=barber;
 const restore=()=>{for(let k of parts)look[k]=before[k]};
 const draw=()=>{
  let item=lookItem(tab),paid=!item.price||look.owned.includes(tab+':'+item.id),same=before[tab]===item.id,free=paid&&!barber,cost=same||free||!item.price?0:item.price;
  body.innerHTML='<h1>'+storeTypes[s.type].name+'</h1><p>Kliknij, aby przymierzyć. Płacisz dopiero po zatwierdzeniu.</p><div class="look-tabs"></div><div class="look-grid"></div><div class="menu-actions"><button id="lookBuy">'+(same?'Masz na sobie':cost?(barber?'Zapłać · $':'Kup i załóż · $')+cost:'Załóż')+'</button><span>Saldo $ '+cash.toLocaleString('pl-PL')+'</span></div>';
  for(let p of parts){let b=document.createElement('button');b.textContent=lookParts[p].title;b.className=p===tab?'active':'';b.onclick=()=>{look[tab]=before[tab];tab=p;lookZoom=barber||p==='hat'||p==='glasses';draw()};body.querySelector('.look-tabs').appendChild(b)}
  for(let i of lookParts[tab].items){let b=document.createElement('button');b.className=look[tab]===i.id?'active':'';b.innerHTML='<i style="background:'+(i.color||'#4b6370')+'"></i><span>'+i.name+'<small>'+(before[tab]===i.id?'Masz na sobie':!i.price?'Za darmo':!barber&&look.owned.includes(tab+':'+i.id)?'W szafie':'$'+i.price)+'</small></span>';b.onclick=()=>{look[tab]=i.id;draw()};body.querySelector('.look-grid').appendChild(b)}
  let buy=$('#lookBuy');buy.disabled=same||cash<cost;buy.onclick=()=>{if(cash<cost)return;cash-=cost;if(!barber&&item.price&&!paid)look.owned.push(tab+':'+item.id);before[tab]=item.id;saveLook();toast(item.name+' · gotowe');draw()};
 };
 leaveLook=()=>{restore();leaveLook=null;$('#overlay').classList.remove('look-mode');camEye=[player.x,3,player.z+5.7]};
 draw();
}
let leaveLook=null;
function showFood(){
 show('food');const body=$('#dialogBody');
 const draw=()=>{
  body.innerHTML='<h1>Kebab u Zenka</h1><p>„Mieszany, łagodny? Wszystko przywraca zdrowie.”</p><p>HP '+Math.ceil(arsenal.hp)+' / 100 · saldo $'+cash.toLocaleString('pl-PL')+'</p><div class="menu-actions"></div>';
  for(let [name,price,hp] of [['Lemoniada',8,15],['Zapiekanka',15,30],['Kebab XXL',30,70]]){let b=document.createElement('button');b.textContent=name+' · $'+price+' · +'+hp+' HP';b.disabled=cash<price||arsenal.hp>=100;b.onclick=()=>{if(cash<price)return;cash-=price;arsenal.hp=Math.min(100,arsenal.hp+hp);saveArsenal();saveStyle();saveProgress();draw()};body.querySelector('.menu-actions').appendChild(b)}
 };draw();
}
function openStore(s){if(waypoint===s.point)waypoint=null;if(s.type==='food')showFood();else showLookStore(s)}
// ---------------------------------------------------------------------------
// Bronie, zbrojownia, zadania Wiktora i zdrowie gracza.
const weapons=[
 {id:'pistol',name:'Pistolet',damage:34,rate:.26,mag:12,pack:36,packCost:60,price:400,spread:.008,range:110,reload:1.1,sound:[.16,1900]},
 {id:'smg',name:'PM',damage:17,rate:.08,mag:30,pack:90,packCost:110,price:900,spread:.028,range:90,reload:1.5,auto:true,sound:[.10,2600]},
 {id:'shotgun',name:'Strzelba',damage:14,pellets:8,rate:.85,mag:6,pack:18,packCost:90,price:1400,spread:.055,range:45,reload:2,sound:[.34,1000]},
 {id:'rifle',name:'Karabin',damage:30,rate:.11,mag:30,pack:90,packCost:160,price:2400,spread:.012,range:170,reload:1.8,auto:true,sound:[.17,1500]},
 {id:'rocket',name:'Wyrzutnia rakiet',damage:0,rate:1.2,mag:1,pack:3,packCost:400,price:0,spread:.002,range:200,reload:2.2,sound:[.45,500]}
];
const weaponById=id=>weapons.find(w=>w.id===id),armoryPoint=[204,106],gangCenter=[420,60];
const arsenal={owned:{},hp:100,armor:0,quest:0,got:[]};
// quest: 0 brak · 1 skrzynki · 2 powrót po pistolet · 3 wolne · 4 gang · 5 powrót po wyrzutnię · 6 koniec
try{
 let s=JSON.parse(localStorage.getItem('gtp-arsenal-v1')||'null');
 if(s){
  for(const w of weapons){let o=s.owned?.[w.id];if(o)arsenal.owned[w.id]={clip:Math.max(0,Math.min(w.mag,o.clip|0)),ammo:Math.max(0,o.ammo|0)}}
  if(Number.isFinite(s.hp))arsenal.hp=Math.max(1,Math.min(100,s.hp));
  if(Number.isFinite(s.armor))arsenal.armor=Math.max(0,Math.min(100,s.armor));
  if(Number.isInteger(s.quest)&&s.quest>=0&&s.quest<=6)arsenal.quest=s.quest;
  if(Array.isArray(s.got))arsenal.got=s.got.filter(i=>[0,1,2].includes(i));
 }
}catch{}
function saveArsenal(){try{localStorage.setItem('gtp-arsenal-v1',JSON.stringify(arsenal))}catch{}}
function freeSpot(x,z,r=1){
 if(!blocked(x,z,r))return [x,z];
 for(let d=2;d<=40;d+=2)for(let k=0;k<12;k++){let a=k*TAU/12,nx=x+Math.sin(a)*d,nz=z+Math.cos(a)*d;if(!blocked(nx,nz,r))return [nx,nz]}
 return [x,z];
}
const crateSpots=[[60,104],[300,104],[344,256]].map(p=>freeSpot(...p));
const foes=[],pickups=[],tracers=[],sparks=[],blasts=[],rockets=[];
let weaponId=null,triggerHeld=false,triggerFresh=false,aiming=false,fireCooldown=0,reloadLeft=0,recoil=0,lockFailed=false;
let weaponCam=null,weaponDist=3.4,hurtDelay=0,runOverDelay=0,protectedFor=0,foePose=false,armoryGPU=null,weaponHud=null;

function armed(){return !!weaponId&&!player.car&&!playerUndressed&&!prone&&!worldHand&&!danceMode&&!intimateScene&&mode!=='repair'&&mode!=='look'}
function heroArmed(){return armed()&&!firstPerson}
function armoryNear(){return !player.car&&Math.hypot(player.x-armoryPoint[0],player.z-armoryPoint[1])<3.6}
function aliveFoes(){return foes.filter(f=>!f.dead)}
function weaponGoal(){
 if(extraJob||plumbActive()||waypoint)return null;
 if(arsenal.quest===1){let i=[0,1,2].find(i=>!arsenal.got.includes(i));return i===undefined?armoryPoint:crateSpots[i]}
 if(arsenal.quest===4){let f=aliveFoes().sort((a,b)=>distance(player,a)-distance(player,b))[0];return f?[f.x,f.z]:gangCenter}
 return arsenal.quest===2||arsenal.quest===5?armoryPoint:null;
}
function equipWeapon(id){
 if(id&&!arsenal.owned[id]){toast(weaponById(id).name+' · jeszcze nie masz tej broni');return}
 if(id&&player.car){toast('Wysiądź, aby wyjąć broń');return}
 if(id&&playerUndressed){toast('Najpierw załóż strój (U)');return}
 if(id&&prone){toast('Najpierw wstań (Z)');return}
 if(id){worldHand=false;headTarget=null;danceMode=false}
 weaponId=id;reloadLeft=0;triggerHeld=triggerFresh=aiming=false;toast(id?weaponById(id).name:'Broń schowana');
}
function cycleWeapon(step){
 let list=[null,...weapons.filter(w=>arsenal.owned[w.id]).map(w=>w.id)];
 if(list.length<2){toast('Nie masz broni. Zajrzyj do zbrojowni.');return}
 equipWeapon(list[(list.indexOf(weaponId)+step+list.length)%list.length]);
}
function startReload(){
 let w=weaponById(weaponId),o=w&&arsenal.owned[w.id];
 if(!o||!armed()||reloadLeft>0||o.clip>=w.mag)return;
 if(!o.ammo){toast('Brak amunicji');return}
 reloadLeft=w.reload;
}

let audio=null,noiseBuffer=null;
function boom(length,cutoff,volume=.3){
 try{
  audio=audio||new AudioContext();if(audio.state==='suspended')audio.resume();
  if(!noiseBuffer){noiseBuffer=audio.createBuffer(1,audio.sampleRate,audio.sampleRate);let d=noiseBuffer.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
  let src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain(),now=audio.currentTime;
  src.buffer=noiseBuffer;filter.type='lowpass';filter.frequency.setValueAtTime(cutoff,now);filter.frequency.exponentialRampToValueAtTime(120,now+length);
  gain.gain.setValueAtTime(volume,now);gain.gain.exponentialRampToValueAtTime(.001,now+length);
  src.connect(filter).connect(gain).connect(audio.destination);src.start(now,Math.random()*.4,length);
 }catch{}
}

// Ray against walls, ground, vehicles and people. Returns the nearest hit.
function rayWalls(o,d,max){
 let best=max;
 for(const b of obstacles){
  if(b.doorId!==undefined&&districtUnlocked.has(b.doorId))continue;
  let t0=0,t1=best,ok=true;
  for(const [k,lo,hi] of [[0,b.x,b.x+b.w],[2,b.z,b.z+b.d],[1,0,.22+(b.h??30)]]){
   if(Math.abs(d[k])<1e-7){if(o[k]<lo||o[k]>hi){ok=false;break}continue}
   let a=(lo-o[k])/d[k],c=(hi-o[k])/d[k];if(a>c)[a,c]=[c,a];
   t0=Math.max(t0,a);t1=Math.min(t1,c);if(t0>t1){ok=false;break}
  }
  if(ok&&t0<best)best=t0;
 }
 return best;
}
function rayHit(o,d,max,min=0){
 let hit={t:rayWalls(o,d,max),type:null,target:null};
 if(hit.t<max)hit.type='wall';
 if(d[1]<-1e-6){let t=(.05-o[1])/d[1];if(t>0&&t<hit.t)hit={t,type:'ground',target:null}}
 for(const c of cars){
  let dx=o[0]-c.x,dz=o[2]-c.z;if(Math.hypot(dx,dz)>max+4)continue;
  let r=carRect(c),p=[dx*r.u[0]+dz*r.u[1],o[1],dx*r.v[0]+dz*r.v[1]],q=[d[0]*r.u[0]+d[2]*r.u[1],d[1],d[0]*r.v[0]+d[2]*r.v[1]],t0=min,t1=hit.t,ok=true;
  for(const [k,lo,hi] of [[0,-r.w,r.w],[1,.15,1.5],[2,-r.l,r.l]]){
   if(Math.abs(q[k])<1e-7){if(p[k]<lo||p[k]>hi){ok=false;break}continue}
   let a=(lo-p[k])/q[k],b=(hi-p[k])/q[k];if(a>b)[a,b]=[b,a];t0=Math.max(t0,a);t1=Math.min(t1,b);if(t0>t1){ok=false;break}
  }
  if(ok&&t0<hit.t)hit={t:t0,type:'car',target:c};
 }
 let flat=d[0]*d[0]+d[2]*d[2];
 if(flat>1e-7)for(const p of [...walkers,...foes]){
  if(p.dead)continue;
  let dx=o[0]-p.x,dz=o[2]-p.z,b=dx*d[0]+dz*d[2],c=dx*dx+dz*dz-.36*.36,disc=b*b-flat*c;if(disc<0)continue;
  let t=(-b-Math.sqrt(disc))/flat,y=o[1]+d[1]*t;if(t>min&&t<hit.t&&y>0&&y<2)hit={t,type:'person',target:p,y};
 }
 hit.point=o.map((v,i)=>v+d[i]*hit.t);return hit;
}
function spray(p,col,count,force=2){
 for(let i=0;i<count;i++)sparks.push({x:p[0],y:p[1],z:p[2],vx:(Math.random()-.5)*force*2,vy:Math.random()*force,vz:(Math.random()-.5)*force*2,life:.25+Math.random()*.35,col,size:.025+Math.random()*.035});
 if(sparks.length>160)sparks.splice(0,sparks.length-160);
}
function personSplash(p){
 for(let i=0;i<6;i++){let a=Math.random()*TAU,v=.5+Math.random();cartoonSplashes.push({x:p[0],y:p[1],z:p[2],vx:Math.cos(a)*v,vy:.5+Math.random(),vz:Math.sin(a)*v,life:.4+Math.random()*.3,size:.03+Math.random()*.03})}
 if(cartoonSplashes.length>120)cartoonSplashes.splice(0,cartoonSplashes.length-120);
}
function hurtPerson(p,damage){
 if(p.dead)return;p.hp=(p.hp??100)-damage;p.alert=12;
 if(p.hp>0)return;
 p.dead=performance.now();p.gone=14;kneelStates.delete(p);
 pickups.push({x:p.x,z:p.z,cash:p.foe?90:10+Math.floor(Math.random()*40),life:60});
 if(p.foe&&arsenal.quest===4&&!aliveFoes().length){arsenal.quest=5;saveArsenal();toast('Gang rozbity! Wróć do Wiktora po nagrodę')}
}
function hurtCar(c,damage){
 if(c.wreck)return;c.hp=(c.hp??100)-damage;
 if(c.hp<=0&&c.fuse===undefined)c.fuse=.18;
}
function explode(x,y,z){
 blasts.push({x,y,z,life:.75});spray([x,y+.3,z],'#f0a24e',26,7);boom(.9,700,.55);panic(45);
 for(const p of [...walkers,...foes]){let d=Math.hypot(p.x-x,p.z-z);if(d<7)hurtPerson(p,190*(1-d/8))}
 for(const c of cars){let d=Math.hypot(c.x-x,c.z-z);if(d<7)hurtCar(c,150*(1-d/9))}
 let d=Math.hypot(player.x-x,player.z-z);if(d<7)hurtPlayer(95*(1-d/7.5));
}
function panic(radius){for(const p of walkers)if(!p.dead&&distance(p,player)<radius){p.flee=7;let away=p.horizontal?p.x-player.x:p.z-player.z;if(Math.random()<.85)p.dir=away>=0?1:-1}}

function hurtPlayer(damage){
 if(protectedFor>0||paused||damage<=0)return;
 if(player.car)damage*=.5;
 let absorbed=Math.min(arsenal.armor,damage*.7);arsenal.armor-=absorbed;arsenal.hp-=damage-absorbed;hurtDelay=7;
 weaponHud?.hurt.animate([{opacity:.55},{opacity:0}],{duration:420});
 if(arsenal.hp<=0)knockOut();
}
function crashDamage(speed){let v=Math.abs(speed);if(v>13)hurtPlayer((v-11)*2.2)}
function knockOut(){
 let bill=Math.min(150,Math.floor(cash*.2));cash-=bill;arsenal.hp=100;arsenal.armor=0;protectedFor=4;equipWeapon(null);
 if(player.car){let c=player.car;c.parked=true;c.speed=0;cars.push(c);player.car=null}
 if(companion.inside)companion.inside=false;
 let [x,z]=freeSpot(118,125,.5);player.x=x;player.z=z;player.yaw=cameraYaw=0;camEye=[x,3,z-5.7];
 if(companion.follow){companion.x=x-2;companion.z=z-2}
 if(extraJob==='race'||extraJob==='taxi'){extraJob=null;extraStep=0;extraTime=0}
 foes.length=0;rockets.length=0;keys={};saveStyle();saveProgress();saveArsenal();
 weaponHud?.hurt.animate([{opacity:1},{opacity:1,offset:.4},{opacity:0}],{duration:1800});
 toast(bill?'Obudziłeś się po szpitalu. Rachunek: $'+bill:'Obudziłeś się po szpitalu');
}

function weaponFov(){return armed()&&aiming?Math.PI/4.6:Math.PI/3.15}
function aimDirection(){let c=Math.cos(pitch);return [Math.sin(cameraYaw)*c,-Math.sin(pitch),Math.cos(cameraYaw)*c]}
function weaponCamera(dt){
 let d=aimDirection(),want=aiming?1.9:3.3,shoulder=.82,rx=Math.cos(cameraYaw),rz=-Math.sin(cameraYaw);
 if(blocked(player.x+rx*shoulder,player.z+rz*shoulder,.15))shoulder=.1;
 let pivot=[player.x+rx*shoulder,1.68,player.z+rz*shoulder];
 if(d[1]>0)want=Math.min(want,(pivot[1]-.35)/d[1]);
 for(let i=1;i<=10;i++){let q=want*i/10;if(blocked(pivot[0]-d[0]*q,pivot[2]-d[2]*q,.18)){want=Math.max(.3,q-want/10);break}}
 weaponDist=want<weaponDist?want:weaponDist+(want-weaponDist)*Math.min(1,dt*10);
 camEye=pivot.map((v,i)=>v-d[i]*weaponDist);
 return {eye:camEye,at:pivot.map((v,i)=>v+d[i]*10)};
}
function muzzle(){
 let d=aimDirection(),rx=Math.cos(cameraYaw),rz=-Math.sin(cameraYaw),base=firstPerson&&weaponCam?weaponCam.eye:[player.x,1.40,player.z];
 let side=firstPerson?.21:.27,ahead=firstPerson?.56:.52,down=firstPerson?-.24:0;
 return {p:[base[0]+rx*side+d[0]*ahead,base[1]+down+d[1]*ahead,base[2]+rz*side+d[2]*ahead],d};
}
function weaponTip(id){let g=muzzle(),l={pistol:.3,smg:.48,shotgun:.75,rifle:.78,rocket:.75}[id];return g.p.map((v,i)=>v+g.d[i]*l)}
function shoot(){
 let w=weaponById(weaponId),o=arsenal.owned[w.id];
 if(reloadLeft>0||fireCooldown>0||!weaponCam)return;
 if(!o.clip){triggerHeld=false;if(o.ammo)startReload();else{toast('Brak amunicji · dokup w zbrojowni');boom(.03,3000,.08)}return}
 o.clip--;fireCooldown=w.rate;recoil=1;boom(...w.sound);panic(32);for(const f of foes)f.alert=12;
 let eye=weaponCam.eye,dir=norm(sub(weaponCam.at,eye)),tip=weaponTip(w.id);
 let min=Math.max(0,(player.x-eye[0])*dir[0]+(1.4-eye[1])*dir[1]+(player.z-eye[2])*dir[2])+.3;
 if(w.id==='rocket'){
  let aim=rayHit(eye,dir,w.range,min).point;rockets.push({p:tip,d:norm(sub(aim,tip)),life:5});
 }else for(let i=0;i<(w.pellets||1);i++){
  let s=w.spread*(aiming?.45:1),d=norm(dir.map(v=>v+(Math.random()+Math.random()-1)*s)),hit=rayHit(eye,d,w.range,min);
  // A wall right in front of the gun stops the shot even if the camera sees past it.
  let path=sub(hit.point,tip),length=Math.hypot(...path),near=length>.2?rayWalls(tip,path.map(v=>v/length),length):length;
  if(near<length-.3)hit={type:'wall',point:tip.map((v,k)=>v+path[k]/length*near)};
  tracers.push({a:tip,b:hit.point,life:.06});
  if(hit.type==='person'){personSplash(hit.point);hurtPerson(hit.target,w.damage*(hit.y>1.52?2.5:1));hitMark(!!hit.target.dead)}
  else if(hit.type==='car'){spray(hit.point,'#ffd98a',4);hurtCar(hit.target,w.damage*.45);hitMark(false)}
  else if(hit.type)spray(hit.point,hit.type==='ground'?'#9a958c':'#d8cdbb',3);
 }
 pitch=clampLookPitch(pitch-(w.id==='shotgun'?.03:w.auto?.006:.014));
 if(!o.clip&&o.ammo)startReload();
}
function hitMark(kill){let c=weaponHud?.cross;if(!c)return;c.classList.toggle('kill',kill);c.classList.add('hit');clearTimeout(hitMark.timer);hitMark.timer=setTimeout(()=>c.classList.remove('hit','kill'),kill?260:110)}

function spawnFoes(){
 foes.length=0;
 for(let i=0;i<6;i++){let a=i*TAU/6,[x,z]=freeSpot(gangCenter[0]+Math.sin(a)*13,gangCenter[1]+Math.cos(a)*13,.5);foes.push({foe:true,x,z,yaw:a+Math.PI,hp:100,phase:0,color:['#3b3f4d','#5b3438','#39453b'][i%3],alert:0,cool:1+Math.random()*1.5,strafe:i%2?1:-1})}
}
function updateFoes(dt){
 if(arsenal.quest===4&&!foes.length&&Math.hypot(player.x-gangCenter[0],player.z-gangCenter[1])<110&&protectedFor<=0)spawnFoes();
 for(const f of foes){
  if(f.dead)continue;
  let dx=player.x-f.x,dz=player.z-f.z,d=Math.hypot(dx,dz)||1;if(d>70){f.phase=0;continue}
  let eye=[f.x,1.5,f.z],chest=[player.x,1.2,player.z],dir=norm(sub(chest,eye)),len=Math.hypot(...sub(chest,eye)),sees=d<42&&rayWalls(eye,dir,len)>=len-.01;
  f.alert=Math.max(0,f.alert-dt);if(sees&&d<26)f.alert=8;
  if(!f.alert){f.phase=0;continue}
  f.yaw+=angleDiff(f.yaw,Math.atan2(dx,dz))*Math.min(1,dt*7);
  let ux=dx/d,uz=dz/d,vx=0,vz=0;
  if(!sees||d>19){vx=ux;vz=uz}else if(d<7){vx=-ux;vz=-uz}else{vx=uz*f.strafe*.55;vz=-ux*f.strafe*.55;if(Math.random()<dt*.5)f.strafe*=-1}
  let nx=f.x+vx*2.6*dt,nz=f.z+vz*2.6*dt;if(footCarBlocked(nx,nz,.35)||move(f,nx-f.x,nz-f.z,.35))f.strafe*=-1;f.phase+=dt*8;
  f.cool-=dt;if(!sees||f.cool>0||d>36)continue;
  f.cool=.9+Math.random()*1.1;boom(.14,1700,.16);
  let chance=Math.max(.15,.72-d*.016)*(keys.shift||player.car?.6:1),a=[f.x+Math.sin(f.yaw)*.9,1.4,f.z+Math.cos(f.yaw)*.9];
  if(Math.random()<chance){tracers.push({a,b:chest,life:.07});hurtPlayer(6+Math.random()*5);if(!foes.length)return}
  else tracers.push({a,b:[chest[0]+(Math.random()-.5)*2+ux*4,1+Math.random()*1.4,chest[2]+(Math.random()-.5)*2+uz*4],life:.07});
 }
}
function respawnWalker(p){
 for(let i=0;i<30;i++){
  let x=p.horizontal?10+Math.random()*(W-20):Math.floor(Math.random()*NX)*SIZE+16,z=p.horizontal?Math.floor(Math.random()*NZ)*SIZE+16:10+Math.random()*(D-20);
  if(Math.hypot(x-player.x,z-player.z)<65||blocked(x,z,.3)||footCarBlocked(x,z,.3))continue;
  p.x=x;p.z=z;p.hp=100;p.flee=0;delete p.dead;return;
 }
 p.gone=2;
}
function updateWeapons(dt){
 fireCooldown=Math.max(0,fireCooldown-dt);recoil=Math.max(0,recoil-dt*9);hurtDelay=Math.max(0,hurtDelay-dt);runOverDelay=Math.max(0,runOverDelay-dt);protectedFor=Math.max(0,protectedFor-dt);
 if(!hurtDelay&&arsenal.hp<50)arsenal.hp=Math.min(50,arsenal.hp+dt*4);
 if(reloadLeft>0){
  if(!armed())reloadLeft=0;
  else if((reloadLeft-=dt)<=0){let w=weaponById(weaponId),o=arsenal.owned[w.id],n=Math.min(w.mag-o.clip,o.ammo);o.clip+=n;o.ammo-=n;reloadLeft=0;saveArsenal()}
 }
 if(armed()){if((triggerHeld&&weaponById(weaponId).auto)||triggerFresh)shoot()}else aiming=false;
 triggerFresh=false;
 for(let list of [tracers,sparks,blasts])for(let i=list.length-1;i>=0;i--)if((list[i].life-=dt)<=0)list.splice(i,1);
 for(const p of sparks){p.x+=p.vx*dt;p.y=Math.max(.06,p.y+p.vy*dt);p.z+=p.vz*dt;p.vy-=8*dt}
 for(let i=rockets.length-1;i>=0;i--){
  let r=rockets[i],step=48*dt,hit=rayHit(r.p,r.d,step);r.life-=dt;
  if(hit.type||r.life<=0){rockets.splice(i,1);explode(hit.point[0],Math.max(.1,hit.point[1]),hit.point[2])}
  else{r.p=hit.point;if(Math.random()<.8)spray(r.p,'#b9bcc0',1,.5)}
 }
 for(const c of cars){
  if(c.fuse!==undefined&&(c.fuse-=dt)<=0){delete c.fuse;c.wreck={color:c.color,parked:c.parked,left:25};c.color='#2c2b2b';c.parked=true;c.speed=0;explode(c.x,.5,c.z)}
  else if(c.wreck&&(c.wreck.left-=dt)<0&&distance(c,player)>70){c.color=c.wreck.color;c.parked=c.wreck.parked;c.hp=100;delete c.wreck}
 }
 // A moving car that reaches the player on foot hurts, with a short pause between hits.
 if(!player.car&&!runOverDelay)for(const c of cars)if(!c.parked&&c.speed>3&&distance(c,player)<3&&circleCarHit(player.x,player.z,.3,c)){runOverDelay=1.5;hurtPlayer(20);break}
 for(const p of walkers)if(p.dead&&(p.gone-=dt)<=0)respawnWalker(p);
 for(let i=foes.length-1;i>=0;i--)if(foes[i].dead&&(foes[i].gone-=dt)<=0&&aliveFoes().length)foes.splice(i,1);
 if(arsenal.quest!==4&&foes.length&&foes.every(f=>f.gone<=0))foes.length=0;
 updateFoes(dt);
 for(let i=pickups.length-1;i>=0;i--){let p=pickups[i];p.life-=dt;if(!player.car&&Math.hypot(p.x-player.x,p.z-player.z)<1.3){cash+=p.cash;saveStyle();toast('+$'+p.cash);p.life=0}if(p.life<=0)pickups.splice(i,1)}
 if(arsenal.quest===1&&!player.car)for(let i=0;i<3;i++)if(!arsenal.got.includes(i)&&Math.hypot(player.x-crateSpots[i][0],player.z-crateSpots[i][1])<2){
  arsenal.got.push(i);if(arsenal.got.length===3)arsenal.quest=2;saveArsenal();toast(arsenal.quest===2?'Masz wszystkie skrzynki! Wróć do Wiktora':'Skrzynka '+arsenal.got.length+' / 3');
 }
 updateWeaponHud();
}

const gunShapes={
 pistol:[[0,.02,.10,.045,.06,.24,'#30363c'],[0,-.08,.02,.04,.11,.06,'#4b3c33']],
 smg:[[0,.01,.14,.055,.085,.34,'#2d3338'],[0,-.09,.02,.04,.11,.06,'#23282c'],[0,-.15,.16,.035,.17,.05,'#3c4349'],[0,.03,.38,.025,.025,.16,'#202427']],
 shotgun:[[0,.02,.35,.045,.05,.78,'#33383c'],[0,-.02,.34,.055,.045,.28,'#8a5b3b'],[0,-.03,-.10,.05,.10,.28,'#8a5b3b']],
 rifle:[[0,.01,.18,.055,.09,.44,'#2f3a36'],[0,.03,.58,.025,.03,.40,'#22282a'],[0,-.13,.20,.04,.18,.07,'#242b2c'],[0,-.02,-.15,.045,.10,.24,'#2b3331'],[0,-.09,.03,.04,.10,.05,'#242b2c'],[0,.10,.14,.03,.04,.14,'#1d2224']],
 rocket:[[0,.10,.15,.14,.14,1.15,'#4f5b45'],[0,.09,.74,.18,.17,.12,'#3b4535'],[0,-.03,.05,.04,.14,.06,'#2b302a'],[0,.24,.15,.03,.08,.10,'#2b302a']]
};
function drawGun(m,id,p,d){
 let right=norm([d[2],0,-d[0]]),up=cross(d,right),local=new Mesh(),map=(v,o)=>o.map((n,k)=>n+right[k]*v[0]+up[k]*v[1]+d[k]*v[2]);
 for(const [x,y,z,w,h,l,col] of gunShapes[id])local.box(x,y-h/2,z,w,h,l,col);
 for(let i=0;i<local.data.length;i+=10)m.data.push(...map(local.data.slice(i,i+3),p),...map(local.data.slice(i+3,i+6),[0,0,0]),...local.data.slice(i+6,i+10));
}
function beam(m,a,b,r,col){let d=sub(b,a);if(Math.hypot(...d)>.05)limb(m,{x:0,z:0,yaw:0},a,b,r,r,col)}
function drawFallen(m,p){
 let body=new Mesh();human(body,0,0,0,0,0,'walker|'+p.color);
 let f=Math.min(1,(performance.now()-p.dead)/420),a=f*f*Math.PI/2,c=Math.cos(a),s=Math.sin(a),yaw=p.foe?p.yaw:walkerYaw(p);
 for(let i=60;i<body.data.length;i+=10){
  let b=body.data,q=rotate([b[i],b[i+1]*c+b[i+2]*s+.2*s,b[i+2]*c-b[i+1]*s],p.x,0,p.z,yaw),n=rotate([b[i+3],b[i+4]*c+b[i+5]*s,b[i+5]*c-b[i+4]*s],0,0,0,yaw);
  m.data.push(...q,...n,b[i+6],b[i+7],b[i+8],b[i+9]);
 }
}
function drawWeapons(m,t){
 for(const f of foes)if(distance(player,f)<70){
  if(f.dead){drawFallen(m,f);continue}
  foePose=true;human(m,f.x,f.z,f.yaw,f.phase,0,'walker|'+f.color);foePose=false;
  let d=[Math.sin(f.yaw),0,Math.cos(f.yaw)];drawGun(m,'smg',[f.x+d[2]*.27+d[0]*.52,1.40+(ultraOn?ultraFloor(f.x,f.z):0),f.z-d[0]*.27+d[2]*.52],d);
  if(f.hp<100){m.box(f.x,2.2,f.z,.8,.07,.03,'#3a2a2c',cameraYaw);m.box(f.x,2.2,f.z,.8*f.hp/100,.075,.05,'#e0574f',cameraYaw)}
 }
 if(armed()){
  let g=muzzle(),p=g.p.map((v,i)=>v-g.d[i]*recoil*.06);if(reloadLeft>0)p[1]-=.09;
  drawGun(m,weaponId,ultraOn&&!firstPerson?[p[0],p[1]+ultraFloor(player.x,player.z),p[2]]:p,g.d);
  if(firstPerson){let rx=Math.cos(cameraYaw),rz=-Math.sin(cameraYaw),o={x:0,z:0,yaw:0};for(let s of [1,-1]){let h=p.map((v,i)=>v+g.d[i]*(s>0?0:weaponId==='pistol'?.02:.24)-(i===1?.07:0)),e=[h[0]+rx*s*.13-g.d[0]*.30,h[1]-.20,h[2]+rz*s*.13-g.d[2]*.30];limb(m,o,e,h,.065,.045,['tee','hawaii'].includes(lookItem('top').style)?'#ba886c':lookItem('top').color);m.sphere(...h,.05,.05,.05,'#ba886c',9,6)}}
  if(recoil>.55&&weaponId!=='rocket'){let tip=weaponTip(weaponId);m.sphere(...tip,.07,.07,.07,'#ffe7a0',7,4)}
 }
 for(const r of tracers)beam(m,r.a,r.b,.012,'#ffe9a8');
 for(const r of rockets){beam(m,r.p,r.p.map((v,i)=>v-r.d[i]*.5),.07,'#59644c');m.sphere(...r.p.map((v,i)=>v-r.d[i]*.6),.12,.12,.12,'#ffbd59',7,4)}
 for(const p of sparks)m.box(p.x,p.y,p.z,p.size,p.size,p.size,p.col);
 for(const b of blasts){let f=1-b.life/.75,r=1+f*3.6;if(f<.55){m.sphere(b.x,b.y+.5+f,b.z,r,r*.8,r,'#f08a3c',12,7);m.sphere(b.x,b.y+1+f,b.z,r*.6,r*.95,r*.6,'#ffd873',10,6)}else for(let k=0;k<6;k++){let a=k*TAU/6,q=(1-f)*3.2;m.sphere(b.x+Math.cos(a)*r*.5,b.y+1.2+f*2.4+(k%3)*.5,b.z+Math.sin(a)*r*.5,q,q*.8,q,'#55524f',8,5)}}
 for(const c of cars)if(c.wreck&&distance(c,player)<60)for(let k=0;k<3;k++){let a=(t/900+k/3)%1;m.sphere(c.x+Math.sin(k*2+t/700)*.3,1+a*2.6,c.z+Math.cos(k*3)*.4,.18+a*.35,.18+a*.35,.18+a*.35,a<.25?'#ef8b3e':'#4d4a48',7,4)}
 for(const p of pickups)if(distance(p,player)<50)m.box(p.x,.35+Math.sin(t/300)*.08,p.z,.42,.10,.24,'#63b27a',t/700);
 if(arsenal.quest===1)for(let i=0;i<3;i++){let [x,z]=crateSpots[i];if(arsenal.got.includes(i)||Math.hypot(player.x-x,player.z-z)>90)continue;m.box(x,.26,z,1,.6,.7,'#6d7a4c');m.box(x,.5,z,1.04,.07,.74,'#3d452c');m.box(x,.86,z,.34,.05,.1,'#3d452c');marker(m,x,z,t/1000)}
 if(Math.hypot(player.x-armoryPoint[0],player.z-armoryPoint[1])<60){human(m,armoryPoint[0],armoryPoint[1]-4.4,0,0,0,'walker|#4b5a3f');ring(m,armoryPoint[0],armoryPoint[1],1.9,.28,'#e0574f')}
}
function buildArmory(){
 let m=new Mesh(),[x,z]=armoryPoint;z-=4;
 m.plane(x,.25,z,7.4,6,'#59615d');m.box(x,.25,z-2.4,7,3.2,.2,'#3f4a45');
 for(let s of [-1,1]){m.box(x+s*3.4,.25,z-.9,.2,3.2,3.2,'#46524c');obstacles.push({x:x+s*3.4-.1,z:z-2.5,w:.2,d:3.2,h:3.2})}
 m.box(x,3.4,z-.7,7.4,.18,4,'#2e3733');m.box(x,.25,z+.9,6.6,.95,.7,'#6a5646');m.box(x,1.2,z+.9,6.8,.08,.85,'#8a6f57');
 m.box(x,3.55,z+1.15,4.6,1.15,.14,'#232b29');sign(m,'GUN',x,3.72,z+1.25,.115,'#e0574f');
 obstacles.push({x:x-3.5,z:z-2.5,w:7,d:.2,h:3.2},{x:x-3.3,z:z+.5,w:6.6,d:.8,h:1});
 for(let i=0;i<weapons.length;i++){let id=weapons[i].id;drawGun(m,id,[x-2.9+i*1.3,1.75+(i%2)*.55,z-2.22],[1,0,0])}
 drawGun(m,'rifle',[x-2.2,1.3,z+.9],[1,0,0]);drawGun(m,'pistol',[x+1.6,1.31,z+.9],[1,0,0]);
 armoryGPU=upload(m);
}
buildArmory();

function showArmory(){
 show('armory');const body=$('#dialogBody');
 const draw=()=>{
  const q=arsenal.quest;
  const talk=['„Nowy? Broni nie daję byle komu. Ktoś zgubił trzy moje skrzynki. Przywieź je, a dostaniesz pistolet.”','„Skrzynki dalej leżą na mieście. Masz '+arsenal.got.length+' z 3.”','„Są wszystkie! Umowa to umowa.”','„Jest grubsza sprawa. Sześciu typów z gangu siedzi w parku. Rozbij ich, a dam Ci coś naprawdę dużego.”','„Gang dalej siedzi w parku. Weź kamizelkę.”','„Słyszałem wybuchy radości. Należy Ci się.”','„Najlepszy klient w mieście. Co podać?”'][q];
  body.innerHTML='<h1>Zbrojownia Wiktora</h1><p>'+talk+'</p><div class="menu-actions" id="armoryQuest"></div><p>Saldo $'+cash.toLocaleString('pl-PL')+' · HP '+Math.ceil(arsenal.hp)+' · pancerz '+Math.ceil(arsenal.armor)+'</p><div class="armory-list" id="armoryList"></div>';
  const add=(root,label,fn,off=false)=>{let b=document.createElement('button');b.textContent=label;b.disabled=off;b.onclick=fn;root.appendChild(b);return b};
  const quest=$('#armoryQuest'),list=$('#armoryList');
  const start=(n,text)=>()=>{arsenal.quest=n;arsenal.got=[];foes.length=0;waypoint=null;saveArsenal();close();toast(text)};
  if(q===0)add(quest,'Przyjmij: Zgubione skrzynki',start(1,'Znajdź trzy skrzynki. Prowadzi do nich złoty znacznik.'));
  if(q===1)add(quest,'Porzuć zadanie',start(0,'Zadanie porzucone'));
  if(q===2)add(quest,'Odbierz pistolet',()=>{give('pistol',48);arsenal.quest=3;saveArsenal();draw();toast('Pistolet jest Twój! Wyjmij go klawiszem 1')});
  if(q===3)add(quest,'Przyjmij: Gang w parku',start(4,'Jedź do parku i rozbij gang'));
  if(q===4)add(quest,'Porzuć zadanie',start(3,'Zadanie porzucone'));
  if(q===5)add(quest,'Odbierz wyrzutnię i $1500',()=>{give('rocket',5);cash+=1500;arsenal.quest=6;pay();draw();toast('Wyrzutnia rakiet jest Twoja!')});
  const row=(name,info,...buttons)=>{let r=document.createElement('div');r.className='armory-row';r.innerHTML='<div><b>'+name+'</b><small>'+info+'</small></div>';for(let a of buttons)add(r,...a);list.appendChild(r)};
  const buy=(cost,fn)=>()=>{if(cash<cost)return;cash-=cost;fn();pay();draw()};
  for(const w of weapons){
   let o=arsenal.owned[w.id],locked=!o&&q<3&&w.id!=='pistol';
   if(o)row(w.name,'Magazynek '+o.clip+' / '+w.mag+' · zapas '+o.ammo,['Amunicja +'+w.pack+' · $'+w.packCost,buy(w.packCost,()=>o.ammo+=w.pack),cash<w.packCost]);
   else if(!w.price)row(w.name,'Nagroda za rozbicie gangu');
   else if(locked)row(w.name,'Dostępne po zadaniu ze skrzynkami');
   else row(w.name,'Obrażenia '+w.damage+(w.pellets?' × '+w.pellets:'')+' · magazynek '+w.mag,['Kup · $'+w.price,buy(w.price,()=>give(w.id,w.pack)),cash<w.price]);
  }
  row('Apteczka','Przywraca pełne zdrowie',['Kup · $80',buy(80,()=>arsenal.hp=100),cash<80||arsenal.hp>=100]);
  row('Kamizelka','Pochłania większość obrażeń',['Kup · $250',buy(250,()=>arsenal.armor=100),cash<250||arsenal.armor>=100]);
 };
 const give=(id,ammo)=>{let w=weaponById(id),o=arsenal.owned[id];if(o)o.ammo+=ammo;else arsenal.owned[id]={clip:Math.min(w.mag,ammo),ammo:Math.max(0,ammo-w.mag)}};
 const pay=()=>{saveArsenal();saveStyle();saveProgress()};
 draw();
}

(()=>{
 let vitals=document.createElement('div');vitals.className='vitals';vitals.innerHTML='<div class="vital hp"><i></i><b></b></div><div class="vital armor"><i></i><b></b></div>';$('.minimap').appendChild(vitals);
 let box=document.createElement('div');box.className='weapon-box';box.innerHTML='<small></small><b></b><span></span>';$('.hud').appendChild(box);
 let cross=document.createElement('div');cross.className='crosshair';cross.innerHTML='<i></i><i></i><i></i><i></i>';$('.hud').appendChild(cross);
 let hurt=document.createElement('div');hurt.className='hurt-flash';$('.hud').appendChild(hurt);
 weaponHud={hp:vitals.children[0],armor:vitals.children[1],box,cross,hurt,last:''};
 let fire=document.createElement('button');fire.className='touch-action touch-fire';fire.textContent='●';fire.setAttribute('aria-label','Strzał');
 let swap=document.createElement('button');swap.className='touch-action touch-swap';swap.textContent='Broń';
 fire.onpointerdown=e=>{e.preventDefault();fire.setPointerCapture(e.pointerId);triggerHeld=triggerFresh=true};fire.onpointerup=fire.onpointercancel=fire.onlostpointercapture=()=>triggerHeld=false;
 swap.onclick=()=>{if(!paused)cycleWeapon(1)};touch.append(fire,swap);
})();
function updateWeaponHud(){
 let w=armed()&&weaponById(weaponId),o=w&&arsenal.owned[w.id],hp=Math.ceil(arsenal.hp),armor=Math.ceil(arsenal.armor);
 let state=[hp,armor,w?w.id:'',o?o.clip+'/'+o.ammo:'',reloadLeft>0,aiming].join('|');if(state===weaponHud.last)return;weaponHud.last=state;
 for(let [el,v,name] of [[weaponHud.hp,hp,'HP'],[weaponHud.armor,armor,'PANCERZ']]){el.children[0].style.width=v+'%';el.children[1].textContent=name+' '+v}
 weaponHud.hp.classList.toggle('low',hp<30);weaponHud.box.classList.toggle('show',!!w);weaponHud.cross.classList.toggle('show',!!w);weaponHud.cross.classList.toggle('aim',aiming);
 if(w){let [a,b,c]=weaponHud.box.children;a.textContent=w.name.toUpperCase();b.textContent=reloadLeft>0?'…':o.clip;c.textContent=reloadLeft>0?'Przeładowanie':'/ '+o.ammo}
}
document.addEventListener('keydown',e=>{
 if(paused||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 let digit=/^Digit([1-6])$/.exec(e.code)?.[1],k=e.key.toLowerCase();
 if(digit){let w=weapons[digit-1];equipWeapon(!w||w.id===weaponId?null:w.id)}
 else if(k==='q')cycleWeapon(1);
 else if(k==='r')startReload();
 else return;
 e.preventDefault();e.stopImmediatePropagation();
},true);
document.addEventListener('pointerlockerror',()=>lockFailed=true);
canvas.addEventListener('mousedown',e=>{
 if(paused||!armed()||(document.pointerLockElement!==canvas&&!lockFailed))return;
 if(e.button===0)triggerHeld=triggerFresh=true;else if(e.button===2)aiming=true;
});
addEventListener('mouseup',e=>{if(e.button===0)triggerHeld=false;else if(e.button===2)aiming=false});
addEventListener('blur',()=>{triggerHeld=aiming=false});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{if(!paused&&document.pointerLockElement===canvas&&weaponId&&Math.abs(e.deltaY)>3)cycleWeapon(e.deltaY>0?1:-1)},{passive:true});

const baseWeaponShow=show;
show=function(name){
 triggerHeld=triggerFresh=aiming=false;baseWeaponShow(name);
 if(name!=='map')return;
 let b=document.createElement('button');b.textContent='Zbrojownia';b.onclick=()=>{waypoint=armoryPoint;close();toast('Trasa do zbrojowni')};$('#dialogBody .menu-actions').prepend(b);
 for(let type in storeTypes){let c=document.createElement('button');c.textContent=storeTypes[type].name;c.onclick=()=>routeStore(type);b.after(c)}
};
const baseWeaponUI=updateUI;
updateUI=function(){
 baseWeaponUI();let here=nearStore();if(armoryNear())$('#prompt').textContent='E · Zbrojownia Wiktora';else if(here)$('#prompt').textContent='E · '+storeTypes[here.type].name;
 if(bedroomTrip||districtGoal()||rpGoal())return;
 let shop=stores.find(s=>s.point===waypoint);if(shop&&!extraJob&&!plumbActive()){$('#missionTitle').textContent=storeTypes[shop.type].name;$('#missionText').textContent='Podejdź do lady i naciśnij E.';return}
 if(waypoint===armoryPoint){$('#missionTitle').textContent='Zbrojownia';$('#missionText').textContent='Podejdź do lady i naciśnij E.';return}
 if(!weaponGoal())return;
 let q=arsenal.quest;
 $('#missionTitle').textContent=q<3?'Zgubione skrzynki':'Gang w parku';
 $('#missionStep').textContent=q===1?arsenal.got.length+' / 3':q===4?(foes.length?6-aliveFoes().length:0)+' / 6':'NAGRODA';
 $('#missionText').textContent=q===1?'Podejdź pieszo do skrzynek Wiktora.':q===4?'Rozbij gang w parku. Oni też strzelają.':'Wróć do zbrojowni po nagrodę.';
};
const baseWeaponMap=drawMap;
drawMap=function(c,w,h,large=false){
 baseWeaponMap(c,w,h,large);c.save();c.textAlign='center';c.textBaseline='middle';
 const pin=(x,z,label,col)=>{let r=large?10:6;c.fillStyle=col;c.beginPath();c.arc(x/W*w,z/D*h,r,0,TAU);c.fill();c.fillStyle='#fff';c.font='bold '+(large?12:8)+'px system-ui';c.fillText(label,x/W*w,z/D*h)};
 for(const s of stores){let t=storeTypes[s.type];if(large)pin(s.x,s.z,t.pin,t.color);else{c.fillStyle=t.color;c.fillRect(s.x/W*w-2.5,s.z/D*h-2.5,5,5)}}
 pin(...armoryPoint,'Z','#c8443d');if(arsenal.quest===1)crateSpots.forEach((p,i)=>{if(!arsenal.got.includes(i))pin(...p,'S','#6d7a4c')});if(arsenal.quest===4)pin(...gangCenter,'!','#8f2f3a');
 c.restore();
};
addEventListener('pagehide',saveArsenal);setInterval(saveArsenal,5000);
// ---------------------------------------------------------------------------
// Ultra (eksperymentalne): gęstsze modele rysowane z pamięci karty graficznej,
// dokładniejsze cienie i obróbka obrazu. Pozostałe tryby używają starych modeli.
let ultraOn=false,frameMesh=null,classicHuman=false,ultraSeed=0,ultraBuilds=0;
const ultraQueue=[],ultraPeople=new Map(),ultraCars=new Map();
for(const c of ['#3f7a4f','#4c8a58','#5b9a5e','#6aa866','#7cb36b'])materialIds.set(c,3);
for(const c of ['#fff4d6','#ff4a3a','#ffb347'])materialIds.set(c,4);
for(const c of ['#1d2b34','#22343e'])materialIds.set(c,2);
for(const c of ['#e6bd9f','#c98f6e','#8f5d43','#d9a684','#f0cdb2'])materialIds.set(c,8);
const origin={x:0,z:0,yaw:0},lerp=(a,b,t)=>a+(b-a)*t;
// Smooth value from a table of [key, a, b, ...] rows.
function profile(rows,k){
 let i=0;while(i<rows.length-2&&k>rows[i+1][0])i++;
 let a=rows[i],b=rows[i+1],t=Math.max(0,Math.min(1,(k-a[0])/(b[0]-a[0]||1)));t=t*t*(3-2*t);return a.map((v,j)=>lerp(v,b[j],t));
}
// Parametric surface with normals computed from the surface itself.
function surface(m,f,nu,nv,col,flip=1){
 let P=[],N=[],e=.002;
 for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
  let u=i/nu,v=j/nv,p=f(u,v),du=sub(f(Math.min(1,u+e),v),f(Math.max(0,u-e),v)),dv=sub(f(u,Math.min(1,v+e)),f(u,Math.max(0,v-e))),n=cross(du,dv);
  let l=Math.hypot(...n);P.push(p);N.push(l>1e-12?n.map(q=>q/l*flip):[0,flip>0?1:-1,0]);
 }
 for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
  let a=i*(nv+1)+j,ids=[a,a+1,a+nv+2,a+nv+1];
  m.smooth(ids.map(k=>P[k]),ids.map(k=>N[k]),typeof col==='function'?col((i+.5)/nu,(j+.5)/nv,P[a]):col);
 }
}
// Tube through smoothly joined points; radius may be a function of position.
function tube(m,pts,radius,col,rings=12,segments=12,wrinkle=0){
 let at=t=>{let k=t*(pts.length-1),i=Math.min(pts.length-2,Math.floor(k)),f=k-i,g=q=>pts[Math.max(0,Math.min(pts.length-1,q))];
  return [0,1,2].map(j=>{let a=g(i-1)[j],b=g(i)[j],c=g(i+1)[j],d=g(i+2)[j];return .5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f*f+(3*b-a-3*c+d)*f*f*f)})};
 surface(m,(u,v)=>{
  let p=at(u),d=norm(sub(at(Math.min(1,u+.02)),at(Math.max(0,u-.02)))),s=norm(cross(d,Math.abs(d[2])>.9?[1,0,0]:[0,0,1])),q=cross(d,s),a=v*TAU;
  let r=radius(u)+wrinkle*(Math.sin(u*41+Math.sin(a*2)*1.6)+Math.sin(u*23+a*3))*.5;
  return p.map((k,i)=>k+(s[i]*Math.cos(a)+q[i]*Math.sin(a))*r);
 },rings,segments,col,-1);
}
function oval(m,x,y,z,rx,ry,rz,col,a=14,b=9){m.sphere(x,y,z,rx,ry,rz,col,a,b)}

// --- Postacie ---------------------------------------------------------------
const ultraSkins=['#e6bd9f','#c98f6e','#8f5d43'],ultraHair=['#2c2523','#6b452f','#c9a25e'],ultraPants=['#33445c','#2b2d33','#6f6650'];
function ultraAllowed(variant){return variant==='hero'||variant==='nigola'||variant.startsWith('walker|')||(variant==='tenant'&&plumb!==2&&plumb!==3)}
// Ubrane odpowiedniki dla trybu Ultra: kąpielówki, strój sportowy, sukienka.
function ultraVariant(variant){
 if(variant==='heroBare')return 'heroBeach';
 if(variant.startsWith('hostess'))return 'dress|'+['#8e2f4d','#2f4a7a','#2f6b58'][+variant.slice(7)%3]+'|'+variant.slice(7);
 if(variant.startsWith('underwear|')){let v=variant.slice(10);return 'sport|'+(v.startsWith('walker|')?v:v.startsWith('hostess')?'walker|'+['#8e2f4d','#2e4a7a','#2e6b58'][+v.slice(7)%3]:'walker|#9e526c')}
 return ultraAllowed(variant)?variant:null;
}
function buildUltraHuman(m,variant,phase,softness,seed){
 const beach=variant==='heroBeach',sport=variant.startsWith('sport|'),dress=variant.startsWith('dress|')?variant.split('|'):null;
 if(beach)variant='hero';if(sport)variant=variant.slice(6);if(dress){variant='dress';seed=+dress[2]||0}
 const hero=variant==='hero',walker=variant.startsWith('walker|'),female=!hero&&(!walker||parseInt(variant.slice(8,10),16)%2===0);
 const skin=hero?'#c98f6e':variant==='nigola'?'#d9a684':variant==='tenant'?'#e6bd9f':ultraSkins[seed%3],hairCol=hero?lookItem('hairColor').color:variant==='nigola'?'#3a2826':variant==='tenant'?'#6b452f':ultraHair[(seed+(female?1:0))%3];
 let top=beach?skin:dress?dress[1]:hero?lookItem('top').color:walker?variant.slice(7):variant==='tenant'?'#d09a69':'#9e526c',style=beach||dress?'plain':sport?'tee':hero?lookItem('top').style||'plain':walker?['tee','jacket','hoodie'][seed%3]:variant==='tenant'?'plain':'jacket';
 const pants=beach?'#2c6f93':dress?top:sport?'#2b2d33':hero?lookItem('bottom').color:walker?ultraPants[seed%3]:'#33445c',shorts=beach||sport||!!dress||(hero&&lookItem('bottom').style==='shorts'),shoeCol=hero?shoeColor():female?'#d8d1c8':['#30343a','#d8d1c8','#7a5138'][seed%3];
 const stride=Math.sin(phase)*.26,bob=phase?Math.abs(Math.cos(phase))*.03:0,shortSleeve=style==='tee'||style==='hawaii'||!!dress,armedPose=foePose||(hero&&heroArmed());
 for(let i=0;i<60;i++)m.data.push(0);
 // Nogi, buty.
 for(let side of [-1,1]){
  let step=stride*side,lift=Math.max(0,-step)*.35,hip=[side*.088,.95+bob,0],knee=[side*.108,.53+lift*.4,step*.55+.035],ankle=[side*.115,.13+lift,step],cloth=shorts?0:.006;
  tube(m,[hip,[lerp(hip[0],knee[0],.5),lerp(hip[1],knee[1],.5),lerp(hip[2],knee[2],.5)+.012],knee,[lerp(knee[0],ankle[0],.45),lerp(knee[1],ankle[1],.45),lerp(knee[2],ankle[2],.45)-.018],ankle],u=>shorts?(u<.42?.100+u*.02:u<.44?.1:lerp(.072,.046,(u-.44)/.56)+Math.exp(-((u-.68)**2)/.01)*.016):lerp(.098,female?.064:.074,Math.pow(u,.8)),shorts?(u=>u<.43?pants:skin):pants,20,14,cloth);
  if(hero&&!beach&&lookItem('bottom').style==='track')tube(m,[[hip[0]+side*.112,hip[1],hip[2]],[knee[0]+side*.095,knee[1],knee[2]],[ankle[0]+side*.078,ankle[1],ankle[2]]],()=>.012,'#e9e6df',8,6);
  let y=lift,z=step,x=side*.115,high=hero&&['ocean','gold','boot'].includes(shoe);
  surface(m,(u,v)=>{let a=u*TAU,c=Math.cos(a),s=Math.sin(a),w=.052+.008*Math.max(0,s);return [x+c*w,y+.03*v,z+.055+s*.145]},20,2,'#ece7de');
  surface(m,(u,v)=>{let a=u*TAU,c=Math.cos(a),s=Math.sin(a),h=Math.sin(v*Math.PI/2),front=Math.max(0,s),r=Math.cos(v*Math.PI/2);return [x+c*(.05*r+.012*(1-v)),y+.03+h*(.095-front*.045),z+.055+s*.14*Math.pow(r,.8)-(1-r)*.045]},20,8,shoeCol);
  if(high)tube(m,[[x,y+.08,z-.01],[x,y+.22,z-.015]],u=>.062+u*.004,shoeCol,4,12);
  for(let k=0;k<4;k++)m.box(x,y+.098-k*.008,z+.075+k*.02,.055,.006,.008,'#f4f1ea');
 }
 // Tułów z miękkim przejściem ramion.
 const body=female?[[.90,.158,.112,0],[.98,.168,.116,0],[1.10,.142,.10,0],[1.22,.156,.118,.008],[1.32,.172,.125,.012],[1.42,.178,.105,0],[1.48,.125,.085,-.006],[1.525,.062,.062,-.006]]:[[.90,.16,.112,0],[.98,.168,.118,0],[1.10,.166,.114,0],[1.24,.19,.124,0],[1.36,.208,.13,0],[1.43,.20,.112,-.004],[1.49,.135,.088,-.006],[1.53,.07,.068,-.006]];
 const loose=style==='hoodie'?.016:style==='jacket'||style==='suit'?.012:.004,ring=(y,a,off=0)=>{let [,rx,rz,dz]=profile(body,y),c=Math.cos(a),s=Math.sin(a),f=Math.sin(y*46+a*2)*.0025+Math.sin(y*19-a*3)*.003;return [Math.sign(c)*Math.pow(Math.abs(c),.86)*(rx+loose+f+off+.020*Math.max(0,Math.min(1,(1.06-y)/.14))),y+bob,Math.sign(s)*Math.pow(Math.abs(s),.92)*(rz+loose+f+off+.020*Math.max(0,Math.min(1,(1.06-y)/.14)))+dz]};
 const hem=beach?.985:style==='jacket'||style==='suit'?.87:.915,mid=(a,b,c,d,off,col,nu=10,nv=8)=>surface(m,(u,v)=>ring(lerp(a,b,u),lerp(c,d,v),off),nu,nv,col);
 surface(m,(u,v)=>ring(lerp(.84,1.0,u),v*TAU,beach?.006:-loose-.020),4,20,pants);
 if(dress)surface(m,(u,v)=>{let a=v*TAU,k=1-u,w=Math.sin(a*9)*.010*k;return [Math.cos(a)*(lerp(.172,.235,k)+w),lerp(.52,1.04,u)+bob,Math.sin(a)*(lerp(.125,.235,k)+w)]},12,54,top);
 surface(m,(u,v)=>ring(lerp(hem,1.53,u),v*TAU),26,28,top);
 const half=Math.PI/2;
 if(style==='jacket'||style==='suit'){
  mid(.99,1.50,half-.24,half+.24,.003,style==='suit'?'#eeebe4':walker?'#d9d5cb':'#e2d9cf',16,6);
  for(let s of [-1,1]){surface(m,(u,v)=>ring(lerp(1.14,1.50,u),half+s*lerp(.22,.22+.34*Math.sin(Math.min(1,u*1.15)*Math.PI*.55),v),.009),12,4,style==='suit'?'#1f2431':top);mid(hem,1.14,half+s*.235,half+s*.25,.008,style==='suit'?'#1f2431':'#aeb5b8',8,1)}
  if(style==='suit'){surface(m,(u,v)=>ring(lerp(1.08,1.475,u),half+lerp(-1,1,v)*lerp(.10,.045,u),.010),10,3,'#a83f45');for(let k=0;k<2;k++)oval(m,.035,1.04+k*.07+bob,profile(body,1.04)[2]+.026,.009,.009,.006,'#11131a',8,5)}
 }else if(style==='hoodie'){
  tube(m,[[-.10,1.47+bob,.055],[-.135,1.49+bob,-.05],[0,1.45+bob,-.15],[.135,1.49+bob,-.05],[.10,1.47+bob,.055]],u=>.030+Math.sin(u*Math.PI)*.028,top,18,10);
  mid(1.0,1.14,half-.55,half+.55,.010,top,6,10);mid(1.138,1.146,half-.48,half+.48,.013,'#1c1e22',1,10);mid(.895,.935,0,TAU,.006,'#1f2228',2,24);
  for(let s of [-1,1])tube(m,[[s*.035,1.46+bob,.105],[s*.042,1.38+bob,.145],[s*.045,1.28+bob,.152]],()=>.005,'#ece7de',8,6);
 }else if(style==='hawaii'){for(let k=0;k<46;k++){let y=.95+(k*.137%.5),p=ring(y,k*2.4,.003);oval(m,...p,.03,.026,.014,['#f2b84b','#e8657f','#f3eee2'][k%3],8,5)}}
 else if(style==='tee'&&seed%3!==1)mid(1.24,1.34,half-.30,half+.30,.005,hero?'#c8484e':'#e2d9cf',4,6);
 tube(m,[[0,1.49+bob,-.006],[0,1.60+bob,.006]],u=>lerp(female?.052:.066,female?.047:.058,u),skin,5,14);
 if(style!=='hoodie'&&!beach)surface(m,(u,v)=>{let a=u*TAU,b=v*TAU,r=(female?.062:.072)+Math.cos(b)*.010;return [Math.cos(a)*r,1.512+bob+Math.sin(b)*.011+Math.cos(a)*Math.cos(a)*.008,Math.sin(a)*r-.006]},22,7,style==='suit'?'#eeebe4':top);
 // Ręce.
 for(let side of [-1,1]){
  let sh=[side*(female?.175:.205),1.425+bob,-.004],el=[side*(female?.235:.275),1.17+bob,-stride*side*.45-.02],wr=[side*(female?.225:.262),.93+bob,-stride*side*.95+.05];
  if(armedPose){el=side>0?[.335,1.21,.17]:[-.21,1.19,.27];wr=side>0?[.27,1.40,.46]:[.16,1.38,.64]}
  if(hero&&danceMode&&inClub()){el=[side*.40,1.50+side*Math.sin(phase)*.16,0];wr=[side*.36,1.76+side*Math.sin(phase)*.18,.08]}
  let thick=female?.056:.068,cut=shortSleeve?.40:.93,inner=[side*(female?.125:.145),1.43+bob,-.004];
  tube(m,[inner,sh,el,wr],u=>{let w=(u-.18)/.82;return w<0?thick+.004:w<cut?lerp(thick,shortSleeve?thick*.98:thick*.72,w/cut)+(w>cut-.06?.004:0):lerp(thick*.68,.034,(w-cut)/(1-cut||1))},u=>(u-.18)/.82<cut?top:skin,24,14,.004);
  modelHand(m,origin,wr,side,skin);
 }
 // Głowa budowana w układzie fryzur, potem zmniejszana do proporcji ciała.
 let h=new Mesh(),bell=(x,y,cx,cy,sx,sy)=>Math.exp(-((x-cx)**2)/(sx*sx)-((y-cy)**2)/(sy*sy));
 surface(h,(u,v)=>{
  let a=v*TAU,b=(u-.5)*Math.PI,cb=Math.cos(b),sb=Math.sin(b),low=Math.max(0,-sb),x=Math.cos(a)*cb*.178,y=1.735+sb*.255,z=Math.sin(a)*cb*.205;
  x*=1-low*low*(female?.42:.30);if(z>0)z+=low*.035;else z*=1-low*.28;
  if(Math.sin(a)>0){z+=.052*bell(x,y,0,1.685,.026,.032)+.024*bell(x,y,0,1.735,.018,.05)+.010*bell(x,y,0,1.60,.06,.03)+.012*bell(x,y,0,1.525,.05,.03)+(female?.004:.012)*bell(Math.abs(x),y,.07,1.808,.06,.018);z-=.020*bell(Math.abs(x),y,.075,1.765,.034,.024);z+=.010*bell(Math.abs(x),y,.105,1.68,.045,.04)}
  return [x,y,z];
 },30,36,skin);
 for(let s of [-1,1]){
  surface(h,(u,v)=>{let a=u*TAU,r=.9-.55*v;return [s*(.172+.022*Math.sin(v*Math.PI)),1.715+Math.sin(a)*.060*r+Math.cos(a)*.01,-.012+Math.cos(a)*.036*r]},14,5,skin,s);
  oval(h,s*.074,1.762,.158,.036,.025,.024,'#f2eee6',14,9);oval(h,s*.074,1.762,.174,.0165,.0175,.0105,['#4f6b52','#5a4030','#3f6485'][seed%3],12,7);oval(h,s*.074,1.762,.1815,.0075,.008,.005,'#0e0d0d',8,5);oval(h,s*.070,1.769,.1855,.0028,.0028,.002,'#ffffff',6,4);
  surface(h,(u,v)=>{let a=lerp(-1,1,u),t=lerp(.15,1.25,v);return [s*.074+a*.041,1.762+Math.sin(t)*.028*(1-a*a*.55),.158+Math.cos(t)*.029*(1-a*a*.45)]},8,4,skin);
  tube(h,[[s*.036,1.762,.180],[s*.074,1.785,.187],[s*.112,1.766,.168]],u=>female?.0045:.0028,'#241b1a',8,6);
  tube(h,[[s*.030,1.805,.196],[s*.072,1.822,.190],[s*.118,1.806,.158]],u=>(female?.006:.0095)*(1-u*.5),hairCol,8,6);
 }
 let lip=female?'#b4555c':'#a8695c';
 tube(h,[[-.050,1.606,.172],[-.016,1.616,.198],[0,1.612,.200],[.016,1.616,.198],[.050,1.606,.172]],u=>.0035+Math.sin(u*Math.PI)*.0065,lip,12,7);tube(h,[[-.046,1.604,.172],[0,1.597,.197],[.046,1.604,.172]],u=>.003+Math.sin(u*Math.PI)*.009,lip,10,7);
 for(let s of [-1,1])oval(h,s*.017,1.667,.226,.008,.005,.007,'#6d3f33',7,4);
 if(hero)drawHair(h,origin,0,hairCol);
 else{
  let long=female?['long','bun','bob'][variant==='nigola'?0:seed%3]:null,line=female?.10:.16;
  // Czupryna z wyraźnymi pasmami i linią włosów nad czołem.
  surface(h,(u,v)=>{
   let a=v*TAU,front=Math.max(0,Math.sin(a)),down=lerp(female?-.25:-.32,line+.30,Math.pow(front,.45)),b=lerp(down,Math.PI/2,u),cb=Math.cos(b),sb=Math.sin(b),strand=Math.sin(a*26+u*5)*.0045*cb+Math.sin(a*11-u*7)*.004*cb,k=1.05+(female?.03:.02)*Math.sin(Math.min(1,u*1.6)*Math.PI/2);
   return [Math.cos(a)*cb*(.180*k+strand),1.740+sb*(.258*k+strand)+(female?0:.012*front*u),Math.sin(a)*cb*(.208*k+strand)-.006];
  },14,64,hairCol);
  if(!female)for(let k=0;k<13;k++){let x=(k-6)*.024;tube(h,[[x*.9,1.985-Math.abs(x)*.25,.02],[x,1.985-Math.abs(x)*.35,.12],[x*1.05+.012,1.925-Math.abs(x)*.3,.19]],u=>.021*(1-u*.72),hairCol,6,6)}
  if(long==='long'||long==='bob')for(let k=0;k<17;k++){let a=Math.PI+(k/16)*Math.PI,x=Math.cos(a)*.188,z=Math.sin(a)*.20-.01,end=long==='bob'?1.53:1.36-Math.sin(a)*-.10,sway=softness*.05;tube(h,[[x*.96,1.86,z*.9],[x*1.04,1.70,z*1.06],[x*1.02+sway*.5,lerp(1.70,end,.55),z*1.08-.012],[x*(long==='bob'?.86:.92)+sway,end,z*(long==='bob'?.94:1.10)]],u=>.034*(1-Math.pow(u,4)*.72),hairCol,10,7)}
  if(long==='bun'){oval(h,0,1.90,-.235,.088,.084,.078,hairCol,16,10);tube(h,[[-.07,1.88,-.19],[0,1.93,-.20],[.07,1.88,-.19]],()=>.012,'#c79765',8,6)}
 }
 const scale=.735,base=1.705+bob;
 for(let i=0;i<h.data.length;i+=10){let d=h.data;m.data.push(d[i]*scale,(d[i+1]-1.735)*scale+base,d[i+2]*scale+.012,d[i+3],d[i+4],d[i+5],d[i+6],d[i+7],d[i+8],d[i+9])}
}
// Wysokość podłoża: chodnik, trawnik albo podłoga Domu Nocy.
function ultraFloor(x,z){
 if(x>520&&x<560&&z>282&&z<320)return .235;
 let d=Math.max(Math.abs(((x%SIZE)+SIZE)%SIZE-60),Math.abs(((z%SIZE)+SIZE)%SIZE-60));
 return d<46?.195:0;
}
function ultraHuman(m,x,z,yaw,phase,softness,variant){
 let seed=variant.includes('walker|')?ultraSeed%3:0,frame=phase?Math.floor(((phase%TAU)+TAU)%TAU/TAU*12)+1:0,sw=variant==='nigola'?Math.max(-1,Math.min(1,Math.round(softness*2))):0;
 let pose=foePose||(variant==='hero'&&heroArmed())?1:variant==='hero'&&danceMode&&inClub()?2:0,key=[variant,seed,frame,sw,pose,variant.startsWith('hero')?lookKey()+shoe:''].join(':'),entry=ultraPeople.get(key);
 if(!entry){
  if(++ultraBuilds>2&&!variant.startsWith('hero'))return false;
  let mesh=new Mesh();buildUltraHuman(mesh,variant,frame?(frame-.5)*TAU/12:0,sw/2,seed);entry={mesh,gpu:upload(mesh)};
  if(ultraPeople.size>=260){let [old,e]=ultraPeople.entries().next().value;gl.deleteBuffer(e.gpu.buf);ultraPeople.delete(old)}
  // Only the player's mesh is ever reshaped on the processor after this point.
  if(!variant.startsWith('hero'))entry.mesh=null;ultraPeople.set(key,entry);
 }else{ultraPeople.delete(key);ultraPeople.set(key,entry)}
 if(m===frameMesh){ultraQueue.push({g:entry.gpu,x,z,yaw,lift:ultraFloor(x,z)});return true}
 if(!entry.mesh)return false;
 let c=Math.cos(yaw),s=Math.sin(yaw),d=entry.mesh.data;
 for(let i=0;i<d.length;i+=10)m.data.push(x+d[i]*c+d[i+2]*s,d[i+1],z-d[i]*s+d[i+2]*c,d[i+3]*c+d[i+5]*s,d[i+4],-d[i+3]*s+d[i+5]*c,d[i+6],d[i+7],d[i+8],d[i+9]);
 return true;
}
const baseHuman=human;
human=function(m,x,z,yaw,phase,softness,variant='nigola'){
 let held=headTarget&&Math.hypot(headTarget.x-x,headTarget.z-z)<.05;
 if(ultraOn&&!classicHuman&&!intimateScene&&!held){
  let v=ultraAllowed(variant)?variant:m===frameMesh||(firstPerson&&proneAmount<=.01)?ultraVariant(variant):null;
  if(v&&ultraHuman(m,x,z,yaw,phase,softness,v))return;
 }
 baseHuman(m,x,z,yaw,phase,softness,variant);
};
const baseNight=drawNight;
drawNight=function(m,n,t){if(!ultraOn||!ultraHuman(m,n.x,n.z,Math.PI,0,0,'dress|'+n.col+'|'+Math.abs(Math.round(n.x))%3))baseNight(m,n,t)};
const baseKneel=drawKneel;
drawKneel=function(...a){classicHuman=true;try{baseKneel(...a)}finally{classicHuman=false}};

// --- Samochody ----------------------------------------------------------------
const carKinds=[
 {name:'sedan',body:[[-2.14,.66,.40,.80],[-2.06,.84,.30,.94],[-1.5,.92,.25,1.0],[-.4,.945,.24,.98],[.9,.935,.24,.95],[1.65,.90,.25,.87],[2.02,.82,.30,.74],[2.13,.62,.40,.62]],roof:[[-1.62,.97],[-.92,1.40],[-.25,1.475],[.28,1.43],[1.08,.94]],rear:-.95,front:.32},
 {name:'suv',body:[[-2.12,.74,.46,.98],[-2.04,.88,.36,1.10],[-1.4,.94,.33,1.12],[0,.95,.32,1.10],[1.0,.94,.32,1.08],[1.7,.92,.34,1.02],[2.02,.86,.38,.90],[2.12,.70,.46,.76]],roof:[[-1.98,1.08],[-1.72,1.62],[-.6,1.74],[.35,1.68],[1.02,1.07]],rear:-1.70,front:.42},
 {name:'sport',body:[[-2.12,.74,.38,.84],[-2.04,.90,.26,.92],[-1.35,.96,.20,.95],[-.3,.94,.19,.86],[.8,.94,.19,.83],[1.55,.93,.20,.76],[1.98,.84,.23,.60],[2.14,.60,.30,.46]],roof:[[-1.72,.91],[-.72,1.20],[-.18,1.245],[.12,1.215],[.98,.81]],rear:-.62,front:.18},
 {name:'hatch',body:[[-2.02,.70,.42,.92],[-1.94,.86,.32,1.02],[-1.3,.92,.27,1.03],[0,.93,.26,1.0],[1.0,.92,.26,.97],[1.66,.89,.27,.89],[1.96,.82,.31,.76],[2.06,.64,.40,.64]],roof:[[-1.90,1.0],[-1.58,1.47],[-.5,1.56],[.34,1.50],[1.12,.95]],rear:-1.55,front:.38}
];
function carKind(c){let col=c.wreck?c.wreck.color:c.color;return carKinds[['#e6ab60','#9c779b'].includes(col)?2:['#558da7','#628c77'].includes(col)?1:['#d6ae5d','#b8c5c6'].includes(col)?3:0]}
const wheelZ=1.33,wheelR=.345;
function buildUltraCar(m,kind,color){
 const B=kind.body,z0=B[0][0],z1=B[B.length-1][0],pow=(v,p)=>Math.sign(v)*Math.pow(Math.abs(v),p),at=z=>profile(B,z);
 m.quad([-.98,.06,-2.1],[-.98,.06,2.1],[.98,.06,2.1],[.98,.06,-2.1],'#37464b',[0,1,0]);
 const skin=(u,v,off=0)=>{
  let e=(1-Math.cos(u*Math.PI))/2,z=lerp(z0,z1,lerp(u,e,.35)),[,w,lo,hi]=at(z),a=v*TAU,c=Math.cos(a),s=Math.sin(a),y=(lo+hi)/2+pow(s,.55)*(hi-lo)/2,x=pow(c,.34)*w*(1-.07*Math.max(0,s)-.05*Math.max(0,-s));
  // Linia boczna i wycięte nadkola.
  let waist=(y-lo)/(hi-lo);x*=1-.018*Math.exp(-((waist-.52)**2)/.004)+.012*Math.exp(-((waist-.72)**2)/.006);
  for(let q of [-wheelZ,wheelZ]){let d=Math.abs(z-q),R=.435;if(d<R+.1){let arch=d<R?wheelR+Math.sqrt(R*R-d*d):0;if(y<arch){y=Math.min(arch,hi-.05)}if(d<R+.1&&y<wheelR+R+.05)x*=1+.018*(1-d/(R+.1))}}
  return [x+Math.sign(x)*off,y+(s>0?off:-off),z];
 };
 surface(m,(u,v)=>skin(u,v),84,44,color);
 for(let end of [0,1]){let z=end?z1:z0,[,w,lo,hi]=at(z);surface(m,(u,v)=>{let a=v*TAU;return [pow(Math.cos(a),.34)*w*u*(1-.07*Math.max(0,Math.sin(a))),(lo+hi)/2+pow(Math.sin(a),.55)*(hi-lo)/2*u,z+(end?1:-1)*.035*(1-u*u)]},6,32,color,end?1:-1)}
 m.box(0,.26,0,1.46,.44,3.9,'#15191c');
 // Kabina: szyby, słupki i dach w jednej bryle.
 const R=kind.roof,c0=R[0][0],c1=R[R.length-1][0],top=z=>profile(R,z)[1];
 const cab=(u,v,off=0)=>{let z=lerp(c0,c1,u),belt=at(z)[3]-.05,h=Math.max(.01,top(z)-belt),a=Math.PI*(1-v),c=Math.cos(a),s=Math.sin(a),f=Math.pow(s,.52),w=at(z)[1]-.10;return [pow(c,.42)*w*(1-.24*f*Math.min(1,h/.45))+Math.sign(c)*off,belt+h*f+off,z]};
 const pillar=(kind.rear+kind.front)/2-.02;
 surface(m,(u,v)=>cab(u,v),64,48,(u,v)=>{
  let z=lerp(c0,c1,u),f=Math.pow(Math.sin(Math.PI*v),.52),edge=Math.abs(v-.5);
  if(z>kind.front||z<kind.rear)return edge>.40-(z>kind.front?.02:0)?color:'#1d2b34';
  if(f>.945)return color;if(f<.24)return '#15191c';
  return Math.abs(z-pillar)<.045||z>kind.front-.05||z<kind.rear+.07?'#15191c':'#22343e';
 },-1);
 for(let s of [-1,1]){
  // Lusterka, klamki, szczeliny drzwi i listwa progowa.
  let w=at(.72)[1],y=at(.72)[3];oval(m,s*(w+.085),y+.085,.70,.10,.062,.065,color,14,9);m.box(s*(w+.085),y+.045,.642,.15,.08,.012,'#7594a2');tube(m,[[s*(w-.10),y,.74],[s*(w+.02),y+.05,.72]],()=>.02,'#15191c',3,6);
  for(let z of [pillar-.12,pillar+.95]){if(z-.9<kind.rear-.3)continue;let q=at(z);m.box(s*(q[1]+.002),q[3]-.17,z-.16,.022,.03,.17,'#c9ced0')}
  for(let z of [.86,pillar,Math.max(-1.0,kind.rear+.12)]){let q=at(z);for(let k=0;k<6;k++)m.box(s*(q[1]*(.995)-.004),q[2]+.10+k*(q[3]-q[2]-.20)/6,z,.012,(q[3]-q[2]-.20)/6,.010,'#23282b')}
  let q=at(0);m.box(s*(q[1]-.025),q[2]-.015,0,.05,.07,1.72,'#1c2124');
 }
 const F=at(1.98),K=at(-2.0);
 // Głębokość karoserii w punkcie (x, y) patrząc z przodu lub z tyłu.
 const nose=(x,y,dir)=>{let a=0,b=dir>0?z1:-z0;for(let k=0;k<16;k++){let q=(a+b)/2,[,w,lo,hi]=at(q*dir),inside=Math.pow(Math.abs(x)/(w*.96),5.9)+Math.pow(Math.abs(y-(lo+hi)/2)/((hi-lo)/2),3.6)<1;if(inside)a=q;else b=q}return a*dir};
 const decal=(x0,x1,y0,y1,dir,col,lift=.012,skew=0,n=10)=>surface(m,(u,v)=>{let x=lerp(x0,x1,u),y=lerp(y0,y1,v)+skew*u;return [x,y,nose(x,y,dir)+dir*(lift+.035*Math.max(0,1-Math.abs(x)/.62))]},n,4,col);
 const fl=F[3]-.20,rl=K[3]-.24,sport=kind.name==='sport';
 for(let s of [-1,1]){
  let a=s*F[1]*.50,b=s*F[1]*.90;decal(a,b,fl,fl+(sport?.07:.105),1,'#1d2b34',.010,.025);decal(lerp(a,b,.10),lerp(a,b,.42),fl+.02,fl+(sport?.055:.085),1,'#fff4d6',.018,.01);decal(lerp(a,b,.54),lerp(a,b,.86),fl+.03,fl+(sport?.060:.09),1,'#fff4d6',.018,.01);
  decal(s*F[1]*.60,s*F[1]*.80,F[2]+.07,F[2]+.12,1,'#fff4d6',.016);
  a=s*K[1]*.48;b=s*K[1]*.92;decal(a,b,rl,rl+.11,-1,'#7d1f1b',.010);decal(a,b,rl+.065,rl+.095,-1,'#ff4a3a',.018);decal(lerp(a,b,.62),lerp(a,b,.95),rl+.015,rl+.045,-1,'#ffb347',.018);
  surface(m,(u,v)=>{let q=u*TAU;return [s*.52+Math.cos(q)*.042,K[2]+.07+Math.sin(q)*.034,-2.0-.16*v]},12,2,'#9aa3a7');
 }
 let g0=F[2]+.06,g1=Math.max(g0+.10,fl-.05);decal(-F[1]*.52,F[1]*.52,g0,g1,1,'#12161a',.008,0,20);
 for(let k=1;k<5;k++){let y=lerp(g0,g1,k/5);decal(-F[1]*.49,F[1]*.49,y,y+.008,1,'#8d979c',.018,0,20)}
 oval(m,0,g1+.075,nose(0,g1+.075,1)+.05,.045,.045,.014,'#d8dde0',14,7);decal(-.24,.24,g0+.01,g0+.085,1,'#e9e6da',.030);decal(-.25,.25,rl-.06,rl+.05,-1,'#e9e6da',.016);decal(-K[1]*.7,K[1]*.7,K[2]+.05,K[2]+.13,-1,'#15191c',.008,0,16);
 for(let s of [-1,1])tube(m,[[s*.08,at(1.02)[3]+.025,1.12],[s*.42,at(1.05)[3]+.045,1.03]],()=>.008,'#15191c',3,5);
 if(kind.name==='sport'){m.box(0,1.06,-1.96,1.62,.035,.28,'#15191c');for(let s of [-1,1]){m.box(s*.55,.90,-1.94,.05,.17,.16,'#15191c');m.box(s*.30,at(1.5)[3]-.006,1.45,.26,.012,.34,'#15191c')}}
 if(kind.name==='suv')for(let s of [-1,1]){tube(m,[[s*.56,1.69,-1.45],[s*.58,1.79,-1.2],[s*.58,1.80,.1],[s*.56,1.71,.3]],()=>.022,'#9aa3a7',12,7);for(let z of [-.9,-.2])m.box(0,1.775,z,1.16,.025,.05,'#9aa3a7')}
 if(kind.name==='hatch')m.box(0,1.49,-1.70,1.12,.035,.26,color);
 oval(m,.0,top(kind.rear+.18)+.035,kind.rear+.18,.03,.045,.10,'#15191c',10,6);
}
let ultraWheel=null,ultraRim=null;
function buildUltraWheel(){
 let m=new Mesh(),n=40;
 const turnX=(pts,col)=>surface(m,(u,v)=>{let k=u*(pts.length-1),i=Math.min(pts.length-2,Math.floor(k)),f=k-i,r=lerp(pts[i][1],pts[i+1][1],f),x=lerp(pts[i][0],pts[i+1][0],f),a=v*TAU;return [x,wheelR+Math.cos(a)*r,Math.sin(a)*r]},(pts.length-1)*2,n,col);
 turnX([[-.115,.235],[-.125,.30],[-.095,.338],[-.05,.345],[.05,.345],[.095,.338],[.125,.30],[.115,.235]],'#1d2124');
 turnX([[.112,.236],[.12,.226],[.09,.215],[-.08,.215]],'#c3c9cc');turnX([[.03,.19],[.032,.05]],'#6b7377');
 for(let k=0;k<10;k++){let a=k*TAU/10+(k%2?.11:-.11),c=Math.cos(a),s=Math.sin(a);limb(m,origin,[.10,wheelR+c*.045,s*.045],[.105,wheelR+c*.22,s*.22],.018,.013,'#c3c9cc')}
 oval(m,.105,wheelR,0,.022,.048,.048,'#9aa3a7',12,7);m.box(.055,wheelR+.10,.09,.05,.10,.12,'#b23a32');
 for(let k=0;k<32;k++){let a=k*TAU/32,c=Math.cos(a),s=Math.sin(a);for(let q of [-.06,.06])limb(m,origin,[q-.03,wheelR+c*.344,s*.344],[q+.03,wheelR+Math.cos(a+.08)*.344,Math.sin(a+.08)*.344],.006,.006,'#2b3034')}
 return upload(m);
}
function ultraCar(c,own,dt){
 let kind=carKind(c),key=kind.name+c.color,g=ultraCars.get(key);
 if(!g){if(++ultraBuilds>2&&!own)return false;let m=new Mesh();buildUltraCar(m,kind,c.color);g=upload(m);ultraCars.set(key,g)}
 ultraWheel=ultraWheel||buildUltraWheel();
 c.spin=((c.spin||0)+(paused?0:(c.parked&&!own?0:c.speed||0)*dt/wheelR))%TAU;
 let want=own?((keys.d?1:0)-(keys.a?1:0))*.42:0;c.steer=(c.steer||0)+(want-(c.steer||0))*Math.min(1,dt*8);
 ultraQueue.push({g,x:c.x,z:c.z,yaw:c.yaw,roll:own?c.roll||0:0,pitch:own?-(c.pitch||0):0,pivot:.8});
 if(c.wreck&&c.wreck.left<20)return true;
 let sy=Math.sin(c.yaw),cy=Math.cos(c.yaw);
 for(let s of [-1,1])for(let z of [-wheelZ,wheelZ]){let x=s*.80;ultraQueue.push({g:ultraWheel,x:c.x+x*cy+z*sy,z:c.z-x*sy+z*cy,yaw:c.yaw+(s<0?Math.PI:0)+(z>0?c.steer:0),pitch:c.spin*(s<0?-1:1),pivot:wheelR})}
 return true;
}
let frameDt=.016;
const baseDrawCar=drawCar;
drawCar=function(m,c,own=false){if(ultraOn&&m===frameMesh&&ultraCar(c,own,frameDt))return;baseDrawCar(m,c,own)};

// --- Otoczenie -----------------------------------------------------------------
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
let ultraTrees=null,ultraGrass=null,ultraLamp=null;
function buildUltraTree(seed){
 let m=new Mesh(),r=seeded(seed),bark=['#6b5442','#75604c','#5f4c3e'][seed%3],greens=['#3f7a4f','#4c8a58','#5b9a5e','#6aa866','#7cb36b'],blobs=[];
 tube(m,[[0,.1,0],[.05,1,.03],[-.04,2,.05],[.03,3.1,-.02]],u=>.25*(1-u*.62)+Math.exp(-u*18)*.16,bark,14,12,.018);
 for(let k=0;k<8;k++){let a=k*2.4+r(),l=.9+r()*.9,y=1.7+k*.17,end=[Math.cos(a)*l,y+.8+r()*.7,Math.sin(a)*l];tube(m,[[0,y,0],[end[0]*.5,y+.35,end[2]*.5],end],u=>.085*(1-u*.8),bark,7,7,.006);blobs.push([...end,.72+r()*.35])}
 blobs.push([0,3.9,0,1.05],[.35,3.3,.3,1.0],[-.4,3.2,-.25,.95]);
 for(const [x,y,z,s] of blobs){
  m.sphere(x,y,z,s*.56,s*.50,s*.56,'#3f7a4f',9,6);
  for(let k=0;k<270;k++){
   let a=r()*TAU,h=r()*2-1,q=Math.sqrt(1-h*h),n=[Math.cos(a)*q,h,Math.sin(a)*q],d=s*(.62+r()*.42),p=[x+n[0]*d,y+n[1]*d*.88,z+n[2]*d],t=norm(cross(n,[r()-.5,r()-.5,r()-.5])),b=cross(n,t),l=.10+r()*.09,w=l*.55,tip=.05;
   let out=norm([n[0],n[1]+.45,n[2]]),pts=[p.map((v,i)=>v-t[i]*l),p.map((v,i)=>v+b[i]*w+n[i]*tip),p.map((v,i)=>v+t[i]*l),p.map((v,i)=>v-b[i]*w+n[i]*tip)];
   m.smooth(pts,[out,out,out,out],greens[Math.min(4,Math.floor((h*.5+.5)*3+r()*2))]);
  }
 }
 return upload(m);
}
function buildUltraGrass(){
 let m=new Mesh(),r=seeded(77),greens=['#3f7a4f','#4c8a58','#5b9a5e','#6aa866'];
 for(let k=0;k<15000;k++){let x=(r()-.5)*37,z=(r()-.5)*37,a=r()*TAU,h=.08+r()*.17,w=.026,c=Math.cos(a)*w,s=Math.sin(a)*w,lx=(r()-.5)*.14,lz=(r()-.5)*.14,col=rgb(greens[k%4]);for(const p of [[x-c,.20,z-s],[x+c,.20,z+s],[x+lx,.20+h,z+lz]])m.data.push(...p,0,1,0,...col,3)}
 for(let k=0;k<150;k++){let x=(r()-.5)*36,z=(r()-.5)*36,c=['#f2e7c9','#e8657f','#f2b84b','#b79ae0'][k%4];for(let j=0;j<5;j++){let a=j*TAU/5;m.sphere(x+Math.cos(a)*.035,.42,z+Math.sin(a)*.035,.026,.010,.026,c,5,3)}m.sphere(x,.425,z,.018,.014,.018,'#d9a53a',5,3)}
 return upload(m);
}
function buildUltraLamp(){
 let m=new Mesh();surface(m,(u,v)=>{let q=profile([[0,.26],[.12,.24],[.2,.13],[.6,.10],[.62,.13],[.68,.13],[.7,.085],[1,.055]],u),a=v*TAU;return [Math.cos(a)*q[1],.18+u*4.5,Math.sin(a)*q[1]]},30,14,'#3a4a54',-1);
 tube(m,[[0,4.6,0],[.10,5.15,0],[.55,5.35,0],[1.05,5.20,0]],u=>.055-u*.018,'#3a4a54',14,9);surface(m,(u,v)=>{let a=v*TAU,q=Math.sin(u*Math.PI/2);return [1.15+Math.cos(a)*.34*q,5.24-u*.13,Math.sin(a)*.17*q]},7,20,'#3a4a54',-1);m.sphere(1.15,5.09,0,.27,.045,.12,'#fff4d6',16,6);return upload(m);
}
function facade(m,p){
 // p: środek, wymiary i kolor jednego budynku.
 let [x,z,w,d,h,wall]=p,r=seeded(Math.round(x*13+z*7)),floors=Math.floor((h-2)/3.2),trim='#b9b3a6',dark='#3c474d';
 const side=(len,at,n)=>{
  // at(u,y,o) zamienia położenie na ścianie na punkt w świecie.
  const slab=(u0,u1,y0,y1,o,col)=>{let q=[[u0,y0],[u1,y0],[u1,y1],[u0,y1]].map(([a,b])=>at(a,b,o));m.quad(...q,col,n);m.quad(at(u0,y1,0),at(u1,y1,0),at(u1,y1,o),at(u0,y1,o),col,[0,1,0]);m.quad(at(u0,y0,0),at(u1,y0,0),at(u1,y0,o),at(u0,y0,o),col,[0,-1,0]);let t=norm(sub(at(1,0,0),at(0,0,0)));for(let [u,g] of [[u0,-1],[u1,1]])m.quad(at(u,y0,0),at(u,y1,0),at(u,y1,o),at(u,y0,o),col,t.map(v=>v*g))};
  for(let u of [-len/2,len/2-.55])slab(u,u+.55,.2,h+.1,.14,wall);
  slab(-len/2,len/2,h-.35,h+.15,.28,trim);slab(-len/2,len/2,h-.62,h-.48,.14,trim);slab(-len/2,len/2,.2,.85,.10,dark);
  for(let f=0;f<floors;f++){let y=1.6+f*3.2,col=0;for(let u=-len/2+1.2;u<len/2-1;u+=2.4,col++){
   slab(u-.12,u+1.57,y-.16,y-.03,.17,trim);slab(u-.08,u+1.53,y+1.56,y+1.70,.10,trim);slab(u+.69,u+.755,y,y+1.55,.035,dark);slab(u,u+1.45,y+.98,y+1.03,.03,dark);slab(u-.07,u,y-.03,y+1.56,.06,trim);slab(u+1.45,u+1.52,y-.03,y+1.56,.06,trim);
   if(f>0&&col%4===1&&f%2===0&&len>24){slab(u-.45,u+1.9,y-.35,y-.17,1.05,trim);for(let k=0;k<=10;k++){let q=at(u-.42+k*.228,y-.17,1);m.box(q[0],q[1],q[2],.035,.85,.035,dark)}slab(u-.45,u+1.9,y+.66,y+.72,1.04,dark)}
   else if(r()<.10){let q=at(u+.72,y-.72,.24);m.box(q[0],q[1],q[2],.85,.5,.5,'#d4d8d8');let g=at(u+.72,y-.47,.5);m.sphere(...g,.17,.17,.17,'#3c474d',9,6)}
   if(f===0&&r()<.3){slab(u-.1,u+1.55,y-.05,y+.20,.34,'#8a5b3b');for(let k=0;k<6;k++){let q=at(u+.1+k*.25,y+.26,.2);m.sphere(...q,.11,.12,.11,['#e8657f','#f2b84b','#4c8a58'][k%3],6,4)}}
  }}
 };
 side(w,(u,y,o)=>[x+u,y,z+d/2+o],[0,0,1]);side(w,(u,y,o)=>[x+u,y,z-d/2-o],[0,0,-1]);side(d,(u,y,o)=>[x+w/2+o,y,z+u],[1,0,0]);side(d,(u,y,o)=>[x-w/2-o,y,z+u],[-1,0,0]);
 for(let k=0;k<5;k++){let a=x+(r()-.5)*(w-6),b=z+(r()-.5)*(d-6);if(k%2)m.cylinder(a,h+.7,b,.22,.9,'#9aa3a7',10);else{m.box(a,h+.7,b,1.7,.95,1.3,'#b4babc');m.cylinder(a,h+1.65,b,.45,.08,dark,14)}}
 if(h<26){let a=x-w*.28,b=z-d*.28;for(let q of [[-1,-1],[1,-1],[1,1],[-1,1]])m.box(a+q[0]*.9,h+.7,b+q[1]*.9,.12,1.5,.12,dark);m.cylinder(a,h+2.2,b,1.35,2,'#7d5a42',18);m.cylinder(a,h+4.2,b,1.5,.9,dark,18,.08)}
}
function streetKit(m,x,z){
 let bench=(a,b)=>{for(let k=0;k<4;k++)m.box(a,.62,b-.22+k*.14,1.8,.05,.10,'#8a5b3b');for(let k=0;k<3;k++)m.box(a,.78+k*.14,b-.31,1.8,.10,.05,'#8a5b3b');for(let s of [-1,1]){m.box(a+s*.72,.19,b,.07,.43,.5,'#2f383d');m.box(a+s*.72,.6,b-.35,.07,.62,.06,'#2f383d')}};
 bench(x+58,z+16.5);bench(x+84,z+105);
 for(let [a,b] of [[x+54,z+16],[x+88,z+105]]){m.cylinder(a,.19,b,.27,.78,'#37564a',14,.31);m.cylinder(a,.97,b,.33,.07,'#26302f',14);}
 let hx=x+106,hz=z+44;m.cylinder(hx,.19,hz,.17,.08,'#b23a32',12);m.cylinder(hx,.27,hz,.12,.5,'#c8484e',12);m.sphere(hx,.78,hz,.125,.12,.125,'#c8484e',12,7);for(let s of [-1,1])m.sphere(hx+s*.14,.58,hz,.07,.055,.055,'#d8dde0',9,6);
 let bx=x+14.8,bz=z+70;m.box(bx,.19,bz,.5,1.15,.5,'#2f5f93');m.sphere(bx,1.34,bz,.25,.20,.25,'#2f5f93',14,7);m.box(bx-.26,1.08,bz,.03,.05,.32,'#dfe6ea');
 for(let k=0;k<2;k++){let px=x+72+k*6,pz=z+105;m.box(px,.19,pz,1.5,.5,.7,'#8d8477');m.box(px,.66,pz,1.3,.06,.5,'#4f3b2e');for(let j=0;j<12;j++)m.sphere(px-.55+(j%6)*.22,.80+(j%3)*.05,pz-.12+Math.floor(j/6)*.24,.13,.12,.12,['#4c8a58','#5b9a5e','#e8657f','#6aa866'][j%4],8,5)}
}
function ultraChunk(ch,d){
 if(!ch.detail&&d<230&&++ultraBuilds<=1){let m=new Mesh();for(const b of ch.props.builds)facade(m,b);if(ch.props.builds.length)streetKit(m,ch.x-60,ch.z-60);ch.detail=m.data.length?upload(m):{count:0}}
 if(ch.detail?.count)draw(ch.detail);
 if(!ultraTrees){ultraTrees=[3,8,13].map(buildUltraTree);ultraLamp=buildUltraLamp();ultraGrass=buildUltraGrass()}
 for(const [x,z] of ch.props.trees)drawAt(ultraTrees[Math.abs(Math.round(x*7+z*3))%3],x,z,x*3+z);
 for(const [x,z] of ch.props.lamps)drawAt(ultraLamp,x,z);
 if(ch.props.park&&d<150)for(let a of [-1,1])for(let b of [-1,1])drawAt(ultraGrass,ch.x+a*22.6,ch.z+b*22.4);
}

// --- Cienie i obróbka obrazu ------------------------------------------------------
let shadowPixels=shadowSize;
function setShadowSize(size){
 size=Math.min(size,gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));if(size===shadowPixels)return;shadowPixels=size;
 gl.bindTexture(gl.TEXTURE_2D,shadowTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.bindRenderbuffer(gl.RENDERBUFFER,shadowDepth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);
}
let post=null,postFailed=false;
function texture(w,h,format=gl.RGBA,type=gl.UNSIGNED_BYTE,filter=gl.LINEAR){
 let t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,format,type,null);
 for(let [k,v] of [[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);return t;
}
const postVS='attribute vec2 aClip;varying vec2 vUV;void main(){vUV=aClip*.5+.5;gl_Position=vec4(aClip,0.0,1.0);}';
function setupPost(w,h){
 if(postFailed||!skyBuffer)return false;
 if(post&&post.w===w&&post.h===h)return true;
 try{
  let ext=gl.getExtension('WEBGL_depth_texture');if(!ext)throw Error('depth texture');
  if(!post){
   let glow=makeProgram(postVS,`precision highp float;varying vec2 vUV;uniform sampler2D uTex;uniform vec2 uStep;uniform float uCut;
    void main(){vec3 s=vec3(0.0);float w=0.0;for(int i=-6;i<=6;i++){float k=exp(-float(i*i)/14.0);vec3 c=texture2D(uTex,vUV+uStep*float(i)).rgb;s+=max(c-uCut,0.0)/(1.0-uCut)*k;w+=k;}gl_FragColor=vec4(s/w,1.0);}`);
   let final=makeProgram(postVS,`precision highp float;varying vec2 vUV;uniform sampler2D uTex,uDepth,uGlow;uniform vec2 uPixel;
    float inv(vec2 p){return 1.0-texture2D(uDepth,p).r*0.99973;}
    float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
    vec3 smoothEdge(){vec3 m=texture2D(uTex,vUV).rgb;float nw=luma(texture2D(uTex,vUV+uPixel*vec2(-1.,-1.)).rgb),ne=luma(texture2D(uTex,vUV+uPixel*vec2(1.,-1.)).rgb),sw=luma(texture2D(uTex,vUV+uPixel*vec2(-1.,1.)).rgb),se=luma(texture2D(uTex,vUV+uPixel).rgb),c=luma(m);
     float lo=min(c,min(min(nw,ne),min(sw,se))),hi=max(c,max(max(nw,ne),max(sw,se)));if(hi-lo<max(.035,hi*.09))return m;
     vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));float r=max((nw+ne+sw+se)*.03125,.0078);d=clamp(d/(min(abs(d.x),abs(d.y))+r),-8.0,8.0)*uPixel;
     vec3 a=.5*(texture2D(uTex,vUV-d*.1667).rgb+texture2D(uTex,vUV+d*.1667).rgb),b=a*.5+.25*(texture2D(uTex,vUV-d*.5).rgb+texture2D(uTex,vUV+d*.5).rgb);float l=luma(b);return l<lo||l>hi?a:b;}
    void main(){vec3 c=smoothEdge();float z=inv(vUV);
     // Pary próbek po obu stronach piksela: na płaskiej ścianie znoszą się do zera.
     if(z>.0016){float spin=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.283,ao=0.0,size=clamp(z*.75,.003,.055);
      for(int i=0;i<8;i++){float a=spin+float(i)*2.4,r=size*sqrt((float(i)+.6)/8.0);vec2 o=vec2(cos(a),sin(a)*uPixel.y/uPixel.x)*r;float d=(inv(vUV+o)+inv(vUV-o))*.5/z-1.0;ao+=smoothstep(.0015,.02,d)*(1.0-smoothstep(.06,.28,d));}
      c*=1.0-ao/8.0*.62;}
     c+=texture2D(uGlow,vUV).rgb*vec3(.34,.30,.26);
     c=clamp(c*1.05,0.0,1.0);c=mix(c,c*c*(3.0-2.0*c),.30);c=mix(vec3(luma(c)),c,1.06);c=mix(c,c*vec3(1.04,1.0,.95),smoothstep(.3,.9,luma(c)));
     vec2 q=vUV-.5;c*=1.0-dot(q,q)*.38;c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5)/255.0;gl_FragColor=vec4(c,1.0);}`);
   post={glow,final};
  }else for(let t of post.textures)gl.deleteTexture(t);
  for(let f of post.buffers||[])gl.deleteFramebuffer(f);
  let sw=Math.max(1,w>>2),sh=Math.max(1,h>>2),color=texture(w,h),depth=texture(w,h,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.NEAREST),a=texture(sw,sh),b=texture(sw,sh);
  const target=(c,d)=>{let f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,c,0);if(d)gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,d,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('framebuffer');return f};
  post.textures=[color,depth,a,b];Object.assign(post,{w,h,sw,sh,color,depth,a,b});post.buffers=[];for(let pair of [[color,depth],[a],[b]])post.buffers.push(target(...pair));
  return true;
 }catch(e){console.warn('Ultra bez obróbki obrazu:',e.message);postFailed=true;post=null;gl.bindFramebuffer(gl.FRAMEBUFFER,null);return false}
}
function runPost(){
 attrs.forEach(a=>gl.disableVertexAttribArray(a));gl.disable(gl.DEPTH_TEST);
 const pass=(p,f,w,h,inputs,values)=>{
  gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.viewport(0,0,w,h);gl.useProgram(p);inputs.forEach(([name,t],i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(gl.getUniformLocation(p,name),i)});values(n=>gl.getUniformLocation(p,n));
  let clip=gl.getAttribLocation(p,'aClip');gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);gl.enableVertexAttribArray(clip);gl.vertexAttribPointer(clip,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,6);gl.disableVertexAttribArray(clip);
 };
 let {w,h,sw,sh}=post;
 pass(post.glow,post.buffers[1],sw,sh,[['uTex',post.color]],u=>{gl.uniform2f(u('uStep'),1.3/sw,0);gl.uniform1f(u('uCut'),.80)});
 pass(post.glow,post.buffers[2],sw,sh,[['uTex',post.a]],u=>{gl.uniform2f(u('uStep'),0,1.3/sh);gl.uniform1f(u('uCut'),0)});
 pass(post.final,null,w,h,[['uTex',post.color],['uDepth',post.depth],['uGlow',post.b]],u=>gl.uniform2f(u('uPixel'),1/w,1/h));
 gl.activeTexture(gl.TEXTURE0);gl.enable(gl.DEPTH_TEST);gl.useProgram(program);
}
function setModel(model,tilt,q){gl.uniform4f(model,q.x,q.z,Math.cos(q.yaw||0),Math.sin(q.yaw||0));gl.uniform4f(tilt,q.roll||0,q.pitch||0,q.pivot||0,q.lift||0)}
const flatModel={x:0,z:0};
function drawUltraQueue(){for(const q of ultraQueue){setModel(uModel,uTilt,q);draw(q.g)}setModel(uModel,uTilt,flatModel)}
const basePerf=applyPerf;
applyPerf=function(){
 basePerf();ultraOn=perfSetting==='ultra';if(ultraOn){perfTier=2;renderScale=1.25}
 setShadowSize(ultraOn?4096:shadowSize);cachedLight=null;shadowStamp=-1;resize();
};
walkers.forEach((p,i)=>p.seed=i%3);
applyPerf();
$('#districtBtn').onclick=()=>{if(!paused)districtJournal()};
$('#rpBtn').onclick=()=>{if(!paused)rpJournal()};
document.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='v'&&!e.repeat&&!paused){e.preventDefault();e.stopImmediatePropagation();rpJournal()}},true);
document.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='l'&&!e.repeat&&!paused){e.preventDefault();e.stopImmediatePropagation();districtJournal()}},true);
restoreProgress();
if(districtState.visitBackup){let h=districtHomes.find(h=>h.name===companion.name);if(h){companion.follow=true;bedroomTrip=true}else{delete districtState.visitBackup;saveDistrict()}}
try{
 let booking=JSON.parse(localStorage.getItem('neon-guest-booking')||'null');
 if(booking&&Number.isInteger(booking.index)&&houseGuests[booking.index]){
  hiredGuest=booking.index;previousCompanion=booking.previousCompanion||null;
  companion.name=houseGuests[hiredGuest].name;companion.age=houseGuests[hiredGuest].age;companion.follow=true;bedroomTrip=true;
 }
}catch{}
setInterval(saveProgress,2000);addEventListener('pagehide',saveProgress);document.addEventListener('visibilitychange',()=>{if(document.hidden)saveProgress()});
let frameAvg=1/30,qualityWindow=0,qualityStable=0;
function frame(now){let raw=(now-last)/1000,dt=Math.min(.05,Math.max(0,raw));last=now;
 if(raw>0&&raw<2){frameAvg=frameAvg*.92+raw*.08;fpsAvg=1/frameAvg;qualityWindow+=raw;qualityStable+=raw;let badge=$('#fpsCount');if(badge&&qualityWindow>1){badge.textContent=Math.round(fpsAvg)+' FPS';qualityWindow=0}
 if(perfSetting==='auto'&&qualityStable>2){let changed=false;if(fpsAvg<30){if(perfTier>0){perfTier--;renderScale=perfTier===0?.60:.80;changed=true}else if(renderScale>.36){renderScale=Math.max(.36,renderScale-.08);changed=true}}else if(fpsAvg>53){if(renderScale<.72&&perfTier===0){renderScale=Math.min(.72,renderScale+.04);changed=true}else if(perfTier<2){perfTier++;renderScale=perfTier===1?.80:1;changed=true}else if(renderScale<1){renderScale=Math.min(1,renderScale+.05);changed=true}}if(changed){cachedLight=null;shadowStamp=-1;resize()}qualityStable=0}}
 update(dt);render(dt,now);uiTick+=dt;if(uiTick>.35){updateUI();uiTick=0}requestAnimationFrame(frame)}
updateUI();requestAnimationFrame(frame);
})();
