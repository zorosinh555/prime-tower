import {LoadMeter,fetchGunzipProgress} from './progress.js';

// Exterior only. Positions are signed millimetres relative to (0,0,27).
// Six pre-lit maps and one shared buffer replace the interior lighting pipeline.
const vertex=`#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec4 tint;
uniform vec3 right,up,eye;
uniform vec2 lens,shift;
uniform bool ground;
out vec3 world;
flat out vec4 paint;
out float dist;
void main(){
 world=point*.001+vec3(0.,0.,27.);
 paint=tint;
 if(ground){
  world=vec3((float(gl_VertexID%2)-.5)*1360.,(float(gl_VertexID/2)-.5)*1360.,-.12);
  paint=vec4(0.,0.,0.,6.);
 }
 vec3 p=world-vec3(0.,0.,25.);
 dist=109.17875-dot(eye,p);
 gl_Position=vec4(dot(right,p)*lens.x+shift.x*dist,dot(up,p)*lens.y+shift.y*dist,1.0084567*dist-8.033827,dist);
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 world;
flat in vec4 paint;
in float dist;
uniform sampler2D north,south,east,west,roof,land;
out vec4 color;
void main(){
 vec3 p=world;float v=.5-(p.z-27.)/56.;
 vec4 c=vec4(paint.rgb/255.,1.);
 if(paint.a==0.)c=texture(north,vec2(.5-p.x/48.,v));
 if(paint.a==1.)c=texture(south,vec2(.5+p.x/48.,v));
 if(paint.a==2.)c=texture(east,vec2(.5+p.y/32.,v));
 if(paint.a==3.)c=texture(west,vec2(.5-p.y/32.,v));
 if(paint.a==4.)c=texture(roof,vec2(.5+p.x/48.,.5-p.y/32.));
 if(paint.a==6.){
  vec2 luv=vec2(.5+p.x/260.,.5-p.y/260.);
  vec3 mapC=texture(land,clamp(luv,0.002,0.998)).rgb;
  float edgeX=smoothstep(106.,129.,max(abs(p.x),abs(p.y)));
  vec3 farC=vec3(.565,.512,.352)+vec3(-.065,.042,-.045)*sin(p.x*.031)*cos(p.y*.029)+vec3(.035,.028,.018)*sin(p.x*.09+p.y*.07);
  vec3 base=mix(mapC,farC,edgeX);
  float haze=smoothstep(295.,585.,length(p.xy));
  float alpha=1.-smoothstep(510.,650.,max(abs(p.x),abs(p.y)));
  vec3 col=mix(base,vec3(.745,.780,.808),haze);
  color=vec4(col*alpha,alpha);return;
 }
 color=vec4(mix(paint.rgb/255.,c.rgb,c.a),1.);
}`;

