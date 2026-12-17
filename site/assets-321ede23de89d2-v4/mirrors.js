import * as T from 'three';
import {Reflector} from './lib/Reflector.js';

// Capture only the closest visible mirror at capped resolution & 60+ FPS budget.
export class Mirrors {
 constructor(){
  this.items=[];
  this.frustum=new T.Frustum();
  this.matrix=new T.Matrix4();
  this.toEye=new T.Vector3();
  this.up=new T.Vector3(0,0,1);
  this._tick=0;
  this._lastBest=null;
  this._renderedThisCam=false;
 }
 clear(){
  for(const {surface} of this.items){
   surface.dispose();surface.geometry.dispose();surface.removeFromParent()
  }
  this.items.length=0;this._lastBest=null;this._renderedThisCam=false
 }
 install(view){
  const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
  const constrained=ios||(navigator.deviceMemory&&navigator.deviceMemory<=2);
  if(constrained){
   for(const mesh of view.mirrorMeshes){
    const m=mesh.material;
    if(!m||m.userData?._mirrorTuned)continue;
    const screen=m.name?.endsWith('Display glass');
    const tuned=m.clone();
    tuned.color.setHex(screen?0x0a0d12:0x3b4148);
    tuned.roughness=screen?.12:.06;
    tuned.metalness=screen?.85:.92;
    tuned.envMapIntensity=.85;
    tuned.userData._mirrorTuned=true;
    mesh.material=tuned;
   }
   return;
  }
  view.root.updateMatrixWorld(true);
  const w=view.mobile?256:512,h=view.mobile?192:320;
  for(const mesh of view.mirrorMeshes){
   const box=new T.Box3().setFromObject(mesh);
   const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
   const width=Math.max(size.x,size.y),depth=Math.min(size.x,size.y);
   const screen=mesh.material.name.endsWith('Display glass');
   if(depth>.02||width>(screen?1.7:1.2)||size.z<.2)continue;
   const normal=new T.Vector3(+(size.x<size.y),+(size.y<size.x),0);
   const shape=depth<.001?new T.CircleGeometry(width/2,48):new T.PlaneGeometry(width,size.z);
   const surface=new Reflector(shape,{textureWidth:w,textureHeight:h,multisample:0,color:0xb5b5b5,clipBias:.0003});
   if(screen){
    surface.material.fragmentShader=surface.material.fragmentShader.replace('blendOverlay( base.rgb, color )','vec3(.008,.011,.016)+min(base.rgb,vec3(2.))*0.054');
   }
   // PlaneGeometry's local Y must align with world Z.
   surface.up.copy(this.up);
   surface.layers.set(1);
   const render=surface.onBeforeRender;
   const self=this;
   surface.onBeforeRender=function(renderer,scene,camera){
    if(view.perfSkipMirror)return;
    if(++self._tick%2===0&&self._renderedThisCam)return;
    self._renderedThisCam=true;
    this.getReflectionCamera(camera).layers.set(0);
    render.call(this,renderer,scene,camera)
   };
   view.root.add(surface);
   this.items.push({mesh,surface,center,normal,depth})
  }
  view.camera.layers.enable(1)
 }
 update(camera,skip){
  if(skip){
   for(const {surface,mesh} of this.items){surface.visible=false;mesh.visible=true}
   return
  }
  camera.updateMatrixWorld();
  this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  let best=null,bestD2=64;
  for(const item of this.items){
   const d2=this.toEye.subVectors(camera.position,item.center).lengthSq();
   item.surface.visible=false;item.mesh.visible=true;
   if(d2<bestD2&&this.frustum.intersectsObject(item.mesh)){bestD2=d2;best=item}
  }
  if(!best)return;
  const {surface,mesh,center,normal,depth}=best;
  const delta=this.toEye.subVectors(camera.position,center);
  surface.visible=true;mesh.visible=false;
  if(best!==this._lastBest){this._lastBest=best;this._renderedThisCam=false}
  if(delta.dot(normal)<0)normal.negate();
  surface.position.copy(center).addScaledVector(normal,depth*.5+.0003);
  surface.lookAt(this.toEye.copy(center).add(normal))
 }
}
