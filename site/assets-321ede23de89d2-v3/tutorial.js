// Aesthetic mode-aware onboarding guide with SVG pointer arrows and spotlight ring.
const KEY_MAIN='prime.tutorial.v1';
const KEY_WALK='prime.walktip.v1';

const isTouch=()=>matchMedia('(pointer:coarse)').matches||/iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
const visibleEl=el=>{
 if(!el||el.hidden)return false;
 const r=el.getBoundingClientRect();
 return r.width>4&&r.height>4&&getComputedStyle(el).display!=='none'&&getComputedStyle(el).visibility!=='hidden'
};
const pick=(...selectors)=>{
 for(const s of selectors){
  const el=typeof s==='string'?document.querySelector(s):s;
  if(visibleEl(el))return el
 }
 return null
};

export function createTutorial({getMode}){
 const root=document.getElementById('tutorial');
 let active=false,steps=[],idx=0,walkBanner=null;

 const dim=document.createElement('div');dim.className='tut-dim';
 const ring=document.createElement('div');ring.className='tut-ring';
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('class','tut-svg');
 svg.innerHTML='<defs><marker id="tut-arrow" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1,1.5 L10,6 L1,10.5 L3.4,6 Z" fill="#f4d29a"/></marker></defs><path class="tut-path" marker-end="url(#tut-arrow)"/>';
 const path=svg.querySelector('.tut-path');

 const card=document.createElement('section');card.className='tut-card';
 card.setAttribute('role','dialog');card.setAttribute('aria-label','Navigation guide');
 const head=document.createElement('div');head.className='tut-head';
 const badge=document.createElement('span');badge.className='tut-step';
 const skip=document.createElement('button');skip.className='tut-skip';skip.textContent='Skip';
 head.append(badge,skip);
 const h3=document.createElement('h3');
 const p=document.createElement('p');
 const foot=document.createElement('div');foot.className='tut-foot';
 const dots=document.createElement('div');dots.className='tut-dots';
 const actions=document.createElement('div');actions.className='tut-actions';
 const prev=document.createElement('button');prev.className='tut-prev';prev.textContent='Back';
 const next=document.createElement('button');next.className='tut-next';
 actions.append(prev,next);foot.append(dots,actions);
 card.append(head,h3,p,foot);
 root.append(dim,ring,svg,card);

 function buildSteps(mode){
  const touch=isTouch();
  if(mode==='orbit'){
   return [
    {
     target:()=>pick('#quick .orbit','#web'),
     title:'360° Exterior Orbit',
     body:touch?'Drag anywhere to rotate around Prime Tower. Pinch with two fingers to zoom in crisply.':'Drag to rotate 360° around Prime Tower, scroll to zoom in on balconies, and move your cursor for subtle perspective tilt.'
    },
    {
     target:()=>pick('#rail button.active','#rail'),
     title:'Pick Any Floor Directly',
     body:'Tap any highlighted band on the tower or choose B1 (Parking), G (Amenities), or 01–14 from the right rail.'
    },
    {
     target:()=>pick('#toolbar .bright','#toolbar'),
     title:'Switch Views Anytime',
     body:'Jump to Street view, explore the surrounding Mehsana Site Map, or enter the selected floor cutaway.'
    }
   ]
  }
  if(mode==='floor'||mode==='unit'){
   return [
    {
     target:()=>pick('#tags button','.qPlan button','#toolbar'),
     title:mode==='floor'?'Choose a Residence':'Inspect Rooms & Plan',
     body:mode==='floor'?'Tap any 3 BHK or 4 BHK apartment tag—or orbit around the cutaway—to zoom into a residence.':'Tap any room directly on the floor layout to step inside, or open doors and switch to Top View.'
    },
    {
     target:()=>pick('#toolbar .bright','#toolbar'),
     title:'Walk Inside or Top View',
     body:'Toggle Top View / 3D View, open all apartment doors at once, or enter the interactive room walkthrough.'
    }
   ]
  }
  if(mode==='walk'){
   return [
    {
     target:()=>pick('#joystick','#quick .cube'),
     title:pick('#joystick')?'Left-Side Movement Joystick':'360° Room View',
     body:pick('#joystick')?'Drag the left joystick smoothly in any direction to walk through rooms, lobbies, and balconies.':'Drag to look around in 360°. Tap Live 3D in the bar to walk freely with the left joystick.'
    },
    {
     target:()=>pick('#web','#quick .cube'),
     title:touch?'Swipe to Look Around':'Move Cursor to Look',
     body:touch?'Swipe the right side of the screen to look around smoothly. Tap any door or balcony to open it.':'Move your cursor toward any side of the screen to pan & look smoothly—no drag needed! Click any door (or press E) to open.'
    },
    {
     target:()=>pick('#toolbar .active','#toolbar'),
     title:'Jump Rooms & Levels',
     body:'Tap any room name below to glide straight there, or open Lift to switch floors from B1 parking up to Floor 14.'
    }
   ]
  }
  if(mode==='film'){
   return [
    {
     target:()=>pick('#sphere','#film'),
     title:'Guided 360° Panorama',
     body:touch?'Drag to look around every corner in crisp 360°.':'Move your cursor or drag to look in 360°, and scroll to zoom.'
    },
    {
     target:()=>pick('#toolbar .bright','#toolbar'),
     title:'Step Into Live 3D',
     body:'Pause or step between rooms below, or tap Enter 3D anytime to switch into the walkable 3D model.'
    }
   ]
  }
  // Default home ('tower') steps
  return [
   {
    target:()=>pick('#rail button.active','#rail','#bands'),
    title:'1 · Select Any Floor',
    body:touch?'Tap B1 (Parking), G (Amenities), or Floors 01–14 on the right rail—or tap the building itself.':'Hover or scroll on the floor rail (or directly over the tower) to preview B1–14, then click to enter.'
   },
   {
    target:()=>pick('#toolbar button.live','#toolbar'),
    title:'2 · 3D Orbit & Site Map',
    body:'Open 3D Orbit to spin Prime Tower 360°, or check Site Map to inspect the surrounding Mehsana neighbourhood.'
   },
   {
    target:()=>pick('#explore'),
    title:'3 · Enter 3D Floor & Homes',
    body:'Tap Explore Floor to open a furnished 3D cutaway of all five 3 & 4 BHK residences and walk inside.'
   },
   {
    target:()=>pick('#guide'),
    title:'4 · Walkthrough & Joystick',
    body:touch?'Inside rooms, walk with the left-side joystick, swipe to look around, and tap doors to open. Guided Tour plays a 360° showcase anytime.':'Inside rooms, walk with the left joystick, move your cursor in any direction to turn the camera, and click doors (or press E) to open.'
   }
  ]
 }

 function layout(){
  if(!active||!steps.length)return;
  const st=steps[idx];
  const el=st.target?.();
  const vw=innerWidth,vh=innerHeight;
  const pad=vw<600?14:24;
  // Measure card first
  card.style.left='0px';card.style.top='0px';
  const cw=Math.min(vw-pad*2,vw<600?330:360);
  card.style.width=cw+'px';
  const ch=card.offsetHeight||190;

  let tx=vw/2,ty=vh/2,hasTarget=false,tr=null;
  if(visibleEl(el)){
   tr=el.getBoundingClientRect();
   hasTarget=true;
   ring.hidden=false;
   ring.style.left=Math.max(4,tr.left-6)+'px';
   ring.style.top=Math.max(4,tr.top-6)+'px';
   ring.style.width=Math.min(vw-8,tr.width+12)+'px';
   ring.style.height=Math.min(vh-8,tr.height+12)+'px';
   ring.style.borderRadius=(Math.min(tr.width,tr.height)<70?'28px':'16px');
   tx=tr.left+tr.width/2;ty=tr.top+tr.height/2;
  }else{
   ring.hidden=true;
  }

  // Place card cleanly opposite the target so arrow never overlaps card or target.
  let cx=vw/2-cw/2,cy=vh/2-ch/2;
  if(hasTarget){
   const preferLeft=tx>vw*0.55;
   const preferRight=tx<vw*0.45;
   const preferTop=ty>vh*0.55;
   if(tr.width>vw*0.65&&tr.height>vh*0.55){
    // Full-screen canvas target: float card gently near top-center/bottom-left clear zone
    cx=vw/2-cw/2;
    cy=Math.max(82,vh*0.18);
    tx=vw*0.5;ty=vh*0.52;
   }else{
    if(preferLeft)cx=Math.max(pad,tr.left-cw-44);
    else if(preferRight)cx=Math.min(vw-cw-pad,tr.right+44);
    else cx=Math.max(pad,Math.min(vw-cw-pad,tx-cw/2));

    if(preferTop)cy=Math.max(76,Math.min(vh-ch-pad,tr.top-ch-42));
    else cy=Math.max(76,Math.min(vh-ch-pad,tr.bottom+36));

    // If card horizontally overlaps target on narrow mobile screens, ensure vertical separation.
    const overlapX=cx<tr.right+12&&cx+cw>tr.left-12;
    const overlapY=cy<tr.bottom+12&&cy+ch>tr.top-12;
    if(overlapX&&overlapY){
     if(tr.top-ch-28>=68)cy=tr.top-ch-28;
     else if(tr.bottom+28+ch<=vh-12)cy=tr.bottom+28;
     else cy=Math.max(68,vh-ch-14);
    }
   }
  }
  cx=Math.round(Math.max(pad,Math.min(vw-cw-pad,cx)));
  cy=Math.round(Math.max(68,Math.min(vh-ch-pad,cy)));
  card.style.left=cx+'px';
  card.style.top=cy+'px';

  if(hasTarget){
   svg.setAttribute('viewBox',`0 0 ${vw} ${vh}`);
   const sx=tx<cx?cx-3:(tx>cx+cw?cx+cw+3:tx);
   const sy=ty<cy?cy-3:(ty>cy+ch?cy+ch+3:ty);
   let ex=tx,ey=ty;
   const fullArea=tr.width>vw*0.65&&tr.height>vh*0.55;
   if(!fullArea){
    ex=Math.max(tr.left-8,Math.min(tr.right+8,sx));
    ey=Math.max(tr.top-8,Math.min(tr.bottom+8,sy));
   }
   const dx=ex-sx,dy=ey-sy;
   const curve=Math.min(60,Math.hypot(dx,dy)*0.32);
   const c1x=sx+dx*0.35,c1y=sy+dy*0.1-(dy>0?curve:-curve)*0.45;
   const c2x=sx+dx*0.75,c2y=ey-dy*0.15;
   path.setAttribute('d',`M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`);
   path.style.display='';
  }else{
   path.style.display='none';
  }
 }

 function render(){
  const st=steps[idx];
  badge.textContent=`GUIDE  ·  0${idx+1} / 0${steps.length}`;
  h3.textContent=st.title;
  p.textContent=st.body;
  prev.hidden=idx===0;
  next.textContent=idx===steps.length-1?'Got it':'Next →';
  dots.replaceChildren();
  steps.forEach((_,i)=>{
   const d=document.createElement('button');d.className='tut-dot'+(i===idx?' active':'');
   d.ariaLabel='Step '+(i+1);
   d.onclick=()=>{idx=i;render()};
   dots.append(d)
  });
  requestAnimationFrame(layout)
 }

 function close(remember=true){
  active=false;root.hidden=true;
  if(remember)try{localStorage.setItem(KEY_MAIN,'1')}catch{}
 }
 function open(forceMode){
  dismissWalkTip();
  steps=buildSteps(forceMode||getMode());
  if(!steps.length)return;
  idx=0;active=true;root.hidden=false;
  render()
 }

 function dismissWalkTip(){
  if(walkBanner){walkBanner.remove();walkBanner=null}
  try{localStorage.setItem(KEY_WALK,'1')}catch{}
 }
 function maybeShowWalkTip(hasJoystick){
  if(!hasJoystick||active)return;
  try{if(localStorage.getItem(KEY_WALK))return}catch{}
  dismissWalkTip();
  const touch=isTouch();
  const tip=walkBanner=document.createElement('div');
  tip.className='walk-tip';
  tip.innerHTML=`<div class="wt-row"><i>✦</i><div><b>${touch?'Joystick + Swipe':'Joystick + Cursor Look'}</b><span>${touch?'Walk with left stick · Swipe right to look · Tap doors':'Walk with left stick · Move cursor in any direction to turn · Click doors'}</span></div><button aria-label="Dismiss">✕</button></div>`;
  tip.querySelector('button').onclick=dismissWalkTip;
  document.querySelector('main').append(tip);
  setTimeout(()=>{if(walkBanner===tip)dismissWalkTip()},6500);
 }

 skip.onclick=()=>close(true);
 dim.onclick=()=>close(true);
 prev.onclick=()=>{if(idx>0){idx--;render()}};
 next.onclick=()=>{if(idx<steps.length-1){idx++;render()}else close(true)};
 window.addEventListener('resize',()=>{if(active)layout()});

 return {
  open,
  close,
  isOpen:()=>active,
  maybeShowWalkTip,
  dismissWalkTip,
  maybeAutoStart(){
   try{if(localStorage.getItem(KEY_MAIN))return}catch{}
   setTimeout(()=>{if(getMode()==='tower'&&!active)open('tower')},720)
  }
 }
}
