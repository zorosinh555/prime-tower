import * as T from 'three';

// World-space broad phase for the short clearance rays. A frame can move
// at most 21 cm (including diagonal movement), then check 28 cm clearance.
// Pad each cell so one lookup covers all probes including the ground ray.
const cell=(x,y)=>Math.floor(x)+4096*Math.floor(y);
export class WalkGrid{
 constructor(meshes,staticCells,cooperative=false){
  this.cells=new Map();
  this.doors=[];
  this.a=new T.Vector3();this.b=new T.Vector3();this.c=new T.Vector3();
  this.point=new T.Vector3();
  if(staticCells){
   this.cells=staticCells.cells;this.triangles=staticCells.triangles;this.doors=meshes.filter(m=>m.userData.pivot);return
  }
  const task=this.build(meshes);
  if(cooperative)this.ready=this.schedule(task);
  else for(const _ of task){} // Synchronous path for offline model export.
 }
 async schedule(task){
  for(const _ of task){
   if(globalThis.scheduler?.yield)await scheduler.yield();
   else await new Promise(done=>setTimeout(done,0))
  }
 }
 *build(meshes){
  let slice=performance.now();
  // Keep one packed copy of each triangle. Cells share offsets into it.
  const count=meshes.reduce((n,m)=>n+(m.userData.pivot?0:m.geometry.index.count/3),0);
  const triangles=this.triangles=new Float32Array(count*11);
  let offset=0;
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
    triangles[offset]=lo;triangles[offset+1]=hi;
    a.toArray(triangles,offset+2);b.toArray(triangles,offset+5);c.toArray(triangles,offset+8);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const key=cell(x,y);
     let list=this.cells.get(key);
     if(!list){list=[];this.cells.set(key,list)}
     list.push(offset)
    }
    offset+=11;
    if((offset&32767)===0&&performance.now()-slice>7){yield;slice=performance.now()}
   }
  }
  for(const [key,list] of this.cells)this.cells.set(key,new Uint32Array(list))
 }
 select(pos){
  this.local=this.cells.get(cell(pos.x,pos.y));
  this.nearDoors=this.doors.filter(m=>m.parent.getWorldPosition(this.point).distanceToSquared(pos)<10)
 }
 distance(caster){
  const {ray,far}=caster,{a,b,c,point,local}=this;
  const lo=ray.origin.z+Math.min(0,ray.direction.z*far),hi=ray.origin.z+Math.max(0,ray.direction.z*far);
  let distance=Infinity;
  const data=this.triangles;
  if(local)for(let j=0;j<local.length;j++){
   const i=local[j];
   if(data[i]>hi||data[i+1]<lo)continue;
   a.fromArray(data,i+2);b.fromArray(data,i+5);c.fromArray(data,i+8);
   if(ray.intersectTriangle(a,b,c,false,point))distance=Math.min(distance,point.distanceTo(ray.origin))
  }
  if(this.nearDoors.length)distance=Math.min(distance,caster.intersectObjects(this.nearDoors,false)[0]?.distance??Infinity);
  return distance<=far?distance:Infinity
 }
}
