import {orbitView,chooseQuick,runQuick,quickResize,quickKey,resetQuick,switchMode,stopTour,tourActive,standalone,setQuickCursorLook} from './quick.js';
import {isIOS,isLowMemory} from './mobile.js';
import {LoadMeter} from './progress.js';
import {createTutorial} from './tutorial.js';

const CRASH_KEY='prime_live_crash_guard';
let quick=chooseQuick();
const lowMem=isLowMemory();
if(!quick&&(isIOS||lowMem)){
 try{
  if(sessionStorage.getItem(CRASH_KEY)==='1'){
   sessionStorage.removeItem(CRASH_KEY);
   quick=true;
   setTimeout(()=>message?.('Switched to fast 360° mode for smooth performance',3600),400);
  }
 }catch{}
}
let compact=false;
document.body.dataset.engine=quick?'quick':'live';
import {RoomMotion,extra,canClose} from './rooms.js';
import {approach} from './selection.js';
let Panorama;
let panorama,filmPose,returnPose;
async function ensureViewer(){
 const {Viewer}=await import('./scene.js');
 return viewer??=new Viewer(web,()=>dirty=true)
}
const $=id=>document.getElementById(id),web=$('web'),hero=$('hero'),rail=$('rail'),tags=$('tags'),bar=$('toolbar'),veil=$('veil');
const joystick=$('joystick'),joyKnob=$('joy-knob');
const levels=Array.from({length:16},(_,i)=>14-i),fmt=n=>n<0?'B1':n===0?'G':String(n).padStart(2,'0');
const levelName=n=>n===0?'Ground floor':n===-1?'Basement':'Floor '+fmt(n);
const shots=[['Arrival','Street',-49,108,13,25.7,.075],['Elevation','Front',0,111,19,25,.045],['court','Skyline',63,95,29,24,-.012]];
const names={'04':'Living room','05':'Dining','06':'Main suite','07':'Bedroom','08':'Kitchen','09':'Lounge','10':'Balcony','11':'Living room','12':'Main suite','13':'Dining','15':'Lift lobby','17':'Media wall','18':'Bathroom','19':'Lounge','20':'Kitchen',entry:'Entrance',central:'Entrance',gStair:'Stairs',gRear:'Rear access',gPlay:'Play room',gGames:'Indoor games',gYoga:'Yoga',gRead:'Reading',gOffice:'Office',gService:'Service',gStore:'Shop 01',g03:'Arcade',g05:'Banquet',g10:'Lobby',g11:'Gym',g12:'Shops',g04:'Parking',g14:'Driveway'};
let mode='tower',floor=7,unit=2,room='04',angle=0,viewer,dirty=true,selection=7,loading=false,drag,keys={},timer,autoplay=false,filmList,index=0,prior,noticeTimer,near,topView=false;
const motion=new RoomMotion(web);
const query=new URLSearchParams(location.search);
if(query.has('floor')&&levels.includes(Number(query.get('floor'))))selection=Number(query.get('floor'));
const roomName=n=>names[n]??extra[n]?.[0]??'Room';
let arriving=false,afterArrival;
let turnX=0,turnY=0;
const isMouseDevice=!matchMedia('(pointer:coarse)').matches;
let cursorLook=isMouseDevice,cursorNX=0,cursorNY=0,cursorActive=false,lastMouse=null;
const joy={id:null,x:0,y:0,active:false};

const tutorial=createTutorial({getMode:()=>mode});

