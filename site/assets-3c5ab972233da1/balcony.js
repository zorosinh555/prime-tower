import * as T from 'three';
import {panel} from './access.js';

// Metres in the original, unmirrored apartments. The parent carries the flat reflection.
export const tracks={
 202:{left:-11.5066,right:-7.4544,y:7.479,count:4},
 203:{left:3.567,right:6.607,y:9.609,count:3}
};
const cube=new T.BoxGeometry(),variants=new WeakMap();
function stripOpening(mesh,track){
 const {geometry:g,material:m}=mesh;
 if(!mesh.userData.shell||!['Clear laminated glazing','Anodised bronze'].includes(m.name))return;
 if(variants.has(g)){mesh.geometry=variants.get(g);return}
 const {left,right,y,count}=track,halfPitch=(right-left)/count/2;
 const p=g.attributes.position,a=g.index.array,keep=[];
 for(let j=0;j<a.length;j+=3){
  const i=a[j],k=a[j+1],l=a[j+2];
  const x=(p.getX(i)+p.getX(k)+p.getX(l))/3;
  const inside=m.transparent?x>left&&x<right:x>left+halfPitch&&x<right-halfPitch;
  const cut=inside&&[i,k,l].every(v=>Math.abs(p.getY(v)-y)<.036&&p.getZ(v)>4.03&&p.getZ(v)<6.79);
  if(!cut)keep.push(i,k,l)
 }
 if(keep.length===a.length){variants.set(g,g);return}
 // Keep the full index for the repeated tower shell. Only the visited floor is operable.
 const active=new T.BufferGeometry();active.attributes=g.attributes;active.setIndex(keep);
 active.boundingSphere=g.boundingSphere;variants.set(g,active);mesh.geometry=active
}
export function installBalcony(view,unit,id){
 const track=tracks[id===3?203:202],{left,right,y,count}=track;
 unit.traverse(o=>{if(o.isMesh)stripOpening(o,track)});
 const pitch=(right-left)/count,z=4.035,h=view.walk?2.745:1.165;
 const glass=view.material('Clear laminated glazing'),metal=view.material('Anodised bronze');
 const handle=view.material('Smoked walnut   /   joinery');
 const d={unit:id,key:'Balcony '+id,balcony:true,parts:[],angle:0,open:false,
   center:unit.localToWorld(new T.Vector3((left+right)/2,y,z)),half:(right-left)*.5};
 function box(parent,m,x,y,z,w,depth,h){
  const obj=new T.Mesh(cube,m);obj.position.set(x,y,z);obj.scale.set(w,depth,h);
  obj.castShadow=!m.transparent;obj.receiveShadow=true;parent.add(obj);return obj
 }
 for(let j=0;j<count;j++){
  const moving=j>0&&j<count-1,sign=j===1?-1:1;
  const sash=new T.Group(),x=left+j*pitch;
  sash.position.set(x,y+(moving?.063:0),z);
  unit.add(sash);
  if(moving){
   sash.userData.start=x;sash.userData.travel=sign*(pitch-.072);
   panel(sash,d,pitch,0,h,.053);d.parts.push(sash)
  }
  const pane=box(sash,glass,pitch/2,0,h/2,pitch-.009,.008,h);
  if(!moving)pane.userData.isCollider=true;
  if(!moving){
   box(sash,metal,j===0?pitch:0,0,h/2,.043,.054,h);
   continue
  }
  for(const edge of [.014,pitch-.014])box(sash,metal,edge,0,h/2,.028,.046,h);
  const grip=sign<0?pitch-.071:.071;
  for(const face of [-1,1]){
   box(sash,metal,grip,face*.036,.937,.025,.021,.32);
   for(const a of [.811,1.063])box(sash,handle,grip,face*.019,a,.022,.036,.021)
  }
 }
 view.doors.push(d);
 return d
}
export function slide(d,ease){
 for(const p of d.parts)p.position.x=p.userData.start+p.userData.travel*ease
}
export {canClose} from './rooms.js';
