import * as T from 'three';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';
import {safeCanvas2d} from './mobile.js';

const solid=new T.MeshBasicMaterial({side:T.DoubleSide}),cube=new T.BoxGeometry();
export function panel(pivot,d,x,y,h,depth){
 const proxy=new T.Mesh(cube,solid);
 proxy.position.set(x/2,y/2,h/2);proxy.scale.set(Math.hypot(x,y),depth,h);
 proxy.rotation.z=Math.atan2(y,x);proxy.visible=false;proxy.userData.pivot=d;
 pivot.userData.end=[x,y,0];pivot.add(proxy)
}
export function cutPanels(g,ranges){
 if(!ranges)return true;
 const keep=[],a=g.index.array;
 for(let i=0;i<a.length;i+=3){
  if(!ranges.some(([lo,hi])=>a[i]>=lo&&a[i]<hi))keep.push(a[i],a[i+1],a[i+2])
 }
 if(keep.length)g.setIndex(keep);
 return keep.length>0
}
function makeAccess(v){
 const get=k=>v.material(k),mats={
  onyx:get('Nero   /   graphite marble'),steel:get('Brushed nickel'),wall:get('Chalk   /   mineral plaster'),stone:get('Ivory   /   vein cut travertine'),
  timber:get('Smoked walnut   /   joinery'),frame:get('Dark bronze   /   weathered'),
  glass:get('Clear laminated glazing'),lamp:new T.MeshBasicMaterial({color:0xffedcd}),
  edge:get('Gunmetal'),skirt:get('Champagne limestone'),pull:get('Warm brushed gold')
 };
 const parts={},entries=[],zones={hall:new T.Group(),stair:new T.Group(),landing:new T.Group()};
 const {doors,fixed}=v.fittings.access;
 function box(w,d,h,x,y,z,a=0){
  const g=new T.BoxGeometry(w,d,h).rotateX(a).translate(x,y,z);
  const {position:p,normal:n,uv}=g.attributes;
  for(let i=0;i<p.count;i++)uv.setXY(i,Math.abs(n.getX(i))>.7?p.getY(i):p.getX(i),Math.abs(n.getZ(i))>.7?p.getY(i):p.getZ(i));
  return g
 }
 function add(parent,g,m){
  const mesh=new T.Mesh(g,mats[m]);mesh.receiveShadow=true;mesh.castShadow=m!=='glass'&&m!=='lamp';
  parent.add(mesh);return mesh
 }
 for(const [zone,m,x,y,z,w,d,h,a] of fixed){
  (parts[zone+'|'+m]??=[]).push(box(w,d,h,x,y,z,a))
 }
 for(const [key,geos] of Object.entries(parts)){
  const [zone,m]=key.split('|');
  add(zones[zone],mergeGeometries(geos),m).userData.isCollider=true
 }
 for(const [label,x] of [['PLAY ROOM',-4.335],['BANQUET',-7.705]]){
  const {canvas:c,ctx}=safeCanvas2d(1024,256);
  if(!ctx)continue;
  ctx.fillStyle='#ffe2ab';ctx.textAlign='center';ctx.font='96px Georgia';ctx.fillText(label,512,162);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(1.006,.252),new T.MeshBasicMaterial({map:tex,alphaTest:.3,toneMapped:false}));
  sign.rotation.set(Math.PI/2,0,Math.PI,'ZXY');sign.position.set(x,-2.472,2.774);zones.hall.add(sign)
 }
 // Continue the walkable surface across the mapped road outside the arcade.
 const approach=new T.Mesh(box(52,13,.066,0,24,-.098),solid);
 approach.visible=false;approach.userData.isCollider=true;zones.hall.add(approach);
 const kits=new Map();
 for(const [key,x,y,dx,dy,sign,glass] of doors){
  const w=Math.hypot(dx,dy),id=Number(glass)+'/'+w.toFixed(4);
  const pivot=new T.Group(),d={key,sign,parts:[pivot],angle:0,max:1.478,open:false};
  pivot.position.set(x,y,.058);zones.hall.add(pivot);entries.push(d);
  panel(pivot,d,dx,dy,2.35,.06);
  if(!kits.has(id)){
   const kit=new T.Group();
   add(kit,box(w-.048,.026,2.26,w/2,0,1.18),glass?'glass':'timber');
   add(kit,mergeGeometries([box(.036,.056,2.35,.018,0,1.175),box(.036,.056,2.35,w-.018,0,1.175),
     box(w-.072,.056,.086,w/2,0,.043),box(w-.072,.056,.045,w/2,0,2.327)]),'frame');
   const pulls=[];
   for(const s of [-1,1]){
    pulls.push(box(.024,.026,.45,w-.105,.078*s,1.075));
    for(const h of [.89,1.26])pulls.push(box(.021,.074,.021,w-.105,.04*s,h))
   }
   add(kit,mergeGeometries(pulls),'pull');kits.set(id,kit)
  }
  const kit=kits.get(id).clone();kit.rotation.z=Math.atan2(dy,dx);
  for(const o of kit.children)o.raycast=()=>{};
  pivot.add(kit)
 }
 for(const [side,cy] of v.fittings.access.lifts){
  const d={key:'Passenger lift',lift:true,parts:[],angle:0,open:false};
  for(const j of [-1,1])for(const layer of [0,1]){
   const pivot=new T.Group();
   pivot.position.set(side*(8.089+layer*.034),cy+j*layer*.351,.049);
   pivot.userData.start=pivot.position.y;pivot.userData.travel=j*(.705-.351*layer);
   zones.hall.add(pivot);d.parts.push(pivot);
   panel(pivot,d,0,j*.351,2.374,.03);
   const panelMesh=add(pivot,box(.029,.348,2.37,0,j*.1755,1.185),'steel');
   panelMesh.raycast=()=>{}
  }
  entries.push(d)
 }
 return {zones,entries}
}
export function access(v,parent,level,active){
 const {zones,entries}=v.accessSet??=makeAccess(v);
 if(level===1){parent.add(zones.landing);return}
 parent.add(zones.hall);
 if(v.walk||v.exterior||parent===v.city)parent.add(zones.stair);
 for(const d of entries){
  if(d.lift)for(const p of d.parts)p.position.y=p.userData.start;
  d.open=false;d.angle=0;d.parts[0].rotation.z=0;
  if(active)v.doors.push(d)
 }
}