function resetLook(){
 turnX=turnY=0;drag=null;cursorActive=false;lastMouse=null;
 joy.id=null;joy.x=0;joy.y=0;joy.active=false;
 if(joyKnob)joyKnob.style.transform='';
 joystick?.classList.remove('active')
}
function turn(dt){
 if(!turnX&&!turnY)return;
 const k=motion.reduced.matches?1:Math.min(1-Math.exp(-dt*55),.14/Math.max(Math.abs(turnX),Math.abs(turnY)));
 const x=Math.abs(turnX)<.0003?turnX:turnX*k,y=Math.abs(turnY)<.0003?turnY:turnY*k;
 turnX-=x;turnY-=y;viewer.yaw+=x;
 viewer.pitch=Math.max(-1.45,Math.min(1.45,viewer.pitch+y));viewer.look()
}
function button(el,label,cb,cls=''){
 const b=document.createElement('button');b.textContent=label;b.className=cls;b.onclick=e=>{
  if(arriving){
   afterArrival=()=>{if(b.isConnected)cb(e)};
   return
  }
  return cb(e)
 };el.append(b);return b
}
function message(msg,ms=3900){
 clearTimeout(noticeTimer);$('notice').textContent=msg;$('notice').hidden=false;noticeTimer=setTimeout(()=>$('notice').hidden=true,ms)
}
function title(label,sub){
 const c=$('caption');c.hidden=false;c.firstElementChild.textContent=label;c.lastElementChild.textContent=sub
}
function select(n){
 selection=n;
 for(const el of document.querySelectorAll('[data-floor]'))el.classList.toggle('active',Number(el.dataset.floor)===n);
 $('explore').firstElementChild.textContent=n>0?'Explore floor '+fmt(n):n===0?'Explore ground floor':'Explore parking';
 if(mode==='orbit'&&!quick&&!compact)viewer?.selectBand(n)
}
function pick(n){if(loading)return;if(mode==='tower'||mode==='orbit')select(n);go('floor',n)}
for(const f of levels){
 const b=button(rail,fmt(f),()=>pick(f));b.dataset.floor=f;b.title=levelName(f);
 b.onmouseenter=b.onfocus=()=>{if(['tower','orbit'].includes(mode))select(f)}
}
function project(){
 const [file,,x,y,z,lens,shift]=shots[angle],d=Math.hypot(x,y),f=1600*lens/36;
 if(!firstPaint||!['orbit','unit','map','walk'].includes(query.get('view')))$('render').src='views/'+file+'.webp';
 const point=(a,b,h)=>{
  const depth=d-(x*a+y*b)/d;
  return [800+f*(-y*a+x*b)/d/depth,450+shift*1600-f*(h-z)/depth].join(',')
 };
 const s=$('bands');s.replaceChildren();
 for(let i=0;i<=14;i++){
  let h=i===0?.04:3.88+3.355*(i-1),t=i===0?3.88:h+3.355;
  let edge=[[22,12.65],[-22,12.65]];
  if(x<0)edge.push([-22,-12.65]);if(x>0)edge.unshift([22,-12.65]);
  const p=document.createElementNS('http://www.w3.org/2000/svg','path');
  p.setAttribute('d','M'+[...edge.map(([a,b])=>point(a,b,h)),...edge.reverse().map(([a,b])=>point(a,b,t))].join('L')+'Z');
  p.dataset.floor=i;p.onpointerenter=()=>select(i);p.onclick=()=>pick(i);s.append(p)
 }
 select(selection)
}
function wheel(e){
 if(!['tower','orbit'].includes(mode)||loading)return;
 e.preventDefault();select(Math.min(14,Math.max(-1,selection-Math.sign(e.deltaY))))
}
hero.addEventListener('wheel',wheel,{passive:false});rail.addEventListener('wheel',wheel,{passive:false});
function rooms(){return floor<0?['g04','g14']:floor===0?['g10','gStair','g03','g05','gRear','gPlay','gGames','gYoga','g11','gRead','gOffice','gService','g12','gStore',...(room.startsWith('store')?[room]:[])]:unit===3?['11','central','19','13','20','12','bedEast','bedGarden','skyDeck','bathNorth','bathWest','bathSouth','pantry','15']:['04','17','09','entry','05','08','06','07','bedWest','bedSouth','10','18','bathTwo','bathThree','wash','utility','15']}

function toggleCursorLook(btn){
 cursorLook=!cursorLook;
 setQuickCursorLook(cursorLook);
 if(panorama)panorama.cursorMode=cursorLook;
 if(!cursorLook){cursorActive=false;lastMouse=null}
 if(btn)btn.classList.toggle('active',cursorLook);
 message(cursorLook?'Cursor look ON — move cursor to look around':'Cursor look paused — drag to look around',2200);
}

