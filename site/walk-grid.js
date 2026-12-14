import * as T from 'three';

// World-space broad phase for the short clearance rays. A frame can move
// at most 21 cm (including diagonal movement), then check 28 cm clearance.
// Pad each cell so one lookup covers all probes including the ground ray.
const cell=(x,y)=>Math.floor(x)+4096*Math.floor(y);
export class WalkGrid{
 constructor(meshes){
  this.cells=new Map();
  this.doors=[];
  this.a=new T.Vector3();this.b=new T.Vector3();this.c=new T.Vector3();
  this.point=new T.Vector3();
  const {a,b,c}=this;
  for(const mesh of meshes){
   if(mesh.userData.pivot){this.doors.push(mesh);continue}
   const {attributes,index}=mesh.geometry;
   const p=attributes.position,ii=index.array;
   for(let i=0;i<ii.length;i+=3){
    a.fromBufferAttribute(p,ii[i]).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(p,ii[i+1]).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(p,ii[i+2]).applyMatrix4(mesh.matrixWorld);
    const x0=Math.floor(Math.min(a.x,b.x,c.x)-.62),x1=Math.floor(Math.max(a.x,b.x,c.x)+.62);
    const y0=Math.floor(Math.min(a.y,b.y,c.y)-.62),y1=Math.floor(Math.max(a.y,b.y,c.y)+.62);
    const lo=Math.min(a.z,b.z,c.z),hi=Math.max(a.z,b.z,c.z);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const key=cell(x,y);
     let list=this.cells.get(key);
     if(!list){list=[];this.cells.set(key,list)}
     list.push(lo,hi,a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
    }
   }
  }
  for(const [key,list] of this.cells)this.cells.set(key,new Float32Array(list))
 }
 select(pos){
  this.local=this.cells.get(cell(pos.x,pos.y));
  this.nearDoors=this.doors.filter(m=>m.parent.getWorldPosition(this.point).distanceToSquared(pos)<10)
 }
 distance(caster){
  const {ray,far}=caster,{a,b,c,point,local}=this;
  const lo=ray.origin.z+Math.min(0,ray.direction.z*far);
  let distance=Infinity;
  if(local)for(let i=0;i<local.length;i+=11){
   if(local[i]>ray.origin.z||local[i+1]<lo)continue;
   a.fromArray(local,i+2);b.fromArray(local,i+5);c.fromArray(local,i+8);
   if(ray.intersectTriangle(a,b,c,false,point))distance=Math.min(distance,point.distanceTo(ray.origin))
  }
  if(this.nearDoors.length)distance=Math.min(distance,caster.intersectObjects(this.nearDoors,false)[0]?.distance??Infinity);
  return distance<=far?distance:Infinity
 }
}
