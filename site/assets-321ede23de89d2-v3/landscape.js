import * as T from 'three';

// Keep the detailed tree trunks from Blender. Rebuild the crowns with instanced
// sprigs so that decimation does not leave sparse individual triangles.
export function canopy(group,trees,material,detail=290){
 const twig=new T.PlaneGeometry(.69,.59);
 const leaves=new T.InstancedMesh(twig,material,trees.length*detail);
 leaves.receiveShadow=true;leaves.castShadow=true;
 let seed=8363;
 const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
 const dummy=new T.Object3D(),parent=new T.Matrix4();
 for(const [i,t] of trees.entries()){
  parent.fromArray(t.matrix);
  for(let k=0;k<detail;k++){
   const a=random()*2*Math.PI,z=random()*2-1,r=Math.sqrt(1-z*z)*Math.cbrt(random())*(1+.14*Math.sin(a*4+z*2));
   dummy.position.set(1.52*Math.cos(a)*r,1.42*Math.sin(a)*r,3.29+1.15*z);
   dummy.rotation.set(random()*3.14,random()*3.14,random()*3.14);
   dummy.scale.setScalar((.68+.7*random())*(detail<160?1.7:1));
   dummy.updateMatrix();
   leaves.setMatrixAt(i*detail+k,new T.Matrix4().multiplyMatrices(parent,dummy.matrix));
   leaves.setColorAt(i*detail+k,new T.Color(.81+random()*.51,.88+random()*.38,.72+random()*.4));
  }
 }
 group.add(leaves)
}
export function horizon(city,leaf,road){
 const trees=[];
 for(let j=0;j<165;j++){
  const a=2.4*j,r=54+Math.sin(8.09*j)*14+Math.cos(3*j)*5;
  let x=Math.cos(a)*r*1.57,y=Math.sin(a)*r;
  if(y>19&&y<47)y+=32;
  if(y>0&&Math.abs(x)<35)continue;
  const scale=2.1+.93*Math.cos(j*.62);
  const t=new T.Matrix4().makeScale(scale,scale,scale);t.setPosition(x,y,-.25);trees.push({matrix:t.toArray()})
 }
 canopy(city,trees,leaf,98);
 const trunks=new T.InstancedMesh(new T.CylinderGeometry(.053,.124,3.2,5).rotateX(Math.PI/2).translate(0,0,1.6),new T.MeshStandardMaterial({color:0x503d30}),trees.length);
 trees.forEach((t,i)=>trunks.setMatrixAt(i,new T.Matrix4().fromArray(t.matrix)));city.add(trunks);
 const lane=new T.PlaneGeometry(400,19.6);
 const uv=lane.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*400,uv.getY(i)*19.6);
 const asphalt=new T.Mesh(lane,road);asphalt.position.set(0,33.5,-.085);asphalt.receiveShadow=true;city.add(asphalt);
 const strip=new T.Mesh(new T.BoxGeometry(400,2.2,.18),new T.MeshStandardMaterial({color:0xb8b2a5}));
 strip.position.set(0,44.5,-.07);city.add(strip)
}
