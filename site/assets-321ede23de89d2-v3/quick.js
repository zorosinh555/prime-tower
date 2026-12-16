import {createOrbit} from './orbit.js';
import {planRoom,amenityAt} from './rooms.js';
import {approach} from './selection.js';
import {LoadMeter} from './progress.js';

const $=id=>document.getElementById(id);
const standalone=document.documentElement.hasAttribute('data-quick');
const constrained=/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)||
 navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform)||
 navigator.deviceMemory<=4||navigator.hardwareConcurrency<=4||
 navigator.connection?.saveData||matchMedia('(pointer:coarse)').matches;
let canLive=false;
export function chooseQuick(){
 if(standalone)return true;
 const req=new URLSearchParams(location.search).get('mode');
 try{
  const gl=document.createElement('canvas').getContext('webgl2');
  if(!gl)return true;
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const name=(ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))||'';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  canLive=!/swiftshader|llvmpipe|software|microsoft basic/i.test(name);
  if(!canLive)return true;
  if(req==='live')return false;
  if(req==='quick')return true;
  return constrained
 }catch{return true}
}
export function switchMode(quick,floor,view,unit,room,replace=false){
 if(!quick&&!window.WebGL2RenderingContext){
  const notice=$('notice');notice.hidden=false;notice.textContent='WebGL 2 unavailable. Using Light 360°.';setTimeout(()=>notice.hidden=true,3400);return
 }
 const u=new URL(location.href);u.hash='';u.searchParams.set('mode',quick?'quick':'live');
 u.searchParams.set('floor',floor);
 if(view)u.searchParams.set('view',view);else u.searchParams.delete('view');
 if(unit!=null)u.searchParams.set('unit',unit);else u.searchParams.delete('unit');
 if(room)u.searchParams.set('room',room);else u.searchParams.delete('room');
 if(replace)location.replace(u);else location.assign(u)
}
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const animate=(el,keys,ms)=>{if(!reduced.matches&&el.animate)el.animate(keys,{duration:ms,easing:'cubic-bezier(.22,.55,.2,1)'})};
const plans={floor:[48,31,0,.5],garden:[54,34,0,0],four:[17,14,-14.38,6.35],three:[15,13,0,7.45],ground:[53,49,0,4.6],parking:[72,46,10,1.6]};
const centers=[[-14.38,-6.35],[-14.38,6.35],[0,8.1],[14.38,6.35],[14.38,-6.35]];
const rotations=['','rotateY(-90deg)','rotateY(180deg)','rotateY(90deg)','rotateX(-90deg)','rotateX(90deg)'];
const scene=$('quick');
let previous,angles,feedback,orbit,cursorMode=true;
export function setQuickCursorLook(v){cursorMode=v}