function updateUI(){
 if(mode!=='film')panorama?.hide();document.body.dataset.mode=mode;hero.hidden=mode!=='tower';$('film').hidden=mode!=='film';web.hidden=mode==='tower'||mode==='film';
 $('back').hidden=mode==='tower';$('guide').hidden=mode==='film';$('caption').hidden=true;
 joystick.hidden=mode!=='walk';$('notice').hidden=true;keys={};topView=false;
 tags.replaceChildren();bar.replaceChildren();$('near').replaceChildren();near=null;
 select(mode==='tower'?selection:floor);
 const add=(t,cb,cls)=>button(bar,t,cb,cls);
 const flat=floor*100+unit;
 if(mode==='tower'){
  project();$('hint').textContent='Hover or scroll, then select a floor';
  shots.forEach((s,i)=>add(s[1],()=>{angle=i;updateUI()},i===angle?'active':''));
  if(quick)add('3D orbit',()=>go('orbit',selection),'live');
  else{add('3D orbit',()=>go('orbit',selection),'live');if(!standalone)add('Light 360°',()=>switchMode(true,selection),'live')}
  add('Site map',()=>go('map',selection),'bright');
 }else if(mode==='map'){
  title('Neighbourhood','Prime Tower');
  for(const [key,label] of [['plan','Site plan'],['high','Aerial'],['meadow','Meadow']]){
   const b=add(label,()=>{viewer.frameMap(key);bar.querySelectorAll('.active').forEach(el=>el.classList.remove('active'));b.classList.add('active')},key==='plan'?'active':'');
  }
  add('3D orbit',()=>go('orbit',selection),'bright');
  message(innerWidth<700?'Pinch to zoom · Pan with two fingers':'Scroll to zoom · Drag to tilt · Right-drag to pan')
 }else if(mode==='orbit'){
  title('Exterior · 360°','Prime Tower');add('Street view',()=>go('tower'));add('Site map',()=>go('map',selection));add('Choose floor',()=>pick(selection),'bright');
  message('Drag to orbit · Scroll to zoom · Click a level to enter')
 }else if(mode==='floor'||mode==='unit'){
  const single=mode==='unit';
  title(single?levelName(floor)+'  /  '+(unit===3?'3':'4')+' BHK':floor<0?'70 parking bays':floor===0?'Retail & amenities':floor===1?'5 homes · Private terraces':'5 homes · 3 & 4 BHK',single?'Residence '+flat:levelName(floor));
  if(!single&&floor>0){
   for(let i=1;i<=5;i++){
    const b=button(tags,floor*100+i,()=>go('unit',floor,i));b.dataset.flat=i;
    const span=document.createElement('span');span.textContent=i===3?'3 BHK':'4 BHK';b.append(span)
   }
   message('Select a home · Drag to rotate · Scroll to zoom')
  }
  const toggle=add('Top view',()=>{
   if(loading)return;
   topView=!topView;const c=viewer.camera.position.clone().set(0,.57,4.5);
   if(floor<=0)c.set(8,1,floor? -3.4:0);
   if(single&&floor===1&&[1,5].includes(unit)){c.copy(viewer.center(unit));c.x+=Math.sign(-c.x)*1.8}
   else if(single)c.copy(viewer.center(unit));
   viewer.frame(c,floor<=0?77:single?floor===1&&unit!==3?21:17:46,floor<=0?45:single?14:28,topView);toggle.textContent=topView?'3D view':'Top view'
  });
  if(floor>=0){
   const all=add('Open doors',()=>{
    if(loading)return;
    const open=viewer.doors.some(d=>!d.open);
    for(const d of viewer.doors)d.open=open;
    all.textContent=open?'Close doors':'Open doors';dirty=true
   })
  }
  if(!single&&floor>0){
   const stack=add(viewer.isolated?'Building':'Isolate',async()=>{
    if(loading)return;
    if(viewer.isolated){
     loading=true;const m=new LoadMeter('Loading full building','veil');
     try{await viewer.load('homes',true,m);viewer.showStack(true);stack.textContent='Isolate'}
     finally{m.finish('Ready');loading=false}
    }else{viewer.showStack(false);stack.textContent='Building'}
   })
  }
  if(single){
   message('Tap a room to walk inside',2600);
   add('Tour',()=>film(false))
  }
  if(!single&&floor===0)message('Tap a facility to walk inside',2600);
  if(!single&&floor>0)add('Lobby',()=>go('walk',floor,unit,'15'),'bright');
  else add('Walk inside',()=>go('walk',floor,unit,rooms()[0]),'bright')
 }else if(mode==='walk'){
  title(floor>0?levelName(floor)+'  /  '+flat:levelName(floor),roomName(room));
  const current=rooms();
  add('Lift',()=>liftMenu());
  if(isMouseDevice){const cb=add('Cursor look',()=>toggleCursorLook(cb),cursorLook?'active':'');cb.dataset.cursor='1';cb.title='Toggle cursor-follow look (C)'}
  add('←',()=>gotoRoom(current[(current.indexOf(room)-1+current.length)%current.length])).ariaLabel='Previous room';
  for(const n of current)add(roomName(n),()=>gotoRoom(n),room===n?'active':'').dataset.room=n;
  add('→',()=>gotoRoom(current[(current.indexOf(room)+1)%current.length])).ariaLabel='Next room';
  bar.querySelector('.active')?.scrollIntoView({block:'nearest',inline:'center'});
  tutorial.maybeShowWalkTip(true);
 }else if(mode==='film'){
  const n=filmList[index];
  const sphere=!!Panorama;
  if(sphere){
   try{
    if(!panorama){panorama=new Panorama($('sphere'));panorama.cursorMode=cursorLook}
    panorama.onDrag=()=>{clearTimeout(timer);autoplay=false;bar.children[1].textContent='Play'};
    panorama.onReady=width=>{
     if(mode==='film'&&filmList[index]===n&&width>=8192){
      const line=$('caption').firstElementChild;
      line.textContent=line.textContent.replace('360°','8K 360°')
     }
    };
    panorama.show(n,floor>0&&[1,4].includes(unit)&&n!=='15',autoplay,filmPose);filmPose=null
   }catch(err){console.warn(err)}
  }else panorama?.hide();
  title((floor>0?'Residence '+flat:levelName(floor))+(sphere?(panorama?.surface.map?.image.width>=8192?'  /  8K 360°':'  /  360°'):'')+'  /  '+(index+1)+' of '+filmList.length,names[n]);
  const img=$('still');img.src='views/'+n+'.webp';img.style.animation='none';void img.offsetWidth;img.style.animation=autoplay?'':'none';
  img.style.transform='';img.style.scale=([1,4].includes(unit)&&floor>0&&n!=='15')?'-1 1':'1';
  add('←',()=>step(-1)).ariaLabel='Previous shot';add(autoplay?'Pause':'Play',()=>{autoplay=!autoplay;showFilm()});
  add('→',()=>step(1)).ariaLabel='Next shot';add('Enter 3D',()=>go('walk',floor,unit,n),'bright')
 }
 dirty=true;
}
function gotoRoom(n){
 if(loading)return;
 resetLook();keys={};
 motion.change(viewer,n,unit);showStop(n);near=null;
 $('near').replaceChildren();$('notice').hidden=true;dirty=true
}
function showStop(n){
 room=n;
 const flat=floor*100+unit;
 title(floor>0?levelName(floor)+'  /  '+flat:levelName(floor),roomName(n));
 for(const b of bar.querySelectorAll('[data-room]'))b.classList.toggle('active',b.dataset.room===room);
 bar.querySelector('.active')?.scrollIntoView({behavior:motion.reduced.matches?'instant':'smooth',block:'nearest',inline:'center'});
}
function showFilm(){clearTimeout(timer);updateUI();if(autoplay)timer=setTimeout(()=>step(1),5800)}
function step(delta){index=(index+delta+filmList.length)%filmList.length;showFilm()}
async function film(play=true){
 if(compact){resetQuick();compact=false;mode='tower';updateUI()}
 if(quick){
  if(tourActive()){stopTour();return}
  if(['tower','orbit','map'].includes(mode)){floor=selection;unit=2}
  return go('walk',floor,unit,mode==='walk'?room:rooms()[0],{play:true})
 }
 if(loading||mode==='film')return;
 if(!Panorama&&window.WebGL2RenderingContext){
  loading=true;
  try{({Panorama}=await import('./panorama.js'))}
  catch(e){console.warn(e)}
  finally{loading=false}
 }
 if(viewer)motion.end(viewer);
 prior=mode;
 returnPose=mode==='walk'?{
  position:viewer.camera.position.clone(),yaw:viewer.yaw,pitch:viewer.pitch,fov:viewer.camera.fov
 }:null;
 filmPose=mode==='walk'&&!extra[room]&&!['entry','central'].includes(room)?
  {az:Math.PI+viewer.yaw-viewer.anchorYaw,alt:viewer.pitch,fov:viewer.camera.fov}:null;
 if(['tower','orbit','map'].includes(mode)){floor=selection;unit=2}
 filmList=rooms().filter(n=>!extra[n]&&!['entry','central'].includes(n));
 index=Math.max(0,filmList.indexOf(mode==='walk'?room:''));autoplay=play;mode='film';showFilm();
 message(isMouseDevice?'Move cursor or drag to look around · Scroll to zoom':'Drag to look around · Pinch to zoom',2700)
}
async function go(next,n=floor,i=unit,r=room,focus){
 if(loading)return;
 const useOrbit=next==='orbit'&&!focus?.full&&query.get('quality')!=='original';
 if(quick||useOrbit){
  compact=!quick&&useOrbit;
  const from=mode;floor=n;unit=i;room=r;mode=next;
  if(next==='tower'){resetQuick();updateUI();return}
  if(next==='walk'&&(!rooms().includes(room)||room.startsWith('store')))room=rooms()[0];
  select(n);
  return runQuick({mode,floor,unit,room,rooms,roomName,go,button,title,message,levelName,liftMenu,from,select,pick,selected:()=>selection,focus,play:!!focus?.play,open:!!focus?.open})
 }
 const priorOrbit=compact?orbitView():null;
 if(compact){
  compact=false;
  if(next!=='floor')resetQuick()
 }
 if(viewer)motion.end(viewer);
 clearTimeout(timer);resetLook();keys={};web.style.cursor='';
 if(['tower','film'].includes(next)){mode=next;updateUI();return}
 const entering=next==='walk'&&(mode==='unit'||mode==='floor')&&!motion.reduced.matches;
 const approachRoom=entering&&focus?.x!=null?motion.descend(viewer,focus):null;
 if(entering&&!approachRoom)motion.capture(viewer,focus);
 const changing=!entering&&['unit','walk','floor'].includes(mode)&&next==='floor'&&!motion.reduced.matches;
 if(changing)motion.capture(viewer,null,true);
 const picking=next==='floor'&&['tower','orbit'].includes(mode);
 const flight=picking?approach(n,levelName(n),mode==='orbit'?priorOrbit??viewer:null):null;
 if(priorOrbit||mode==='orbit'&&next==='floor')resetQuick();
 const zoomUnit=mode==='floor'&&next==='unit'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 const start=zoomUnit?[viewer.camera.position.clone(),viewer.ctrl.target.clone()]:null;
 const solo=n>0&&(next==='floor'&&picking||next==='unit');
 loading=true;
 const loaderLabel=next==='orbit'?'Loading 3D exterior':next==='map'?'Loading neighbourhood':next==='walk'?'Loading 3D walkthrough':'Loading 3D floor';
 const meter=new LoadMeter(loaderLabel,(flight||entering||changing||zoomUnit)?'pill':'veil');
 const slow=setTimeout(()=>{if(entering||changing||flight)document.body.classList.add('preparing')},entering||flight?1350:580);
 try{
  if(lowMem||isIOS)try{sessionStorage.setItem(CRASH_KEY,'1')}catch{}
  if(!viewer)await ensureViewer();
  if(next==='orbit'||next==='map'||(next==='walk'&&n===0)){
   if(viewer.mobile){await viewer.load('homes',true,meter);await viewer.load('podium',false,meter)}
   else await Promise.all([viewer.load('homes',true,meter),viewer.load('podium',false,meter)]);
  }
  else await viewer.load(n>0?'homes':'podium',!(solo||next==='walk'||viewer.mobile),meter);
  if(approachRoom)await approachRoom;
  const handoff=mode==='film'&&next==='walk'&&panorama?.key===r;
  const resume=mode==='film'&&returnPose&&next==='walk';
  floor=n;unit=i;room=r;mode=next;
  if(!resume)viewer.setupView(mode,floor,unit,solo,true);
  if(mode==='walk'){
   viewer.enter(room,unit);
   if(handoff){
    viewer.yaw=viewer.anchorYaw+panorama.az-Math.PI;viewer.pitch=panorama.alt;
    viewer.camera.fov=panorama.camera.fov;viewer.camera.updateProjectionMatrix();viewer.look()
   }
  }
  arriving=zoomUnit;
  if(mode==='walk'&&!resume)await viewer.prepareWalk();
  else if(flight&&viewer.r.compileAsync)await viewer.r.compileAsync(viewer.scene,viewer.camera);
  viewer.draw();
  try{if(sessionStorage.getItem(CRASH_KEY))sessionStorage.removeItem(CRASH_KEY)}catch{}
  updateUI();
  if(mode==='walk'){
   const hintMsg=viewer.mobile?'Use left joystick to walk · Swipe to look · Tap a door':(cursorLook?'Left joystick to walk · Move cursor to look · Click/E for doors':'Left joystick or WASD to walk · Drag to look · E for doors');
   message(hintMsg,3200);
  }
  web.classList.remove('enter');
  if(entering||changing)motion.begin(viewer,approachRoom?motion.arrival(viewer):null);
  if(flight||zoomUnit){
   meter.finish('Ready');
   const target=viewer.ctrl.target.clone(),cam=viewer.camera,dest=cam.position.clone();
   const from=start?.[0]??dest.clone().sub(target).applyAxisAngle(cam.up,-.29).multiplyScalar(1.18).add(target);
   if(!zoomUnit)from.z=target.z+(dest.z-target.z)*.49;
   viewer.ctrl.enabled=false;
   const then=performance.now();
   await Promise.all([flight?.reveal(),new Promise((finish,reject)=>{
    const animate=now=>{
     try{
      const f=Math.min(1,Math.max(0,(now-then)/(zoomUnit?715:1150))),mix=f*f*(3-2*f);
      cam.position.lerpVectors(from,dest,mix);viewer.ctrl.target.lerpVectors(start?.[1]??target,target,mix);
      cam.lookAt(viewer.ctrl.target);viewer.draw();
      if(f<1&&!afterArrival)requestAnimationFrame(animate);else{cam.position.copy(dest);viewer.ctrl.target.copy(target);finish()}
     }catch(e){reject(e)}
    };
    requestAnimationFrame(animate)
   })]);
   viewer.ctrl.enabled=true;viewer.ctrl.update();dirty=true;
  }else if(mode!=='walk'&&!changing){void web.offsetWidth;web.classList.add('enter')}
  if(mode==='unit'&&!viewer.mobile&&!navigator.connection?.saveData){
   setTimeout(()=>{if(mode==='unit'&&!loading)viewer?.load('homes').catch(e=>console.warn('Building context',e))},1200)
  }
  if(solo&&next==='floor'&&!viewer.mobile){
   const active=n;
   viewer.load('homes').then(()=>{
    if(mode!=='floor'||floor!==active||!viewer.isolated||loading)return;
    const reveal=()=>{
     if(mode!=='floor'||floor!==active||!viewer.isolated||loading)return;
     if(drag||dirty){setTimeout(reveal,120);return}
     if(!motion.reduced.matches)motion.capture(viewer,null,true);
     viewer.showStack(true);viewer.draw();
     motion.begin(viewer,null);
     const b=[...bar.children].find(el=>el.textContent==='Building');if(b)b.textContent='Isolate'
    };reveal()
   }).catch(e=>console.warn('Building context',e))
  }
 }catch(e){if(viewer)motion.end(viewer);console.error(e);mode='tower';updateUI();switchMode(true,n,next,i,r,true)}
 finally{
  clearTimeout(slow);document.body.classList.remove('preparing');
  meter.finish('Ready');
  flight?.remove();loading=false;arriving=false;
  const nextAction=afterArrival;afterArrival=null;nextAction?.()
 }
}
async function back(){
 if(loading)return;
 if(mode==='film'&&prior==='walk'&&returnPose){
  const pose=returnPose;
  await go('walk',floor,unit,room);
  viewer.camera.position.copy(pose.position);viewer.yaw=pose.yaw;viewer.pitch=pose.pitch;
  viewer.camera.fov=pose.fov;viewer.camera.updateProjectionMatrix();viewer.look();return
 }
 if(mode==='film')return go(prior);
 if(mode==='walk')return go(floor>0&&room!=='15'?'unit':'floor');
 if(mode==='unit')return go('floor');
 go('tower')
}
$('back').onclick=back;$('guide').onclick=()=>film();$('explore').onclick=()=>pick(selection);$('brand').onclick=()=>go('tower');
$('help').onclick=()=>tutorial.open();
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{message('Fullscreen is unavailable in this window')}};
window.onresize=()=>{
 if(quick||compact)quickResize();
 panorama?.resize();viewer?.resize();dirty=true;
 if(mode==='walk')bar.querySelector('.active')?.scrollIntoView({block:'nearest',inline:'center'})
};
window.onblur=()=>{keys={};resetLook()};
const hold=(k,v)=>{if(v&&viewer&&['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k))motion.end(viewer);keys[k]=v};

// Left-side analog virtual joystick controlling continuous movement vector (joy.x, joy.y).
function updateJoystick(clientX,clientY){
 const base=joystick.firstElementChild,r=base.getBoundingClientRect();
 const cx=r.left+r.width/2,cy=r.top+r.height/2,maxR=r.width*0.36;
 const dx=clientX-cx,dy=clientY-cy,dist=Math.hypot(dx,dy);
 const clamped=Math.min(dist,maxR);
 const px=dist?(dx/dist)*clamped:0,py=dist?(dy/dist)*clamped:0;
 const norm=clamped/maxR;
 const mag=norm>0.08?Math.pow((norm-0.08)/0.92,1.15):0;
 joy.x=dist?(dx/dist)*mag:0;
 joy.y=dist?-(dy/dist)*mag:0;
 joyKnob.style.transform=`translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0)`;
}
joystick.addEventListener('pointerdown',e=>{
 if(loading||mode!=='walk')return;
 e.preventDefault();e.stopPropagation();
 tutorial.dismissWalkTip();
 if(viewer)motion.end(viewer);
 joy.id=e.pointerId;joy.active=true;
 joystick.classList.add('active');
 joystick.setPointerCapture(e.pointerId);
 updateJoystick(e.clientX,e.clientY);
});
joystick.addEventListener('pointermove',e=>{
 if(!joy.active||e.pointerId!==joy.id)return;
 updateJoystick(e.clientX,e.clientY);
});
const releaseJoystick=e=>{
 if(!joy.active||(e?.pointerId!=null&&e.pointerId!==joy.id))return;
 joy.id=null;joy.x=0;joy.y=0;joy.active=false;
 joyKnob.style.transform='';
 joystick.classList.remove('active');
};
joystick.addEventListener('pointerup',releaseJoystick);
joystick.addEventListener('pointercancel',releaseJoystick);
joystick.addEventListener('lostpointercapture',releaseJoystick);

function liftMenu(){
 if(loading||mode!=='walk')return;
 keys={};resetLook();
 const dialog=document.createElement('dialog');dialog.className='liftMenu';
 const title=document.createElement('h2');title.textContent='Choose floor';dialog.append(title);
 for(const n of levels){
  const b=button(dialog,fmt(n),()=>{dialog.close();if(n!==floor)go('walk',n,unit,n>0?'15':n===0?'g10':'g04')});
  b.disabled=n===floor;b.ariaLabel=levelName(n)
 }
 button(dialog,'Close',()=>dialog.close(),'cancel');
 dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal()
}
function toggleDoor(d){
 if(!d)return;
 if(d.balcony&&d.open&&mode==='walk'&&!canClose(d,viewer.camera)){
  message('Step clear of the balcony door',1600);return
 }
 d.open=!d.open;near=null;dirty=true;
 if(d.lift&&d.open)setTimeout(()=>{if(d.open&&viewer.doors.includes(d)&&!document.querySelector('.liftMenu'))liftMenu()},760)
}
window.onkeydown=e=>{
 if(loading)return;
 const k=e.key.toLowerCase();
 if(tutorial.isOpen()){if(k==='escape')tutorial.close(true);return}
 if(document.querySelector('.liftMenu'))return;
 if(k==='escape'){back();return}
 if(k==='c'&&(mode==='walk'||mode==='film')&&isMouseDevice&&!e.repeat){
  toggleCursorLook(bar.querySelector('[data-cursor]'));return
 }
 if(mode==='film'&&k.startsWith('arrow')){step(k==='arrowleft'?-1:1);return}
 if(mode==='tower'&&['arrowup','arrowdown'].includes(k)){select(Math.max(-1,Math.min(14,selection+(k==='arrowup'?1:-1))));return}
 if(mode==='tower'&&k==='enter'&&e.target===document.body)pick(selection);
 if((quick||compact)&&mode==='orbit'){quickKey(k);return}
 if(mode!=='walk')return;
 if(quick){if(k!=='e'||!e.repeat)quickKey(k);return}
 if(k==='e'&&!e.repeat)toggleDoor(viewer.nearest());
 hold(k,true)
};
window.onkeyup=e=>hold(e.key.toLowerCase(),false);
web.addEventListener('wheel',e=>{
 if(mode!=='walk')return;
 e.preventDefault();motion.end(viewer);
 const c=viewer.camera;c.fov=Math.max(32,Math.min(92,c.fov+e.deltaY*.03));c.updateProjectionMatrix();dirty=true
},{passive:false});
web.addEventListener('pointerdown',e=>{
 if(loading||!e.isPrimary)return;
 tutorial.dismissWalkTip();
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,type:e.pointerType};
 if(mode==='walk')web.setPointerCapture(e.pointerId)
});
let lastHover=0;
web.addEventListener('pointermove',e=>{
 if(loading||!e.isPrimary)return;
 if(drag&&drag.id===e.pointerId&&mode==='walk'){
  if(Math.abs(e.clientX-drag.x)+Math.abs(e.clientY-drag.y)>0)motion.end(viewer);
  // Fixed PC mouse look direction (right turns right, up looks up); touch pulls naturally.
  const s=e.pointerType==='mouse'?1:-1;
  turnX+=s*(e.clientX-drag.x)*.004;turnY-=s*(e.clientY-drag.y)*.004;
  drag.x=e.clientX;drag.y=e.clientY;
  return
 }
 if(!drag&&mode==='walk'&&e.pointerType==='mouse'&&cursorLook&&!tutorial.isOpen()&&!document.querySelector('.liftMenu')){
  cursorNX=(e.clientX/innerWidth-.5)*2;cursorNY=(e.clientY/innerHeight-.5)*2;
  cursorActive=true;
  if(lastMouse){
   const dx=e.clientX-lastMouse[0],dy=e.clientY-lastMouse[1];
   if(Math.abs(dx)+Math.abs(dy)>0)motion.end(viewer);
   turnX+=dx*.0026;turnY-=dy*.0020;
  }
  lastMouse=[e.clientX,e.clientY];
  return
 }
 if(!drag&&mode==='orbit'&&performance.now()-lastHover>65){
  lastHover=performance.now();const f=viewer.hit(e.clientX,e.clientY).floor;
  if(f!=null)select(f);web.style.cursor=f==null?'grab':'pointer'
 }
});
document.addEventListener('pointermove',e=>{
 if(e.target!==web){cursorActive=false;lastMouse=null}
},{passive:true});
web.addEventListener('pointerleave',()=>{cursorActive=false;lastMouse=null});
web.addEventListener('pointerup',e=>{
 if(loading||!e.isPrimary)return;const d=drag;drag=null;if(!d||Math.hypot(e.clientX-d.startX,e.clientY-d.startY)>5)return;
 if(mode==='map')return;
 const hit=viewer.hit(e.clientX,e.clientY);
 if(mode==='orbit'&&hit.floor!=null)pick(hit.floor);
 else if(hit.door)toggleDoor(hit.door);
 else if(hit.room)go('walk',floor,unit,hit.room,{x:e.clientX,y:e.clientY});
 else if(mode==='floor'&&hit.unit)go('unit',floor,hit.unit)
});
web.addEventListener('pointercancel',()=>drag=null);

let last=0,sampleIndex=0,govCooldown=0,govDownscales=0;
const frameSamples=[],activeDeltas=[];
const perf=window.__primePerf={fps:0,low1Fps:0,avgMs:0,worstMs:0,calls:0,triangles:0,textures:0,geometries:0,reset(){frameSamples.length=0;activeDeltas.length=0;this.worstMs=0}};

function governPerformance(rawDt){
 if(!viewer||rawDt>110)return;
 activeDeltas.push(rawDt);
 if(activeDeltas.length>45)activeDeltas.shift();
 if(activeDeltas.length<24||govCooldown>0){if(govCooldown>0)govCooldown--;return}
 let sum=0;for(const v of activeDeltas)sum+=v;
 const avg=sum/activeDeltas.length;
 if(avg>19.2){
  if(!viewer.perfSkipMirror&&viewer.mirrors.items.length){
   viewer.perfSkipMirror=true;govCooldown=45;activeDeltas.length=0;return
  }
  if(viewer.resScale>0.82){
   viewer.resScale=+(Math.max(0.80,viewer.resScale-0.09)).toFixed(2);
   govDownscales++;
   viewer.resize();govCooldown=60;activeDeltas.length=0;return
  }
 }else if(avg<17.4&&activeDeltas.length>=45&&govDownscales<2){
  if(viewer.resScale<1){
   viewer.resScale=+(Math.min(1,viewer.resScale+0.06)).toFixed(2);
   viewer.resize();govCooldown=120;activeDeltas.length=0;return
  }
  if(viewer.perfSkipMirror){viewer.perfSkipMirror=false;govCooldown=120;activeDeltas.length=0}
 }
}

function frame(now){
 const rawDt=last?now-last:16.7;
 const dt=Math.min(rawDt/1000,.075);last=now;
 if(mode==='film')panorama?.tick(dt);
 if(viewer&&!loading&&!compact&&mode!=='tower'&&mode!=='film'){
  if(mode==='walk'){
   motion.tick(viewer,now);turn(dt);
   if(viewer.arriveUp){viewer.arriveUp=false;go('walk',1,unit,'15');requestAnimationFrame(frame);return}
   const down=(k,a)=>keys[k]||keys['arrow'+a]?1:0;
   const kx=down('d','right')-down('a','left'),ky=down('w','up')-down('s','down');
   const x=Math.max(-1,Math.min(1,kx+joy.x)),y=Math.max(-1,Math.min(1,ky+joy.y));
   if(!joy.active&&joyKnob&&(kx||ky)){
    const len=Math.hypot(kx,ky)||1;
    joyKnob.style.transform=`translate3d(${(kx/len*24).toFixed(1)}px,${(-ky/len*24).toFixed(1)}px,0)`;
   }else if(!joy.active&&joyKnob&&!kx&&!ky&&joyKnob.style.transform){
    joyKnob.style.transform='';
   }
   if(!x&&!y&&!dirty&&!motion.flight&&!viewer.doors.some(d=>d.angle!==(d.open?1:0))){
    requestAnimationFrame(frame);return
   }
   if(x||y){
    viewer.move(x*dt*1.95,y*dt*1.95);
    const spot=viewer.walkedRoom();
    if(spot&&spot!==room)showStop(spot)
   }
   const d=viewer.nearest();
   if(d!==near||(!d&&$('near').childElementCount)){near=d;$('near').replaceChildren();if(d)button($('near'),(d.open?'Close':'Open')+(d.lift?' lift':d.balcony?' balcony':' door')+'  ·  E',()=>toggleDoor(d))}
  }
  viewer.tick(dt);
  if(dirty){
   viewer.draw();dirty=false;
   try{if(sessionStorage.getItem(CRASH_KEY))sessionStorage.removeItem(CRASH_KEY)}catch{}
   governPerformance(rawDt);
   const ms=rawDt;
   frameSamples.push(ms);if(frameSamples.length>180)frameSamples.shift();
   perf.worstMs=+Math.max(perf.worstMs,ms).toFixed(2);
   if(frameSamples.length<12||++sampleIndex%12===0){
    const sorted=[...frameSamples].sort((a,b)=>a-b);
    const sum=frameSamples.reduce((a,b)=>a+b,0);
    const avg=sum/frameSamples.length;
    const p99=sorted[Math.min(sorted.length-1,Math.floor(sorted.length*0.99))];
    perf.avgMs=+avg.toFixed(2);
    perf.fps=+(1000/Math.max(avg,1)).toFixed(1);perf.low1Fps=+(1000/Math.max(p99,1)).toFixed(1);
   }
   perf.calls=viewer.r.info.render.calls;perf.triangles=viewer.r.info.render.triangles;
   perf.textures=viewer.r.info.memory.textures;perf.geometries=viewer.r.info.memory.geometries;
   for(const b of tags.children){
    const p=viewer.center(+b.dataset.flat);p.z=5.42;p.project(viewer.camera);
    b.hidden=p.z>1||p.z<0||Math.abs(p.x)>.96||Math.abs(p.y)>.86;b.style.left=(p.x+1)*50+'%';b.style.top=(1-p.y)*50+'%'
   }
  }
 }
 requestAnimationFrame(frame)
}
let firstPaint=true;
const opening=document.body.dataset.mode==='opening';
updateUI();firstPaint=false;
if(opening)document.body.dataset.mode='opening';
if(!quick)requestAnimationFrame(frame);

// Speculative background warm-up only on fast high-RAM desktop connections.
if(!quick&&!lowMem&&!location.hash&&!query.has('view')&&!location.search.includes('quality=original')&&!navigator.connection?.saveData&&!navigator.connection?.effectiveType?.endsWith('2g')){
 const start=async()=>{if(mode!=='tower'||loading||viewer||document.hidden)return;
  try{await ensureViewer();if(mode!=='tower'||loading)return;viewer.load('homes',false).then(async()=>{
    if(loading||mode!=='tower')return;
    viewer.setupView('floor',Math.max(1,selection),2,true);
    if(viewer.r.compileAsync)await viewer.r.compileAsync(viewer.scene,viewer.camera);
    if(!loading&&mode==='tower')viewer.draw()
   }).catch(console.warn)}catch(e){console.warn(e)}
 };
 window.addEventListener('load',()=>setTimeout(start,1200),{once:true});
}

web.addEventListener('webglcontextlost',e=>{
 e.preventDefault();loading=false;veil.hidden=true;
 if(!quick)switchMode(true,selection,mode==='film'?'walk':mode,unit,room,true)
});

const startView=query.get('view');
const startUnit=Number(query.get('unit'));
const validUnit=[1,2,3,4,5].includes(startUnit)?startUnit:unit;
const startRoom=query.get('room')||undefined;
if(location.hash==='#site-map'||startView==='map')go('map',selection);
else if(startView==='orbit')go('orbit',selection);
else if(startView==='walk')go('walk',selection,validUnit,startRoom||(selection>0?'15':selection===0?'g10':'g04'));
else if(startView==='unit')go('unit',selection,validUnit);
else if(startView==='floor'||query.has('floor'))go('floor',selection);
else if(mode==='tower')tutorial.maybeAutoStart();
window.addEventListener('hashchange',()=>{if(location.hash==='#site-map')go('map',selection)});
