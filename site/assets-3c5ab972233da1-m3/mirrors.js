import * as T from 'three';
import {Reflector} from './lib/Reflector.js';

// Capture only the room in front of each mirror. Keep each plane separate,
// including when the apartment is mirrored by a negative parent scale.
export class Mirrors {
 constructor(){
  this.items=[];
  this.frustum=new T.Frustum();
  this.matrix=new T.Matrix4();
  this.toEye=new T.Vector3();
  this.up=new T.Vector3(0,0,1);
 }
 clear(){
  for(const {surface} of this.items){
   surface.dispose();surface.geometry.dispose();surface.removeFromParent()
  }
  this.items.length=0
 }
 install(view){
  if(view.mobile)return;
  view.root.updateMatrixWorld(true);
  for(const mesh of view.mirrorMeshes){
   const box=new T.Box3().setFromObject(mesh);
   const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
   const width=Math.max(size.x,size.y),depth=Math.min(size.x,size.y);
   const screen=mesh.material.name.endsWith('Display glass');
   if(depth>.02||width>(screen?1.7:1.2)||size.z<.2)continue;
   const normal=new T.Vector3(+(size.x<size.y),+(size.y<size.x),0);
   const shape=depth<.001?new T.CircleGeometry(width/2,64):new T.PlaneGeometry(width,size.z);
   const surface=new Reflector(shape,{textureWidth:896,textureHeight:576,multisample:0,color:0xb5b5b5,clipBias:.0003});
   if(screen){
    surface.material.fragmentShader=surface.material.fragmentShader.replace('blendOverlay( base.rgb, color )','vec3(.008,.011,.016)+min(base.rgb,vec3(2.))*0.054');
   }
   // PlaneGeometry's local Y must align with world Z.
   surface.up.copy(this.up);
   surface.layers.set(1);
   const render=surface.onBeforeRender;
   surface.onBeforeRender=function(renderer,scene,camera){
    this.getReflectionCamera(camera).layers.set(0);
    render.call(this,renderer,scene,camera)
   };
   view.root.add(surface);
   this.items.push({mesh,surface,center,normal,depth})
  }
  view.camera.layers.enable(1)
 }
 update(camera){
  camera.updateMatrixWorld();
  this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  for(const {surface,mesh,center,normal,depth} of this.items){
   const delta=this.toEye.subVectors(camera.position,center);
   // Outside the reach of the apartment's sight lines, skip the extra pass.
   surface.visible=delta.lengthSq()<81&&this.frustum.intersectsObject(mesh);
   mesh.visible=!surface.visible;
   if(!surface.visible)continue;
   if(delta.dot(normal)<0)normal.negate();
   surface.position.copy(center).addScaledVector(normal,depth*.5+.0003);
   surface.lookAt(this.toEye.copy(center).add(normal))
  }
 }
}