function warmRoom(key,token){
 if(navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType))return;
 setTimeout(async()=>{
  if(token!==serial)return;
  for(const i of [0,1,3]){
   if(token!==serial)return;
   try{await (await fetch('quick/'+key+'-'+i+'.webp',{priority:'low'})).blob()}catch{return}
  }
 },520)
}
let pending=[];
function discard(){
 clearTimeout(feedback);document.body.classList.remove('preparing');
 for(const img of pending)img.removeAttribute('src');
 pending=[]
}
let serial=0,flight,resize,playTimer,auto=false,held,pan,flipDoor,cleanupCube;
function picture(src,priority='auto',onLoad){
 const img=new Image();img.decoding='async';img.draggable=false;img.alt='';img.fetchPriority=priority;
 const ready=new Promise((ok,no)=>{img.onload=ok;img.onerror=no});
 pending.push(img);img.src=src;
 return {img,ready:ready.then(()=>img.decode?.()).then(()=>{onLoad?.();return img})}
}
function mount(node){
 const prev=scene.lastElementChild;
 for(const old of [...scene.children])if(old!==prev)old.remove();
 scene.append(node);
 if(prev){
  if(!reduced.matches&&prev.animate){
   prev.style.pointerEvents='none';prev.style.zIndex=1;
   const f=prev.animate(prev.classList.contains('qStage')?[{opacity:1},{opacity:0}]:[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(1.09)'}],{duration:410,easing:'ease-out',fill:'forwards'});
   f.onfinish=()=>prev.remove()
  }else prev.remove()
 }
}

// WebGL2 skybox cubemap renderer: eliminates CSS 3D image blur & border seams on mobile.
const CUBE_VERT=`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec2 uv;
uniform float cy,sy,cp,sp,mirror;
uniform vec2 lens;
out vec2 vUv;
void main(){
 vUv=uv;
 float x1=pos.x*cy+pos.z*sy;
 float z1=-pos.x*sy+pos.z*cy;
 float y1=pos.y;
 float y2=y1*cp-z1*sp;
 float z2=y1*sp+z1*cp;
 float x3=x1*mirror;
 gl_Position=vec4(x3*lens.x,-y2*lens.y,-z2*1.020202-.20202,-z2);
}`;
const CUBE_FRAG=`#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D tex;
out vec4 outColor;
void main(){outColor=texture(tex,vUv);}`;
const CUBE_QUADS=[
 [-1,-1,-1,0,0, 1,-1,-1,1,0, 1,1,-1,1,1, -1,-1,-1,0,0, 1,1,-1,1,1, -1,1,-1,0,1],
 [1,-1,-1,0,0, 1,-1,1,1,0, 1,1,1,1,1, 1,-1,-1,0,0, 1,1,1,1,1, 1,1,-1,0,1],
 [1,-1,1,0,0, -1,-1,1,1,0, -1,1,1,1,1, 1,-1,1,0,0, -1,1,1,1,1, 1,1,1,0,1],
 [-1,-1,1,0,0, -1,-1,-1,1,0, -1,1,-1,1,1, -1,-1,1,0,0, -1,1,-1,1,1, -1,1,1,0,1],
 [-1,-1,1,0,0, 1,-1,1,1,0, 1,-1,-1,1,1, -1,-1,1,0,0, 1,-1,-1,1,1, -1,-1,-1,0,1],
 [-1,1,-1,0,0, 1,1,-1,1,0, 1,1,1,1,1, -1,1,-1,0,0, 1,1,1,1,1, -1,1,1,0,1]
];

function createGlCube(images,mirror){
 const canvas=document.createElement('canvas');
 canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block';
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'default'});
 if(!gl)return null;
 const prog=gl.createProgram();
 for(const [t,src] of [[gl.VERTEX_SHADER,CUBE_VERT],[gl.FRAGMENT_SHADER,CUBE_FRAG]]){
  const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);gl.attachShader(prog,s);gl.deleteShader(s)
 }
 gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return null;
 gl.useProgram(prog);
 const flat=new Float32Array(CUBE_QUADS.flat());
 const vbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
 gl.bufferData(gl.ARRAY_BUFFER,flat,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
 gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
 const anisoExt=gl.getExtension('EXT_texture_filter_anisotropic');
 const maxAniso=anisoExt?Math.min(8,gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1;
 const textures=images.map(img=>{
  const tx=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tx);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  if(anisoExt&&maxAniso>1)gl.texParameterf(gl.TEXTURE_2D,anisoExt.TEXTURE_MAX_ANISOTROPY_EXT,maxAniso);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  gl.generateMipmap(gl.TEXTURE_2D);
  return tx
 });
 const loc=n=>gl.getUniformLocation(prog,n);
 const uCy=loc('cy'),uSy=loc('sy'),uCp=loc('cp'),uSp=loc('sp'),uMir=loc('mirror'),uLens=loc('lens'),uTex=loc('tex');
 gl.uniform1i(uTex,0);
 return {
  canvas,
  resize(){
   const dpr=Math.min(2.25,Math.max(1,devicePixelRatio||1));
   canvas.width=Math.max(2,Math.round(innerWidth*dpr));
   canvas.height=Math.max(2,Math.round(innerHeight*dpr));
  },
  draw(yaw,pitch,zoom){
   const w=canvas.width,h=canvas.height;
   if(!w||!h)return;
   gl.viewport(0,0,w,h);
   const f=Math.max(innerHeight*.69,innerWidth*.52)*zoom;
   const rY=yaw*Math.PI/180,rP=pitch*Math.PI/180;
   gl.uniform1f(uCy,Math.cos(rY));gl.uniform1f(uSy,Math.sin(rY));
   gl.uniform1f(uCp,Math.cos(rP));gl.uniform1f(uSp,Math.sin(rP));
   gl.uniform1f(uMir,mirror);
   gl.uniform2f(uLens,f/(innerWidth*.5),f/(innerHeight*.5));
   for(let i=0;i<6;i++){
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,textures[i]);
    gl.drawArrays(gl.TRIANGLES,i*6,6)
   }
  },
  dispose(){
   for(const tx of textures)gl.deleteTexture(tx);
   gl.deleteBuffer(vbo);gl.deleteProgram(prog);
   gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
 }
}

