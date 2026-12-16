import {Radiance,framing} from './radiance.js';
import {isLowMemory} from './mobile.js';
import * as T from 'three';

// Frame a Cycles equirectangular view with a perspective camera.
export class Panorama {
 constructor(canvas){
  this.canvas=canvas;
  const mobile=isLowMemory();
  const r=this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  this.loader=new Radiance(r);
  this.scene=new T.Scene();
  this.camera=new T.PerspectiveCamera(65,1,.1,12);
  const geo=new T.SphereGeometry(6,mobile?128:320,mobile?64:160);geo.scale(-1,1,1);
  this.surface=new T.MeshBasicMaterial({transparent:true});
  this.scene.add(new T.Mesh(geo,this.surface));
  this.position=null;
  this.cursorMode=true;this.cursorNX=0;this.cursorNY=0;this.cursorActive=false;this.lastCursor=null;
  canvas.onpointerdown=e=>{
   canvas.setPointerCapture(e.pointerId);this.position=[e.clientX,e.clientY,e.pointerType];this.auto=false;
   this.onDrag?.()
  };
  canvas.onlostpointercapture=()=>this.position=null;
  canvas.onpointermove=e=>{
   if(this.position){
    const dx=e.clientX-this.position[0],dy=e.clientY-this.position[1];
    const s=e.pointerType==='mouse'?1:-1;
    this.az+=s*dx*.004;this.alt-=s*dy*.004;
    this.alt=Math.max(-1.42,Math.min(this.alt,1.42));this.position=[e.clientX,e.clientY,e.pointerType];this.render();
    return
   }
   if(e.pointerType==='mouse'&&this.cursorMode){
    this.auto=false;
    this.cursorNX=(e.clientX/innerWidth-.5)*2;this.cursorNY=(e.clientY/innerHeight-.5)*2;
    this.cursorActive=true;
    if(this.lastCursor){
     this.az+=(e.clientX-this.lastCursor[0])*.0028;
     this.alt=Math.max(-1.42,Math.min(this.alt-(e.clientY-this.lastCursor[1])*.0022,1.42));
     this.render()
    }
    this.lastCursor=[e.clientX,e.clientY]
   }
  };
  canvas.onpointerleave=()=>{this.cursorActive=false;this.lastCursor=null};
  canvas.onwheel=e=>{e.preventDefault();this.camera.fov=Math.min(92,Math.max(32,this.camera.fov+e.deltaY*.03));this.camera.updateProjectionMatrix();this.render()};
  this.resize()
 }
 resize(){
  this.renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  this.renderer.setSize(innerWidth,innerHeight,false);
  this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.render()
 }
 render(){
  if(!this.surface.map)return;
  const a=this.az,b=this.alt;
  this.camera.lookAt(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b));
  this.renderer.render(this.scene,this.camera)
 }
 hide(){
  this.loader.cancel();this.canvas.hidden=true;this.auto=false;this.cursorActive=false;this.lastCursor=null;
  this.surface.map?.dispose();this.surface.map=null;this.key=null
 }
 show(n,flip,auto,pose){
  if(this.key===n){this.auto=auto;return}
  this.hide();this.key=n;this.auto=auto;
  pose??=framing(n,flip);
  this.camera.fov=pose.fov;this.camera.updateProjectionMatrix();
  this.az=pose.az;this.alt=pose.alt;
  this.loader.load(n,t=>{
   t.colorSpace=T.SRGBColorSpace;
   if(flip){t.repeat.x=-1;t.offset.x=1}
   this.surface.map=t;this.surface.needsUpdate=true;this.onReady?.(t.image.width);
   this.canvas.hidden=false;this.render()
  })
 }
 tick(dt){
  if(this.canvas.hidden)return;
  let dirty=false;
  if(this.auto){this.az+=dt*.055;dirty=true}
  else if(this.cursorMode&&this.cursorActive&&!this.position){
   if(Math.abs(this.cursorNX)>.20){
    const s=(Math.abs(this.cursorNX)-.20)/.80;
    this.az+=Math.sign(this.cursorNX)*Math.pow(s,1.45)*1.05*dt;dirty=true
   }
   if(Math.abs(this.cursorNY)>.34){
    const sy=(Math.abs(this.cursorNY)-.34)/.66;
    this.alt=Math.max(-1.42,Math.min(1.42,this.alt-Math.sign(this.cursorNY)*Math.pow(sy,1.45)*.5*dt));dirty=true
   }
  }
  if(dirty)this.render()
 }
}
