import {planRoom,amenityAt} from './rooms.js';
import {approach} from './selection.js';
const $=id=>document.getElementById(id);
const standalone=document.documentElement.hasAttribute('data-quick');
export function chooseQuick(){
 const mode=new URLSearchParams(location.search).get('mode');
 if(standalone||mode==='quick')return true;
 try{if(mode!=='live'&&sessionStorage.getItem('pt_quick_fallback')==='1')return true}catch{}
 if(mode!=='live'&&(navigator.deviceMemory<=4||navigator.hardwareConcurrency<=4||
  navigator.connection?.saveData||matchMedia('(pointer:coarse)').matches))return true;
 try{
  const gl=document.createElement('canvas').getContext('webgl2',{failIfMajorPerformanceCaveat:mode!=='live'});
  if(!gl)return true;
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const name=ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return mode!=='live'&&/swiftshader|llvmpipe|software|intel.*(HD|UHD).*graphics|microsoft basic/i.test(String(name||''))
 }catch{return true}
}
export function switchMode(quick,floor,view,unit,room,replace=false){
 if(!quick&&!window.WebGL2RenderingContext){
  return switchMode(true,floor,view,unit,room,replace)
 }
 try{
  if(!quick)sessionStorage.removeItem('pt_quick_fallback');
 }catch{}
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
let previous,angles,feedback;
let pending=[];
function discard(){
 clearTimeout(feedback);document.body.classList.remove('preparing');
 for(const img of pending)img.removeAttribute('src');
 pending=[]
}
let serial=0,flight,resize,playTimer,auto=false,held,pan,flipDoor;
function picture(src,priority='auto'){
 const img=new Image();img.decoding='async';img.draggable=false;img.alt='';img.fetchPriority=priority;
 const ready=new Promise((ok,no)=>{img.onload=ok;img.onerror=no});
 pending.push(img);img.src=src;
 return {img,ready:ready.then(()=>img.decode?.()).then(()=>img)}
}
function mount(node){
 const prev=scene.lastElementChild;
 for(const old of [...scene.children])if(old!==prev)old.remove();
 scene.append(node);
 if(prev){
  if(!reduced.matches&&prev.animate){
   prev.style.pointerEvents='none';prev.style.zIndex=1;
   const f=prev.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(1.12)'}],{duration:410,easing:'ease-out',fill:'forwards'});
   f.onfinish=()=>prev.remove()
  }else prev.remove()
 }
}
function cube(images,mirror,keep){
 const layer=document.createElement('div'),eye=document.createElement('div');
 layer.className='cube';eye.className='eye';layer.append(eye);
 // Project each face independently. Some software renderers drop intersecting
 // planes in a preserve-3d group, even with all six textures decoded.
 eye.append(...images);
 let [yaw,pitch,zoom]=keep&&angles?angles:[0,-5,1];let frame=0;
 const draw=()=>{
  frame=0;angles=[yaw,pitch,zoom];const f=Math.max(innerHeight*.69,innerWidth*.52)*zoom;
  eye.style.perspective=f+'px';
  const pose='translateZ('+f+'px) scaleX('+mirror+') rotateX('+pitch+'deg) rotateY('+yaw+'deg) ';
  for(let i=0;i<6;i++)images[i].style.transform=pose+rotations[i]+' translateZ(-500px)'
 };
 const move=(x,y)=>{yaw+=x*mirror;pitch=Math.max(-78,Math.min(78,pitch+y));if(!frame)frame=requestAnimationFrame(draw)};
 resize=draw;pan=move;draw();
 layer.onpointerdown=e=>{stopTour();layer.setPointerCapture(e.pointerId);held=[e.clientX,e.clientY]};
 layer.onpointermove=e=>{
  if(!held||!layer.hasPointerCapture(e.pointerId))return;
  const k=54/Math.max(320,Math.min(innerWidth,innerHeight))/zoom;
  move((held[0]-e.clientX)*k,(e.clientY-held[1])*k);
  held=[e.clientX,e.clientY]
 };
 layer.onlostpointercapture=()=>held=null;
 layer.onwheel=e=>{e.preventDefault();zoom=Math.max(.78,Math.min(2.4,zoom*Math.exp(-e.deltaY*.001)));draw()};
 mount(layer)
}
function stopTour(){auto=false;clearTimeout(playTimer);$('guide').textContent='Guided tour'}
export function quickKey(k){
 if(k==='e')flipDoor?.();
 if(k==='arrowleft'||k==='a')pan?.(-6,0);
 if(k==='arrowright'||k==='d')pan?.(6,0);
 if(k==='arrowup'||k==='w')pan?.(0,5);
 if(k==='arrowdown'||k==='s')pan?.(0,-5)
}
export function quickResize(){resize?.()}
export function resetQuick(){
 ++serial;discard();previous=null;stopTour();resize=pan=held=flipDoor=null;
 flight?.remove();flight=null;scene.hidden=true;scene.replaceChildren()
}
export function runQuick({mode,floor,unit,room,rooms,roomName,go,button,title,message,levelName,liftMenu,from,play,open=false}){
 const token=++serial,valid=()=>token===serial;
 discard();
 feedback=setTimeout(()=>{if(valid())document.body.classList.add('preparing')},550);
 clearTimeout(playTimer);auto=play;resize=pan=held=flipDoor=null;
 const bar=$('toolbar'),near=$('near'),walk=mode==='walk',home=floor>0;
 const label=levelName(floor),flat=floor*100+unit;
 const add=(text,fn,style)=>button(bar,text,fn,style);
 const enter=(k,next=false,door=false)=>go('walk',floor,unit,k,{play:next,open:door});
 const current=rooms(),index=current.indexOf(room);
 const next=()=>current[(index+1)%current.length];
 const isPlan=mode==='floor'||mode==='unit';
 flight?.remove();flight=null;
 if(from==='tower'&&mode==='floor')flight=approach(floor,label,null);
 const show=()=>{
  clearTimeout(feedback);pending=[];document.body.classList.remove('preparing');
  $('hero').hidden=true;$('web').hidden=true;$('pad').hidden=true;$('film').hidden=true;
  scene.hidden=false;$('back').hidden=false;$('guide').textContent=auto?'Pause':'Guided tour';
  document.body.dataset.mode=mode;$('tags').replaceChildren();bar.replaceChildren();near.replaceChildren();
  $('notice').hidden=true;
  if(flight){const f=flight;f.reveal().finally(()=>{f.remove();if(flight===f)flight=null})}
 };
 const fail=()=>{
  if(!valid())return;
  flight?.remove();flight=null;go('tower');message('View unavailable. Check the connection and try again.',4000)
 };
 if(walk){
  const key=room+(open?'open':'');
  const faces=rotations.map((_,i)=>picture('quick/'+key+'-'+i+'.webp',i===0?'high':'auto'));
  Promise.all(faces.map(f=>f.ready)).then(images=>{
   if(!valid())return;
   show();cube(images,home&&room!=='15'&&[1,4].includes(unit)?-1:1,previous===room&&from==='walk');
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
   if(!standalone)add('Live 3D',()=>switchMode(false,floor,'walk',unit,room),'live');
   if(auto)playTimer=setTimeout(()=>enter(next(),true),5600)
  }).catch(fail)
 }else{
  const single=mode==='unit';
  const key=single?(unit===3?'three':'four'):home?(floor===1?'garden':'floor'):floor===0?'ground':'parking';
  const source=isPlan?'quick/'+key+'.webp':'views/'+(room==='Aerial'?'Approach':room==='Street'?'Arrival':'Site_plan')+'.webp';
  const {img,ready}=picture(source,'high');
  ready.then(()=>{
   if(!valid())return;
   show();const wrap=document.createElement('div');wrap.className='qStage';wrap.append(img);mount(wrap);
   if(!isPlan){
    img.className='qMap';title('Neighbourhood','Prime Tower');
    for(const k of ['Site plan','Aerial','Street'])add(k,()=>go('map',floor,unit,k),k===(room==='Aerial'||room==='Street'?room:'Site plan')?'active':'');
    if(!standalone)add('3D orbit',()=>switchMode(false,floor,'orbit'),'live');
    return
   }
   const [w,h,cx,cy]=plans[key],sx=single&&unit>=4?-1:1,sy=single&&[1,5].includes(unit)?-1:1;
   const plane=document.createElement('div');plane.className='qPlan';wrap.append(plane);plane.append(img);
   img.style.transform='scale('+sx+','+sy+')';
   resize=()=>{
    const scale=Math.min((innerWidth-(single?15:76))/w,innerHeight*.69/h);
    plane.style.width=scale*w+'px';plane.style.height=scale*h+'px'
   };resize();animate(wrap,[{transform:'scale(.91)'},{transform:'scale(1)'}],530);
   if(home&&!single){
    centers.forEach(([x,y],i)=>{
     const b=button(plane,floor*100+i+1,()=>go('unit',floor,i+1));
     b.dataset.flat=i+1;b.style.left=(.5+(x-cx)/w)*100+'%';b.style.top=(.5-(y-cy)/h)*100+'%';
     b.setAttribute('aria-label','Residence '+(floor*100+i+1))
    })
   }
   img.onclick=e=>{
    const r=plane.getBoundingClientRect(),x=cx+sx*((e.clientX-r.left)/r.width-.5)*w,y=cy+sy*(.5-(e.clientY-r.top)/r.height)*h;
    if(home&&!single){
     if(Math.abs(x)<6.7&&y<2.5)return enter('15');
     return go('unit',floor,Math.abs(x)<6.7?3:x<0?y<0?1:2:y<0?5:4)
    }
    const k=single?planRoom(unit,x,y):floor===0?amenityAt(x,y):'g04';
    if(k)enter(k)
   };
   title((single?label+' / '+(unit===3?3:4)+' BHK':home?'5 homes':label)+'  ·  360°',single?'Residence '+flat:label);
   if(home&&!single){
    for(let i=1;i<=5;i++)add(floor*100+i,()=>go('unit',floor,i));
    add('Lobby',()=>enter('15'),'bright')
   }else{
    add('Guided tour',()=>enter(current[0],true));
    add('Explore rooms',()=>enter(current[0]),'bright');
    if(!standalone)add('Live 3D',()=>switchMode(false,floor,single?'unit':'floor',unit),'live')
   }
   if(single)message('Tap a room for a 360° view',2200)
  }).catch(fail)
 }
}
export function tourActive(){return auto}
export {stopTour,standalone};