const ctxVertex=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 nrm;
layout(location=2) in vec4 tint;
layout(location=4) in vec4 iPose;
layout(location=5) in vec2 iScale;
uniform vec3 right,up,eye;
uniform vec2 lens,shift;
uniform int kind;
out vec3 vNrm;
out vec4 vCol;
out float vRad;
void main(){
 vec3 w;vec3 wn=nrm;
 if(kind==0){
  w=pos;wn=vec3(0.,0.,1.);vCol=vec4(.28,.29,.31,1.);
 }else{
  float c=cos(iPose.w),s=sin(iPose.w);
  float sz=kind==2?iScale.y:iScale.x;
  vec3 sp=vec3(pos.xy*iScale.x,pos.z*sz);
  w=vec3(c*sp.x-s*sp.y,s*sp.x+c*sp.y,sp.z)+iPose.xyz;
  wn=normalize(vec3(c*nrm.x-s*nrm.y,s*nrm.x+c*nrm.y,nrm.z*(iScale.x/max(sz,.01))));
  float vary=kind==2?(.90+.18*sin(iPose.x*1.7+iPose.y*2.3)):1.;
  vCol=vec4(tint.rgb*vary,1.);
 }
 vNrm=wn;vRad=length(w.xy);
 vec3 p=w-vec3(0.,0.,25.);
 float d=109.17875-dot(eye,p);
 gl_Position=vec4(dot(right,p)*lens.x+shift.x*d,dot(up,p)*lens.y+shift.y*d,1.0084567*d-8.033827,d);
}`;
const ctxFragment=`#version 300 es
precision highp float;
precision highp int;
in vec3 vNrm;
in vec4 vCol;
in float vRad;
uniform int kind;
out vec4 color;
void main(){
 vec3 sun=normalize(vec3(-.52,.70,.49));
 float ndl=max(dot(normalize(vNrm),sun),0.);
 float hemi=.5+.5*vNrm.z;
 vec3 lit=kind==0?vec3(.92):mix(vec3(.39,.42,.47),vec3(.56,.58,.60),hemi)+vec3(.78,.71,.60)*ndl;
 float haze=smoothstep(285.,585.,vRad);
 color=vec4(mix(vCol.rgb*lit,vec3(.745,.780,.808),haze),1.);
}`;

const MAP_WEIGHTS={north:520000,south:430000,east:260000,west:300000,roof:300000,land:1450000};
const isIOS=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
const lowMem=isIOS||(navigator.deviceMemory&&navigator.deviceMemory<=2);

function makeProg(gl,vs,fs,label){
 const p=gl.createProgram();
 for(const [t,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))console.warn(label,'shader:',gl.getShaderInfoLog(s));
  gl.attachShader(p,s);gl.deleteShader(s);
 }
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS)){console.warn(label,'link:',gl.getProgramInfoLog(p));throw Error(label)}
 return p;
}

async function buildContext(gl,signal){
 const binBuf=await fetchGunzipProgress('orbit/context.bin',{signal}).catch(()=>null);
 if(!binBuf||signal.aborted)return null;

 const dv=new DataView(binBuf);
 const [aptV,aptI,wrkV,wrkI,roadV,treeV,aptInstN,wrkInstN,treeInstN]=Array.from({length:9},(_,i)=>dv.getUint32(i*4,true));
 const pad4=n=>(n+3)&~3;
 let off=36;
 const slice=(len)=>{const s=binBuf.slice(off,off+len);off+=len;return s};
 const aptVBuf=slice(aptV*20),aptIBuf=slice(pad4(aptI*2));
 const wrkVBuf=slice(wrkV*20),wrkIBuf=slice(pad4(wrkI*2));
 const roadVBuf=slice(roadV*12);
 const treeVBuf=slice(treeV*20);
 const aptInstBuf=slice(aptInstN*24),wrkInstBuf=slice(wrkInstN*24),treeInstBuf=slice(treeInstN*24);

 const instStride=24;
 const setupProto=(vBuf,iBuf,instBuf)=>{
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,vBuf,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.BYTE,true,20,12);
  gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,4,gl.UNSIGNED_BYTE,true,20,16);
  if(iBuf){const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,iBuf,gl.STATIC_DRAW)}
  const instB=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,instB);gl.bufferData(gl.ARRAY_BUFFER,instBuf,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,4,gl.FLOAT,false,instStride,0);gl.vertexAttribDivisor(4,1);
  gl.enableVertexAttribArray(5);gl.vertexAttribPointer(5,2,gl.FLOAT,false,instStride,16);gl.vertexAttribDivisor(5,1);
  gl.bindVertexArray(null);
  return vao;
 };
 const aptVao=setupProto(aptVBuf,aptIBuf,aptInstBuf);
 const wrkVao=setupProto(wrkVBuf,wrkIBuf,wrkInstBuf);
 const treeVao=setupProto(treeVBuf,null,treeInstBuf);

 const roadVao=gl.createVertexArray();gl.bindVertexArray(roadVao);
 const rvb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,rvb);gl.bufferData(gl.ARRAY_BUFFER,roadVBuf,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);
 gl.bindVertexArray(null);

 const treeDraw=lowMem?Math.min(400,treeInstN):treeInstN;
 return {aptVao,aptI,aptInstN,wrkVao,wrkI,wrkInstN,roadVao,roadV,treeVao,treeV,treeDraw};
}

async function build(gl,signal,meter,getFraming){
 const program=makeProg(gl,vertex,fragment,'Orbit shader');
 const ctxProg=makeProg(gl,ctxVertex,ctxFragment,'Orbit context shader');
 gl.useProgram(program);
 const loc=n=>gl.getUniformLocation(program,n);
 const onShell=meter.track('shell',1.2,'Loading 3D exterior');
 const [bytes,ctxData]=await Promise.all([
  fetchGunzipProgress('orbit/shell.bin',{signal,expectedBytes:1141938,onProgress:onShell}).then(b=>new Uint8Array(b)),
  buildContext(gl,signal)
 ]);
 if(!bytes.length||bytes.length%22)throw Error('Orbit data');
 const array=new Uint8Array(bytes.length/22*30),vertexCount=array.length/10;
 for(let i=0,o=0;i<bytes.length;i+=22){
  for(let k=0;k<18;k+=6){
   for(let j=0;j<6;j++)array[o++]=bytes[i+k+j];
   for(let j=18;j<22;j++)array[o++]=bytes[i+j]
  }
 }
 const shellVao=gl.createVertexArray();gl.bindVertexArray(shellVao);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,array,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.SHORT,false,10,0);
 gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.UNSIGNED_BYTE,false,10,6);
 gl.bindVertexArray(null);
 gl.enable(gl.DEPTH_TEST);
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);

 const anisoExt=gl.getExtension('EXT_texture_filter_anisotropic');
 const maxAniso=anisoExt?Math.min(8,gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1;
 const maps=['north','south','east','west','roof','land'];
 const mapProgress=maps.map(k=>meter.track('map:'+k,(MAP_WEIGHTS[k]||350000)/1000000,'Loading 3D textures'));
 let index=0;
 async function work(){
  while(index<maps.length){
   const i=index++,key=maps[i];
   const r=await fetch('orbit/'+key+'.webp',{signal});
   if(!r.ok)throw Error(key);
   const blob=await r.blob();
   mapProgress[i](0.7);
   const bitmap=await createImageBitmap(blob);
   mapProgress[i](1);
   try{
    if(signal.aborted)return;
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    if(anisoExt&&maxAniso>1)gl.texParameterf(gl.TEXTURE_2D,anisoExt.TEXTURE_MAX_ANISOTROPY_EXT,maxAniso);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(loc(key),i)
   }finally{bitmap.close()}
  }
 }
 await Promise.all([work(),work(),work()]);
 if(signal.aborted||gl.getError()!==gl.NO_ERROR)throw Error('Orbit textures');
 const ground=loc('ground'),right=loc('right'),up=loc('up'),eye=loc('eye'),lens=loc('lens'),shift=loc('shift');
 const cRight=gl.getUniformLocation(ctxProg,'right'),cUp=gl.getUniformLocation(ctxProg,'up'),cEye=gl.getUniformLocation(ctxProg,'eye'),cLens=gl.getUniformLocation(ctxProg,'lens'),cShift=gl.getUniformLocation(ctxProg,'shift'),cKind=gl.getUniformLocation(ctxProg,'kind');
 return ({sx,sy,st,ct,scale,zoom})=>{
  const {lx,ly,shX,shY}=getFraming(scale*zoom);
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(program);gl.bindVertexArray(shellVao);
  gl.uniform3f(right,-sy,sx,0);gl.uniform3f(up,-st*sx,-st*sy,ct);
  gl.uniform3f(eye,sx*ct,sy*ct,st);gl.uniform2f(lens,lx,ly);gl.uniform2f(shift,shX,shY);
  gl.uniform1i(ground,1);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.uniform1i(ground,0);gl.drawArrays(gl.TRIANGLES,0,vertexCount);
  if(ctxData){
   gl.useProgram(ctxProg);
   gl.uniform3f(cRight,-sy,sx,0);gl.uniform3f(cUp,-st*sx,-st*sy,ct);
   gl.uniform3f(cEye,sx*ct,sy*ct,st);gl.uniform2f(cLens,lx,ly);gl.uniform2f(cShift,shX,shY);
   gl.uniform1i(cKind,0);gl.bindVertexArray(ctxData.roadVao);gl.drawArrays(gl.TRIANGLES,0,ctxData.roadV);
   gl.uniform1i(cKind,1);
   gl.bindVertexArray(ctxData.aptVao);gl.drawElementsInstanced(gl.TRIANGLES,ctxData.aptI,gl.UNSIGNED_SHORT,0,ctxData.aptInstN);
   gl.bindVertexArray(ctxData.wrkVao);gl.drawElementsInstanced(gl.TRIANGLES,ctxData.wrkI,gl.UNSIGNED_SHORT,0,ctxData.wrkInstN);
   gl.uniform1i(cKind,2);gl.bindVertexArray(ctxData.treeVao);gl.drawArraysInstanced(gl.TRIANGLES,0,ctxData.treeV,ctxData.treeDraw);
   gl.bindVertexArray(null);
  }
 }
}
const start=-.43,step=Math.PI/24,tilt=Math.atan2(16,108);
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
export function createOrbit(preview,select,pick){
 const node=document.createElement('div'),stage=document.createElement('div');
 node.className='orbit';stage.className='orbit-stage';node.append(stage);
 const canvas=document.createElement('canvas'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 896 896');svg.id='orbit-bands';
 stage.append(preview,canvas,svg);canvas.hidden=true;
 const bands=Array.from({length:15},(_,i)=>{
  const path=document.createElementNS(svg.namespaceURI,'path');path.dataset.floor=i;
  svg.append(path);return path
 });
 const controller=new AbortController(),{signal}=controller;
 let gl,draw,index=0,az=start,alt=tilt,zoom=1,targetZoom=1,velAz=0,velAlt=0,hoverAz=0,hoverAlt=0,goalHoverAz=0,goalHoverAlt=0,frame=0,lastT=0,pending=false,meter;
 let bandLines=[];
 const render=(now=performance.now())=>{
  frame=0;if(signal.aborted)return;
  const dt=lastT?Math.min(0.05,(now-lastT)/1000):0.016;lastT=now;
  let active=false;
  if(Math.abs(velAz)>1e-4||Math.abs(velAlt)>1e-4){
   az+=velAz*dt;
   if(draw)alt=clamp(alt+velAlt*dt,.055,.96);
   const damp=Math.exp(-dt*7.5);
   velAz*=damp;velAlt*=damp;
   active=true
  }else{velAz=velAlt=0}
  if(Math.abs(targetZoom-zoom)>1e-4){
   zoom+=(targetZoom-zoom)*Math.min(1,dt*14);
   active=true
  }else zoom=targetZoom;
  if(Math.abs(goalHoverAz-hoverAz)>1e-4||Math.abs(goalHoverAlt-hoverAlt)>1e-4){
   const k=Math.min(1,dt*9);
   hoverAz+=(goalHoverAz-hoverAz)*k;
   hoverAlt+=(goalHoverAlt-hoverAlt)*k;
   active=true
  }
  if(!draw)turn();
  const a=(draw?az+hoverAz:start+index*step),t=draw?clamp(alt+hoverAlt,.055,.96):tilt;
  const sx=Math.sin(a),sy=Math.cos(a),st=Math.sin(t),ct=Math.cos(t),scale=1/Math.tan(Math.PI/10);
  draw?.({sx,sy,ct,st,scale,zoom});
  // Keep CSS scale off the WebGL canvas so pinching/zooming renders native crisp resolution.
  stage.style.transform=draw?'':'scale('+zoom+')';
  const zScale=draw?zoom:1;
  const point=([x,y],z)=>{
   const d=sx*x+sy*y,f=448*scale*zScale/(Math.hypot(108,16)-ct*d-st*(z-25));
   return [448+f*(-sy*x+sx*y),448-f*(ct*(z-25)-st*d)]
  };
  const corners=[[-22,-12.65],[-22,12.65],[22,12.65],[22,-12.65]]
   .filter(([x,y])=>109.18*ct*sx*Math.sign(x)>22||109.18*ct*sy*Math.sign(y)>12.65)
   .sort((a,b)=>point(a,0)[0]-point(b,0)[0]);
  bandLines=bands.map((path,i)=>{
   const lo=i?3.88+(i-1)*3.355:.04,hi=3.88+i*3.355;
   const bottom=corners.map(p=>point(p,lo)),upper=corners.map(p=>point(p,hi));
   path.setAttribute('d','M'+[...bottom,...upper.slice().reverse()].join('L')+'Z');
   return {upper,bottom}
  });
  if(active)schedule();
 };
 function schedule(){if(!frame)frame=requestAnimationFrame(render)}
 function turn(){
  const next=((Math.round((az-start)/step)%48)+48)%48;
  if(index===next||pending)return;
  const img=new Image();pending=true;img.decoding='async';img.alt='';img.draggable=false;
  img.onload=()=>{
   pending=false;if(signal.aborted||draw)return;
   const direction=(next-index+48)%48>24?-1:1;
   preview.replaceWith(img);preview=img;index=next;schedule();warm(next+direction)
  };
  img.onerror=()=>{pending=false};img.src='orbit/turn'+next+'.webp'
 }
 const getFraming=f=>{
  const r=stage.getBoundingClientRect(),cr=canvas.getBoundingClientRect();
  const s=r.width||Math.min(innerHeight*.83,innerWidth*.98),w=Math.max(1,cr.width||innerWidth),h=Math.max(1,cr.height||innerHeight);
  return {lx:f*s/w,ly:f*s/h,shX:((r.left+s*.5-cr.left)/w)*2-1,shY:1-((r.top+r.height*.5-cr.top)/h)*2}
 };
 function resize(){
  if(gl){
   const cr=canvas.getBoundingClientRect(),w=Math.max(480,cr.width||innerWidth),h=Math.max(480,cr.height||innerHeight);
   const dpr=lowMem?Math.min(1.35,devicePixelRatio||1):Math.min(1.85,Math.max(1,devicePixelRatio||1));
   const cw=clamp(Math.round(w*dpr),480,lowMem?1200:2400);
   canvas.width=cw;canvas.height=Math.max(480,Math.round(cw*h/w))
  }
  schedule()
 }
 function release(){
  meter?.finish?.();meter=null;
  const old=gl;gl=draw=null;
  if(old&&!old.isContextLost())old.getExtension('WEBGL_lose_context')?.loseContext()
 }
 function fallback(){
  if(signal.aborted)return;
  meter?.finish?.();meter=null;
  release();canvas.hidden=true;preview.hidden=false;node.dataset.renderer='frames';schedule()
 }
 function begin(){
  resize();render();node.dataset.renderer='frames';
  if(!window.DecompressionStream||!window.createImageBitmap||navigator.connection?.saveData)return;
  try{gl=canvas.getContext('webgl2',{antialias:!isIOS,alpha:true,powerPreference:'default'})}catch{return fallback()}
  if(!gl)return fallback();
  try{
   const ext=gl.getExtension('WEBGL_debug_renderer_info');
   const name=(ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))||'';
   if(!location.search.includes('forcegl=1')&&/swiftshader|llvmpipe|software|microsoft basic/i.test(name))return fallback();
  }catch{}
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()},{once:true});
  resize();
  meter=new LoadMeter('Loading 3D exterior','pill');
  build(gl,signal,meter,getFraming).then(fn=>{
   if(signal.aborted||!gl||gl.isContextLost())return;
   meter?.finish('3D ready');meter=null;
   draw=fn;canvas.hidden=false;preview.hidden=true;node.dataset.renderer='mesh';
   requestAnimationFrame(()=>{if(!signal.aborted){resize();render()}})
  }).catch(e=>{console.warn('Orbit GL fallback:',e);fallback()})
 }
 let hint;
 function warm(i){
  if(navigator.connection?.saveData||draw||signal.aborted||!node.isConnected)return;
  const n=(i+48)%48;
  if(hint===n)return;
  hint=n;
  fetch('orbit/turn'+n+'.webp',{signal,priority:'low'}).then(r=>r.blob()).catch(()=>{})
 }
 const touches=new Map();
 const span=()=>{const [a,b]=touches.values();return Math.hypot(a.x-b.x,a.y-b.y)};
 const magnify=f=>{targetZoom=clamp(targetZoom*f,.82,2.6);schedule()};
 let moved=false,lastMoveT=0;
 node.onpointerdown=e=>{
  if(!touches.size)moved=false;else moved=true;
  velAz=velAlt=0;
  if(!gl)warm(index+1);
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});node.setPointerCapture(e.pointerId);
  lastMoveT=performance.now()
 };
 node.onpointermove=e=>{
  const last=touches.get(e.pointerId);
  if(!last){
   if(e.pointerType==='mouse'){
    if(e.target.dataset.floor)select(+e.target.dataset.floor);
    // Gentle cursor-follow orbit sway on PC without throwing off floor band hits.
    const nx=(e.clientX/innerWidth-.5)*2,ny=(e.clientY/innerHeight-.5)*2;
    goalHoverAz=nx*.085;goalHoverAlt=ny*.055;
    schedule()
   }
   return
  }
  const dx=e.clientX-last.x,dy=e.clientY-last.y;
  if(!moved&&Math.hypot(dx,dy)<5)return;
  moved=true;const dist=touches.size===2?span():0;
  last.x=e.clientX;last.y=e.clientY;
  const now=performance.now(),dt=Math.max(0.008,(now-lastMoveT)/1000);lastMoveT=now;
  if(dist){magnify(span()/dist)}
  else{
   const w=Math.max(240,stage.offsetWidth||innerWidth),h=Math.max(240,stage.offsetHeight||innerHeight);
   const dAz=dx*4.6/w/zoom,dAlt=dy*1.9/h;
   az+=dAz;if(draw)alt=clamp(alt+dAlt,.055,.96);
   velAz=clamp(dAz/dt,-4.5,4.5);velAlt=draw?clamp(dAlt/dt,-2,2):0;
   schedule()
  }
 };
 node.onpointerleave=()=>{goalHoverAz=0;goalHoverAlt=0;schedule()};
 node.onpointerup=e=>{
  touches.delete(e.pointerId);
  if(!moved){
   const floor=document.elementFromPoint(e.clientX,e.clientY)?.dataset.floor;
   if(floor!=null)pick(+floor)
  }
 };
 node.onlostpointercapture=e=>touches.delete(e.pointerId);
 node.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0011))};
 return {node,begin,resize,pan(x,y){az+=x*.024;magnify(Math.exp(y*.025))},
  snapshot(level){
   render();
   const {upper,bottom}=bandLines[Math.max(0,level)];
   let norm;
   if(draw){
    const r=stage.getBoundingClientRect(),w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
    norm=points=>points.map(([u,v])=>[(r.left+u/896*r.width)/w*1600,(r.top+v/896*r.height)/h*900]);
   }else{
    norm=points=>points.map(([u,v])=>[800+(u-448)*1600/896,450+(v-448)*900/896]);
   }
   let src;
   if(draw){
    src=canvas.toDataURL('image/webp',.88);
    if(!src.startsWith('data:image/webp'))src=canvas.toDataURL('image/jpeg',.9)
   }else src=preview.src;
   return {bounds:(draw?canvas:stage).getBoundingClientRect(),upper:norm(upper),bottom:norm(bottom),src}
  },
  dispose(){controller.abort();cancelAnimationFrame(frame);release()}
 }
}
