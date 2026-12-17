import {model} from './models.js';
import {panel} from './access.js';
import {getGlbFastEntry,loadFastGlbMaterial} from './mobile.js';
import {fetchGunzipProgress} from './progress.js';
import * as T from 'three';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {MeshoptDecoder} from './lib/meshopt_decoder.module.js';

const vector=(...a)=>new T.Vector3(...a);
// A view of the same UVs and normals for distant instances. No geometry
// decimation runs in the browser. Both distances share the source material.
async function small(k,onProgress){
 const buf=await fetchGunzipProgress('models/'+k+'.bin',{onProgress});
 const [n,count]=new Uint32Array(buf,0,2),g=new T.BufferGeometry();
 let p=8;
 for(const [name,w] of [['position',3],['normal',3],['uv',2]]){
  g.setAttribute(name,new T.BufferAttribute(new Float32Array(buf,p,w*n),w));p+=w*n*4;
 }
 g.setIndex(new T.BufferAttribute(new Uint32Array(buf,p,count),1));g.computeBoundingSphere();return g
}
export class Fittings{
 constructor(view){
  this.view=view;this.records={};this.instances=[];this.loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  this.layout=Promise.all(['fittings','access'].map(k=>fetch('data/'+k+'.json').then(r=>r.json()))).then(([a,b])=>{this.plan=a;this.access=b});
  this.center=vector();
  this._lastCam=new T.Vector3(1e9,1e9,1e9);this._lastWalk=null;
 }
 async load(k,meter){
  if(this.records[k])return this.records[k];
  const setupMaterial=(m)=>{
   for(const tex of new Set([m.map,m.normalMap,m.roughnessMap,m.metalnessMap])){
    if(tex)tex.anisotropy=Math.min(this.view.mobile?8:12,this.view.r.capabilities.getMaxAnisotropy())
   }
   m.envMapIntensity=k==='door'?.86:1.15;
   if(k!=='door'){
    m.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(cameraPosition.z<0.){
       vec3 R=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
       vec3 P=cameraPosition-inverseTransformDirection(normalize(vViewPosition),viewMatrix)*length(vViewPosition);
       vec2 L=P.xy+R.xy*max(.04,-.73-P.z)/max(.08,R.z);
       float d=min(min(abs(L.y-6.17),abs(L.y+3.95)),min(abs(L.y+11.13),abs(L.y-14.57)));
       float a=max(0.,abs(mod(L.x+7.7,7.65)-3.825)-1.);
       float glow=exp(-d*d*16.-a*a*8.)*smoothstep(.04,.32,R.z);
       outgoingLight+=vec3(.85,.68,.46)*glow*(1.-roughnessFactor);
      }
      #include <opaque_fragment>`)
    }
   }
  };
  if(!this.view.original){
   return this.records[k]=(async()=>{
    const tLow=meter?.track('fit-low:'+k,1,'Loading fittings');
    const tFar=meter?.track('fit-far:'+k,.25,'Loading fittings');
    const tMat=meter?.track('fit-mat:'+k,.5,'Loading fitting textures');
    await this.layout;
    const [low,far,entry]=await Promise.all([small(k,tLow),small(k+'-far',tFar),getGlbFastEntry(k)]);
    const m=entry?await loadFastGlbMaterial(entry,T,{anisotropy:Math.min(this.view.mobile?8:12,this.view.r.capabilities.getMaxAnisotropy())}):
     (await model(this.loader,k,false)).scene.getObjectByProperty('isMesh',true).material;
    tMat?.(1);
    if(!low.boundingBox)low.computeBoundingBox();
    const dim=low.boundingBox.getSize(vector()),ctr=low.boundingBox.getCenter(vector());
    setupMaterial(m);
    this[k]={full:low,low,far,m,dim,ctr}
   })()
  }
  return this.records[k]=Promise.all([model(this.loader,k,this.view.original),small(k),small(k+'-far'),this.layout]).then(([gltf,low,far])=>{
   const mesh=gltf.scene.getObjectByProperty('isMesh',true);
   const full=mesh.geometry,m=mesh.material;
   if(!full.boundingBox)full.computeBoundingBox();
   const dim=full.boundingBox.getSize(vector()),ctr=full.boundingBox.getCenter(vector());
   setupMaterial(m);
   this[k]={full,low,far,m,dim,ctr}
  })
 }
 async prepare(type,meter){
  if(type==='homes')return this.load('door',meter);
  if(this.view.mobile){
   for(const k of ['lamborgini','bmwm3','urus'])await this.load(k,meter);
   return
  }
  await Promise.all(['lamborgini','bmwm3','urus'].map(k=>this.load(k,meter)))
 }
 instance(k,root,length,angle,x,y,z,width,depth,pivot){
  const {low,full,far,m,ctr,dim}=this[k],door=k==='door';
  const obj=new T.Mesh(far,m);obj.name=k+'.glb';
  obj.rotation.order='ZXY';obj.rotation.x=Math.PI/2;obj.rotation.z=angle;
  if(door)obj.scale.set(depth/dim.x,length/dim.y,width/dim.z);
  else obj.scale.setScalar(length/dim.x);
  const anchor=ctr.clone();anchor.y-=dim.y/2;
  obj.position.set(x,y,z).sub(anchor.multiply(obj.scale).applyQuaternion(obj.quaternion));
  obj.receiveShadow=true;obj.castShadow=true;obj.raycast=()=>{};
  root.add(obj);
  this.instances.push({obj,full,low,far,door,pivot,pos:null});return obj
 }
 attach(doors,walk,base){
  this.instances=this.instances.filter(i=>i.obj.parent===this.view.city);
  this._lastWalk=null;
  for(const d of doors){
   const k=d.key.split(' ').pop(),height=this.plan.doors[k][1];
   const [pt,[x,y],sign,degrees]=this.plan.hinges[k];
   const pivot=d.parts[0];
   for(const p of d.parts.slice(1))p.removeFromParent();
   // Fill the reveal up to each stop, including reversed hinges.
   const len=Math.hypot(x,y),ux=x/len,uy=y/len;
   const opening=Math.hypot(...pivot.userData.end),inset=this.plan.hinges[k][5];
   for(const [offset,gap] of [[-inset/2,inset],[len+(opening-len-inset)/2,opening-len-inset]]){
    if(gap<=.004)continue;
    const trim=new T.Mesh(this.trim??=new T.BoxGeometry(),this.view.material('Smoked walnut   /   joinery'));
    trim.scale.set(gap+.006,.138,height);trim.rotation.z=Math.atan2(y,x);
    trim.position.set(pt[0]+offset*ux,pt[1]+offset*uy,4.02+height/2);
    trim.userData.isCollider=true;trim.receiveShadow=true;pivot.parent.add(trim)
   }
   const lintel=new T.Mesh(this.trim??=new T.BoxGeometry(),this.view.material('Smoked walnut   /   joinery'));
   lintel.scale.set(opening+.006,.138,.014);lintel.rotation.z=Math.atan2(y,x);
   lintel.position.set(pt[0]+(opening/2-inset)*ux,pt[1]+(opening/2-inset)*uy,4.02+height-.004);
   lintel.userData.isCollider=true;lintel.receiveShadow=true;pivot.parent.add(lintel);
   pivot.clear();pivot.position.set(...pt,4.02);
   d.sign=sign;d.max=degrees*Math.PI/180;d.parts=[pivot];
   panel(pivot,d,x,y,height,.108);
   this.instance('door',pivot,height-.023,Math.atan2(y,x)+Math.PI/2,x*.5,y*.5,.014,Math.hypot(x,y),.108,d);
  }
  if(base){
   for(const [k,x,y,z,deg,l] of this.plan.cars)if(z<-1){
    const obj=this.instance(k,this.view.root,l,deg*Math.PI/180,x,y,z);
    const {dim}=this[k],width=l*dim.z/dim.x;
    const proxy=new T.Mesh(new T.BoxGeometry(l*.96,width*.94,l*dim.y/dim.x),this.view.material('Gunmetal'));
    proxy.position.set(x,y,z+l*dim.y/dim.x/2);proxy.rotation.z=obj.rotation.z;
    proxy.visible=false;proxy.userData.isCollider=true;proxy.userData.temp=true;this.view.root.add(proxy)
   }
  }
 }
 road(city){
  for(const [k,x,y,z,deg,l] of this.plan.cars)if(z> -1&&this[k])this.instance(k,city,l,deg*Math.PI/180,x,y,z)
 }
 update(camera,walk){
  if(!walk){
   if(this._lastWalk!==false){
    this._lastWalk=false;
    for(const it of this.instances)it.obj.geometry=it.far;
   }
   return
  }
  if(this._lastWalk===true&&camera.position.distanceToSquared(this._lastCam)<0.09)return;
  this._lastWalk=true;
  this._lastCam.copy(camera.position);
  camera.updateMatrixWorld();
  const hi=this.view.original?4.84:0;
  const mid=this.view.original?20.25:9;
  for(const it of this.instances){
   const {obj,door,full,low,far,pivot}=it;
   if(!it.pos||(pivot&&pivot.angle!==0&&pivot.angle!==1)){
    it.pos=(it.pos??new T.Vector3());
    obj.getWorldPosition(it.pos);
   }
   const dist=camera.position.distanceToSquared(it.pos);
   obj.geometry=dist<(door?hi:49)?full:dist<(door?mid:324)?low:far
  }
 }
}