function cube(images,mirror,keep,landing){
 cleanupCube?.();cleanupCube=null;
 const layer=document.createElement('div');
 layer.className='cube';
 const glBox=createGlCube(images,mirror);
 let eye;
 if(glBox){
  layer.append(glBox.canvas);glBox.resize();
 }else{
  eye=document.createElement('div');eye.className='eye';layer.append(eye);eye.append(...images);
 }
 let [yaw,pitch,zoom]=keep&&angles?angles:[0,-5,1];
 let velYaw=0,velPitch=0,targetZoom=zoom,frame=0,lastT=performance.now();
 let cursorNX=0,cursorNY=0,cursorActive=false,lastCursor=null;
 const started=performance.now();
 let settling=landing&&!keep&&!reduced.matches;
 const draw=(now=performance.now())=>{
  frame=0;
  const dt=Math.min(0.05,(now-lastT)/1000);lastT=now;
  let running=false;
  if(settling){
   if(!layer.isConnected){cleanupCube?.();return}
   const t=Math.min(1,(now-started)/750),remaining=Math.pow(1-t,3);
   pitch=-5-25*remaining;zoom=1-.17*remaining;targetZoom=zoom;yaw=5*remaining;
   if(t<1)running=true;else settling=false
  }else{
   if(Math.abs(velYaw)>0.02||Math.abs(velPitch)>0.02){
    yaw+=velYaw*dt*mirror;pitch=Math.max(-78,Math.min(78,pitch+velPitch*dt));
    const damp=Math.exp(-dt*7.5);velYaw*=damp;velPitch*=damp;running=true
   }else{velYaw=velPitch=0}
   if(cursorMode&&cursorActive&&!held){
    if(Math.abs(cursorNX)>0.20){
     const s=(Math.abs(cursorNX)-0.20)/0.80;
     yaw+=Math.sign(cursorNX)*Math.pow(s,1.4)*62*dt*mirror;running=true
    }
    if(Math.abs(cursorNY)>0.34){
     const sy=(Math.abs(cursorNY)-0.34)/0.66;
     pitch=Math.max(-78,Math.min(78,pitch-Math.sign(cursorNY)*Math.pow(sy,1.4)*30*dt));running=true
    }
   }
   if(Math.abs(targetZoom-zoom)>0.0005){
    zoom+=(targetZoom-zoom)*Math.min(1,dt*14);running=true
   }else zoom=targetZoom;
  }
  angles=[yaw,pitch,zoom];
  if(glBox){glBox.draw(yaw,pitch,zoom)}
  else{
   const f=Math.max(innerHeight*.69,innerWidth*.52)*zoom;
   eye.style.perspective=f+'px';
   const pose='translateZ('+f+'px) scaleX('+mirror+') rotateX('+pitch+'deg) rotateY('+yaw+'deg) ';
   for(let i=0;i<6;i++)images[i].style.transform=pose+rotations[i]+' translateZ(-500px)'
  }
  if(running)schedule();
 };
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw)};
 const move=(x,y)=>{settling=false;yaw+=x*mirror;pitch=Math.max(-78,Math.min(78,pitch+y));schedule()};
 resize=()=>{glBox?.resize();schedule()};pan=move;mount(layer);draw();
 let lastMoveT=performance.now();
 layer.onpointerdown=e=>{
  settling=false;stopTour();velYaw=velPitch=0;
  layer.setPointerCapture(e.pointerId);held=[e.clientX,e.clientY,e.pointerType];lastMoveT=performance.now()
 };
 layer.onpointermove=e=>{
  if(held&&layer.hasPointerCapture(e.pointerId)){
   const now=performance.now(),dt=Math.max(0.008,(now-lastMoveT)/1000);lastMoveT=now;
   const k=54/Math.max(320,Math.min(innerWidth,innerHeight))/zoom;
   const dx=e.clientX-held[0],dy=e.clientY-held[1];
   // On PC mouse, moving right turns right & up looks up; on touch, finger pulls naturally.
   const isMouse=e.pointerType==='mouse';
   const ax=(isMouse?dx:-dx)*k,ay=(isMouse?-dy:dy)*k;
   move(ax,ay);
   velYaw=Math.max(-180,Math.min(180,ax/dt/mirror));
   velPitch=Math.max(-120,Math.min(120,ay/dt));
   held=[e.clientX,e.clientY,e.pointerType];
   return
  }
  if(e.pointerType==='mouse'&&cursorMode){
   settling=false;stopTour();
   cursorNX=(e.clientX/innerWidth-.5)*2;cursorNY=(e.clientY/innerHeight-.5)*2;
   cursorActive=true;
   if(lastCursor){
    const k=42/Math.max(320,Math.min(innerWidth,innerHeight))/zoom;
    move((e.clientX-lastCursor[0])*k,(lastCursor[1]-e.clientY)*k);
   }
   lastCursor=[e.clientX,e.clientY];
   schedule()
  }
 };
 layer.onpointerleave=()=>{cursorActive=false;lastCursor=null};
 layer.onlostpointercapture=()=>held=null;
 layer.onwheel=e=>{settling=false;e.preventDefault();targetZoom=Math.max(.78,Math.min(2.4,targetZoom*Math.exp(-e.deltaY*.0012)));schedule()};
 cleanupCube=()=>{cancelAnimationFrame(frame);glBox?.dispose()}
}
function stopTour(){auto=false;clearTimeout(playTimer);$('guide').textContent='Guided tour'}
export function quickKey(k){
 if(k==='e')flipDoor?.();
 if(k==='arrowleft'||k==='a')pan?.(-6,0);
 if(k==='arrowright'||k==='d')pan?.(6,0);
 if(k==='arrowup'||k==='w')pan?.(0,5);
 if(k==='arrowdown'||k==='s')pan?.(0,-5)
}
export const orbitView=()=>orbit;
export function quickResize(){resize?.()}
export function resetQuick(){
 ++serial;cleanupCube?.();cleanupCube=null;orbit?.dispose();orbit=null;discard();previous=null;stopTour();resize=pan=held=flipDoor=null;
 flight?.remove();flight=null;scene.hidden=true;scene.replaceChildren()
}
export function runQuick({mode,floor,unit,room,rooms,roomName,go,button,title,message,levelName,liftMenu,from,select,pick,selected,focus,play,open=false}){
 const token=++serial,valid=()=>token===serial;
 discard();
 feedback=setTimeout(()=>{if(valid())document.body.classList.add('preparing')},550);
 clearTimeout(playTimer);auto=play;resize=pan=held=flipDoor=null;
 const bar=$('toolbar'),near=$('near'),walk=mode==='walk',home=floor>0;
 const label=levelName(floor),flat=floor*100+unit;
 const add=(text,fn,style)=>button(bar,text,fn,style);
 const enter=(k,next=false,door=false,point)=>go('walk',floor,unit,k,{play:next,open:door,...point});
 const current=rooms(),index=current.indexOf(room);
 const next=()=>current[(index+1)%current.length];
 const isPlan=mode==='floor'||mode==='unit';
 flight?.remove();flight=null;
 if((from==='tower'&&$('render').currentSrc||from==='orbit'&&orbit)&&mode==='floor')flight=approach(floor,label,orbit);
 orbit?.dispose();orbit=null;
 const show=()=>{
  clearTimeout(feedback);pending=[];document.body.classList.remove('preparing');
  $('hero').hidden=true;$('web').hidden=true;$('joystick').hidden=true;$('film').hidden=true;
  scene.hidden=false;$('back').hidden=false;$('guide').textContent=auto?'Pause':'Guided tour';
  document.body.dataset.mode=mode;$('tags').replaceChildren();bar.replaceChildren();near.replaceChildren();
  $('notice').hidden=true;
  if(flight){const f=flight;f.reveal().finally(()=>{f.remove();if(flight===f)flight=null})}
 };
 const fail=()=>{
  if(!valid())return;
  flight?.remove();flight=null;go('tower');message('View unavailable. Check the connection and try again.',4000)
 };
 if(mode==='orbit'){
  picture('orbit/turn0.webp','high').ready.then(img=>{
   if(!valid())return;
   show();orbit=createOrbit(img,select,pick);mount(orbit.node);
   resize=orbit.resize;pan=orbit.pan;orbit.begin();select(floor);
   title('Exterior · 360°','Prime Tower');
   add('Street view',()=>go('tower'));add('Site map',()=>go('map',selected()));
   if(canLive)add('Full scene',()=>go('orbit',selected(),unit,room,{full:true}));
   add('Choose floor',()=>pick(selected()),'bright')
  }).catch(fail);
  return
 }
 if(walk){
  const landing=from==='unit'||from==='floor';
  let descent=Promise.resolve();
  const old=scene.lastElementChild?.querySelector('.qPlan');
  if(old&&landing&&!reduced.matches&&old.animate){
   const r=old.getBoundingClientRect(),x=(focus?.x??r.left+r.width/2)-r.left,y=(focus?.y??r.top+r.height/2)-r.top;
   const dx=innerWidth/2-r.left-x,dy=innerHeight/2-r.top-y;
   old.style.transformOrigin=x+'px '+y+'px';
   for(const label of old.querySelectorAll('button'))label.hidden=true;
   old.animate([{transform:'translate(-50%,-50%)'},
    {transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px)) perspective(1050px) rotateX(19deg) scale(2.95)'}],
    {duration:930,easing:'cubic-bezier(.45,.01,.12,1)',fill:'forwards'});
   descent=new Promise(done=>setTimeout(done,570))
  }
  const key=room+(open?'open':'');
  const meter=new LoadMeter('Loading 360° room','pill');
  const ticks=rotations.map((_,i)=>meter.track('face'+i,1,'Loading 360° room'));
  const faces=rotations.map((_,i)=>picture('quick/'+key+'-'+i+'.webp',i===0?'high':'auto',()=>ticks[i](1)));
  Promise.all([Promise.all(faces.map(f=>f.ready)),descent]).then(([images])=>{
   meter.finish('Room ready');
   if(!valid())return;
   show();cube(images,home&&room!=='15'&&[1,4].includes(unit)?-1:1,previous===room&&from==='walk',landing);
   previous=room;
   title((home?label+' / '+flat:label)+'  ·  360°',roomName(room));
   add('Lift',liftMenu);add('←',()=>enter(current[(index+current.length-1)%current.length])).ariaLabel='Previous room';
   for(const k of current)add(roomName(k),()=>enter(k),room===k?'active':'').dataset.room=k;
   add('→',()=>enter(next())).ariaLabel='Next room';
   bar.querySelector('.active')?.scrollIntoView({block:'nearest',inline:'center'});
   if(['10','skyDeck'].includes(room)){
    flipDoor=()=>enter(room,false,!open);
    button(near,open?'Close balcony':'Open balcony',flipDoor)
   }
   if(canLive)add('Live 3D',()=>switchMode(false,floor,'walk',unit,room),'live');
   if(auto)playTimer=setTimeout(()=>enter(next(),true),5600)
  }).catch(()=>{meter.finish();fail()})
 }else{
  const single=mode==='unit';
  const key=single?(unit===3?'three':'four'):home?(floor===1?'garden':'floor'):floor===0?'ground':'parking';
  const south=single&&[1,5].includes(unit);
  const angled='orbit/angled-'+(south?'southFlat':key)+'.webp';
  const source=isPlan?angled:'views/'+(room==='Aerial'?'Approach':room==='Street'?'Arrival':'Site_plan')+'.webp';
  const {img,ready}=picture(source,'high');
  ready.then(()=>{
   if(!valid())return;
   show();const wrap=document.createElement('div');wrap.className='qStage';wrap.append(img);mount(wrap);
   if(!isPlan){
    img.className='qMap';title('Neighbourhood','Prime Tower');
    for(const k of ['Site plan','Aerial','Street'])add(k,()=>go('map',floor,unit,k),k===(room==='Aerial'||room==='Street'?room:'Site plan')?'active':'');
    add('3D orbit',()=>go('orbit',floor),'live');
    return
   }
   if(home){
    wrap.classList.add('residential');
    const info=document.createElement('aside');info.className='residence-details';
    const heading=document.createElement('small');heading.textContent=single?label:'Prime Tower';
    const name=document.createElement('h2');name.textContent=single?'Residence '+flat:label;
    const detail=document.createElement('p');detail.textContent=single?(unit===3?'3':'4')+' BHK':'5 residences · 3 & 4 BHK';
    info.append(heading,name,detail);
    if(single){
     const k=unit===3?['11','20','12','skyDeck']:['04','08','06','10'];
     for(const id of k)button(info,roomName(id)+'  ↗',()=>enter(id))
    }else{
     for(let j=1;j<=5;j++)button(info,(floor*100+j)+'   ·   '+(j===3?3:4)+' BHK   ↗',()=>go('unit',floor,j))
    }
    wrap.append(info)
   }
   const [w,h,cx,cy]=plans[key],sx=single&&unit>=4?-1:1,sy=south?-1:1;
   let overhead=false,vertical=88/Math.hypot(76,88);
   const view=add('Top view',async()=>{
    const src=overhead?angled:'quick/'+key+'.webp';
    view.disabled=true;
    try{
     const image=picture(src,'high');await image.ready;
     if(!valid())return;
     pending=[];overhead=!overhead;vertical=overhead?1:88/Math.hypot(76,88);
     img.src=src;img.style.transform='scale('+sx+','+(overhead?sy:1)+')';
     view.textContent=overhead?'3D view':'Top view';
     plane.querySelectorAll('[data-flat]').forEach(b=>{b.style.top=(.5-(centers[b.dataset.flat-1][1]-cy)*vertical/h)*100+'%'});
     animate(plane,[{opacity:.65},{opacity:1}],350)
    }catch{if(valid())message('Check your connection to switch views')}
    finally{view.disabled=false}
   });
   const plane=document.createElement('div');plane.className='qPlan';wrap.append(plane);plane.append(img);
   img.style.transform='scale('+sx+',1)';
   resize=()=>{
    const scale=Math.min((innerWidth-(single?15:76)-(innerWidth>1050&&innerHeight>=610&&home?Math.max(370,innerWidth*.32):0))/w,innerHeight*.69/h);
    plane.style.width=scale*w+'px';plane.style.height=scale*h+'px'
   };resize();
   if(!reduced.matches&&plane.animate){
    const reveal=!!flight;
    plane.animate([{transform:'translate(-50%,-50%) perspective(1400px) rotateX('+(reveal?65:20)+'deg) rotateZ(-7deg) scale('+(reveal ? .78 : .89)+')'},
     {transform:'translate(-50%,-50%) perspective(1400px) rotateX(0deg) rotateZ(0deg) scale(1)'}],
     {delay:reveal?960:0,duration:reveal?930:690,fill:'backwards',easing:'cubic-bezier(.2,.63,.19,1)'})
   }
   if(home&&!single){
    centers.forEach(([x,y],i)=>{
     const b=button(plane,floor*100+i+1,()=>go('unit',floor,i+1));
     b.dataset.flat=i+1;b.style.left=(.5+(x-cx)/w)*100+'%';b.style.top=(.5-(y-cy)*vertical/h)*100+'%';
     b.setAttribute('aria-label','Residence '+(floor*100+i+1))
    })
   }
   img.onclick=e=>{
    const r=plane.getBoundingClientRect(),x=cx+sx*((e.clientX-r.left)/r.width-.5)*w,y=cy+(overhead?1:sy)*(.5-(e.clientY-r.top)/r.height)*h/vertical;
    const point={x:e.clientX,y:e.clientY};
    if(home&&!single){
     if(Math.abs(x)<6.7&&y<2.5)return enter('15',false,false,point);
     return go('unit',floor,Math.abs(x)<6.7?3:x<0?y<0?1:2:y<0?5:4)
    }
    const k=single?planRoom(unit,x,y):floor===0?amenityAt(x,y):'g04';
    if(k)enter(k,false,false,point)
   };
   title((single?label+' / '+(unit===3?3:4)+' BHK':home?'5 homes':label)+'  ·  360°',single?'Residence '+flat:label);
   if(home&&!single){
    for(let i=1;i<=5;i++)add(floor*100+i,()=>go('unit',floor,i));
    add('Lobby',()=>enter('15'),'bright');
    if(canLive)add('Live 3D',()=>switchMode(false,floor,'floor',unit),'live')
   }else{
    add('Guided tour',()=>enter(current[0],true));
    add('Explore rooms',()=>enter(current[0]),'bright');
    if(canLive)add('Live 3D',()=>switchMode(false,floor,single?'unit':'floor',unit),'live')
   }
   if(single)warmRoom(current[0],token);
   if(single&&innerWidth<1000)message('Tap a room to enter',2200)
  }).catch(fail)
 }
}
export function tourActive(){return auto}
export {stopTour,standalone};
