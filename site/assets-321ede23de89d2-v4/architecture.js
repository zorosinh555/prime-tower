import * as T from 'three';
import {Reflector} from './lib/Reflector.js';
const palette={
 bronze:0x251e1c,bark:0x3b2419,graphite:0x171618,grey:0x877e70,sand:0xc8b599,ivory:0xeadccb,peach:0xc09b80,
 steel:0x929898,teal:0x063336,gold:0xeeb76e,windows:0x41515b,asphalt:0x454344,granite:0x74675e,
 leaf:0x73a541,tree:0x527040,stone:0xf4dabe,soffit:0xc87536,led:0xffad53,pot:0xb47748,pink:0xf64b72
};
function stencil(text,w,h,fg,font,bg=null,maxAniso=8){
 const c=document.createElement('canvas');c.width=maxAniso<=4?768:1536;c.height=Math.round(c.width*h/w);
 const ctx=c.getContext('2d');
 if(bg){ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height)}
 ctx.fillStyle=fg;ctx.textBaseline='middle';ctx.textAlign='center';
 ctx.font=Math.round(c.height*.72)+'px '+font;ctx.fillText(text,c.width/2,c.height*.52,c.width*.94);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=maxAniso;
 return new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,alphaTest:.3,side:T.DoubleSide,toneMapped:false}))
}
function beamTexture(){
 const c=document.createElement('canvas');c.width=128;c.height=256;
 const ctx=c.getContext('2d');const a=ctx.createImageData(128,256);
 for(let y=0;y<256;y++)for(let x=0;x<128;x++){
  const h=Math.abs(y-128)/128,t=(x-63.5)/(10+h*51),p=4*(128*y+x);
  a.data.set([255,168,69,255*Math.exp(-t*t*1.6)*(1-h)**1.65],p)
 }
 ctx.putImageData(a,0,0);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 return new T.MeshBasicMaterial({map,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.87,side:T.DoubleSide})
}
export class Architecture{
 constructor(v){this.view=v;this.groups={};this.task=fetch('data/architecture.json').then(r=>r.json()).then(data=>this.data=data)}
 build(v){
  if(this.built)return;this.built=true;
  const mats={};
  for(const [k,color] of Object.entries(palette)){
   const mapName={stone:'Champagne limestone',soffit:'Smoked walnut   /   joinery',granite:'Formed concrete.001',graphite:'Nero   /   graphite marble',asphalt:'Bitumen.001'}[k];
   const mat=mats[k]=mapName?v.material(mapName).clone():new T.MeshStandardMaterial({roughness:.65});
   mat.color.setHex(color);
   if(k==='graphite')mat.color.setScalar(.74);
   if(k==='soffit')mat.color.setRGB(1.38,.84,.47);
   if(k==='led'){mat.emissive.setRGB(1,.49,.12);mat.emissiveIntensity=9}
   if(k==='bronze'||k==='steel'||k==='gold'){mat.metalness=.58;mat.roughness=.28}
   if(k==='windows'){mat.metalness=.45;mat.roughness=.17}
  }
  const leaf=v.material('tree_small_02_leaves').clone();leaf.side=T.DoubleSide;leaf.alphaTest=.35;leaf.transparent=false;leaf.color.setHex(0x91bf51);
  const shapes={box:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,16).rotateX(Math.PI/2),pot:new T.CylinderGeometry(.5,.36,1,20).rotateX(Math.PI/2),leaf:new T.PlaneGeometry(),tree:new T.IcosahedronGeometry(.5,1),bloom:new T.IcosahedronGeometry(.5,0)};
  let seed=26;const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
  const dummy=new T.Object3D();
  for(const [zone,rows] of Object.entries(this.data)){
   const container=this.groups[zone]=new T.Group(),batches=new Map();
   for(const a of rows){
    const id=a[0]+'/'+a[1];if(!batches.has(id))batches.set(id,[]);batches.get(id).push(a)
   }
   for(const batch of batches.values()){
    const [name,shape]=batch[0],count=shape==='leaf'?52:shape==='tree'?6:1;
    const inst=new T.InstancedMesh(shapes[shape],shape==='leaf'?leaf:mats[name],count*batch.length);
    inst.name=zone+' / '+name;inst.receiveShadow=true;inst.castShadow=name!=='led';
    let i=0;
    for(const [,,x,y,z,w,d,h,angle]of batch)for(let j=0;j<count;j++){
     dummy.position.set(x,y,z);dummy.scale.set(w,d,h);dummy.rotation.set(0,0,angle);
     if(shape==='leaf'||shape==='tree'){
      const a=rand()*6.283,r=rand()*.48,b=Math.sqrt(.26-r*r);
      dummy.position.x+=w*r*Math.cos(a);dummy.position.y+=d*r*Math.sin(a);dummy.position.z+=h*b*(rand()-.47);
      const scl=(shape==='tree'?.68:.34)*(.8+rand()*.42);dummy.scale.multiplyScalar(scl);dummy.rotation.set(rand()*3,rand()*3,a);
      inst.setColorAt(i,new T.Color(.45+rand()*.7,.56+rand()*.53,.44+rand()*.36))
     }
     dummy.updateMatrix();inst.setMatrixAt(i++,dummy.matrix)
    }
    container.add(inst)
   }
  }
  const maxAniso=v.mobile?4:8;
  for(const [text,h,z] of [['P R I M E',.79,4.20],['T  O  W  E  R',.34,3.80]]){
   const sign=stencil(text,5.72,h,'#ffcc84','Georgia',null,maxAniso);sign.rotation.order='ZXY';sign.rotation.set(Math.PI/2,0,Math.PI);sign.position.set(.15,14.421,z);this.groups.arcade.add(sign)
  }
  // Local contact shadows under the cars, independent of the camera.
  const pad=document.createElement('canvas');pad.width=pad.height=128;
  const ctx=pad.getContext('2d'),grad=ctx.createRadialGradient(64,64,1,64,64,64);
  grad.addColorStop(0,'rgba(0,0,0,.93)');grad.addColorStop(.62,'rgba(0,0,0,.78)');grad.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  const contact=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:new T.CanvasTexture(pad),transparent:true,depthWrite:false}));
  for(const [k,x,y,z,deg,l]of v.fittings.plan.cars){
   const o=contact.clone();o.scale.set(l*1.27,l*.645,1);o.rotation.z=deg*Math.PI/180;o.position.set(x,y,z+.008);
   this.groups[z<-1?'b1':'arcade'].add(o)
  }
  const beam=new T.Mesh(new T.PlaneGeometry(.94,1.62),beamTexture());
  for(const [x,y,w,d] of v.fittings.plan.columns)for(const sign of [-1,1]){
   const a=beam.clone();a.rotation.order='ZXY';a.rotation.set(Math.PI/2,0,w<d?sign*Math.PI/2:sign===1?Math.PI:0);
   a.position.set(x+(w<d?sign*(w/2+.008):0),y+(w<d?0:sign*(d/2+.008)),-1.205);
   this.groups.b1.add(a)
  }
  for(const y of [4.91,-10.38])for(const x of [-5.32,9.8,22.24])for(const s of [-1,1]){
   const label=stencil(x>15?'Exit   →':'↑    Lobby  |  Lift',2.46,.402,'#fff6e1','Arial','#063336',maxAniso);
   label.rotation.order='ZXY';label.rotation.set(Math.PI/2,0,s*Math.PI/2);
   label.position.set(x+s*.045,y,-.976);this.groups.b1.add(label)
  }
 }
 attach(v,city){
  city.add(this.groups.arcade);
  this.balconies=[];
  for(let i=0;i<14;i++){
   const floor=this.groups.facade.clone();floor.position.z=i*3.355;
   this.balconies.push(floor);city.add(floor)
  }
 }
 stack(selected,walk){
  this.balconies.forEach((o,i)=>o.visible=!selected||walk||i<selected-1)
 }
 parking(v){
  v.root.add(this.groups.b1);
  if(v.mobile)return;
  if(!this.reflector){
   const reflection=this.reflector=new Reflector(new T.PlaneGeometry(66.9,39.52),{textureWidth:512,textureHeight:320,clipBias:.0001,multisample:0});
   reflection.position.set(10.45,1.81,-3.446);
   reflection.material.uniforms.grain={value:v.material('Power trowelled concrete   /   resin seal.001').map};
   reflection.material.vertexShader='varying vec2 floorUv;\n'+reflection.material.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n floorUv=position.xy;');
   if(!reflection.material.vertexShader.includes('floorUv='))reflection.material.vertexShader=reflection.material.vertexShader.replace('vUv =','floorUv=position.xy; vUv =');
   reflection.material.fragmentShader='uniform sampler2D grain;varying vec2 floorUv;\n'+reflection.material.fragmentShader.replace('vec4 base = texture2DProj( tDiffuse, vUv );',`
    vec2 q=vUv.xy/vUv.w;
    float noise=texture2D(grain,floorUv*.29).r;
    q.y+=.032*(noise-.21);
    vec4 base=vec4(0.);
    for(int k=-4;k<=4;k++){base+=texture2D(tDiffuse,q+vec2(sin(float(k)*4.)*.001,float(k)*.003))*(5.-abs(float(k)))/25.;}
   `).replace('vec4( blendOverlay( base.rgb, color ), 1.0 )','vec4( base.rgb*vec3(1.,.91,.79), .14+.092*noise )');
   reflection.material.transparent=true;reflection.material.depthWrite=false;
   reflection.renderOrder=2;
   const origBefore=reflection.onBeforeRender;
   let tick=0;
   reflection.onBeforeRender=function(renderer,scene,camera){
    if(v.perfSkipMirror)return;
    if(++tick%2===0)return;
    origBefore.call(this,renderer,scene,camera)
   };
  }
  v.root.add(this.reflector)
 }
}
