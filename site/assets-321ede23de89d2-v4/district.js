import * as T from 'three';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {MeshoptDecoder} from './lib/meshopt_decoder.module.js';
import {loadBitmap,shrinkTexture,resolveMapUrl,yieldFrame} from './mobile.js';
import {fetchGunzipProgress} from './progress.js';

// The same surface buffers and placements feed Blender and the interactive scene.
export async function district(view,meter) {
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), images=new T.TextureLoader(), pending=[];
 const mobile=!!view.mobile;
 const tJson=meter?.track('dist:json',0.3,'Loading site layout');
 const tBin=meter?.track('dist:bin',3.0,'Loading site terrain');
 const tApt=meter?.track('dist:apt',1.0,'Loading surrounding buildings');
 const tWork=meter?.track('dist:work',1.8,'Loading site structures');
 let layout,buf,apartments,works;
 if(mobile){
  layout=await fetch('data/district.json').then(r=>r.json());tJson?.(1);
  buf=await fetchGunzipProgress('data/district.bin',{expectedBytes:6602359,onProgress:tBin});
  apartments=await loader.loadAsync('models/outsideapartment.glb',e=>{if(e.total)tApt?.(e.loaded/e.total)}).catch(e=>{console.warn('outsideapartment skipped:',e);return null});tApt?.(1);
  works=await loader.loadAsync('models/underconstructionbuilding.glb',e=>{if(e.total)tWork?.(e.loaded/e.total)}).catch(e=>{console.warn('underconstructionbuilding skipped:',e);return null});tWork?.(1);
  for(const asset of [apartments,works]){
   const m=asset?.scene?.getObjectByProperty('isMesh',true)?.material;
   if(m){
    shrinkTexture(m.map,1024);
    shrinkTexture(m.normalMap,512);
    shrinkTexture(m.roughnessMap,512);
    if(m.metalnessMap&&m.metalnessMap!==m.roughnessMap)shrinkTexture(m.metalnessMap,512);
    for(const tx of new Set([m.map,m.normalMap,m.roughnessMap,m.metalnessMap]))if(tx)tx.anisotropy=Math.min(8,view.r.capabilities.getMaxAnisotropy())
   }
  }
 }else{
  [layout,buf,apartments,works]=await Promise.all([
   fetch('data/district.json').then(r=>{tJson?.(1);return r.json()}),
   fetchGunzipProgress('data/district.bin',{expectedBytes:6602359,onProgress:tBin}),
   loader.loadAsync('models/outsideapartment.glb',e=>{if(e.total)tApt?.(e.loaded/e.total)}).catch(e=>{console.warn('outsideapartment skipped:',e);return null}).then(a=>{tApt?.(1);return a}),
   loader.loadAsync('models/underconstructionbuilding.glb',e=>{if(e.total)tWork?.(e.loaded/e.total)}).catch(e=>{console.warn('underconstructionbuilding skipped:',e);return null}).then(a=>{tWork?.(1);return a})
  ]);
 }
 const root=new T.Group();root.name='Mapped neighbourhood';
 const maps={};
 function texture(file,colour=false,repeat=1,repeatY=repeat){
  const key=[file,colour,repeat,repeatY].join(':');
  if(maps[key])return maps[key];
  const map=new T.Texture();
  if(mobile){
   const cap=file==='district_ground.jpg'?2048:colour?1024:512;
   map.flipY=false;
   pending.push(resolveMapUrl(file,true).then(url=>loadBitmap(url,{maxDim:cap,flipY:true,queue:true})).then(im=>{map.image=im;map.needsUpdate=true}));
  }else{
   pending.push(images.loadAsync('maps/'+file).then(t=>{map.image=t.image;map.needsUpdate=true}));
  }
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=colour?T.SRGBColorSpace:T.NoColorSpace;
  map.repeat.set(repeat,repeatY);
  map.anisotropy=Math.min(mobile?8:12,view.r.capabilities.getMaxAnisotropy());
  return maps[key]=map
 }
 const mat=(params={})=>new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.98,...params});
 const leaf=(key,normal)=>mat({
  map:texture(key+'.jpg',true),alphaMap:texture(key+'_a.png'),alphaTest:.39,
  alphaToCoverage:true,normalMap:normal?texture(normal+'.jpg'):null,normalScale:new T.Vector2(.38,.38)
 });
 const mats={
  soil:mat({color:0xc3c2af,map:texture('district_ground.jpg',true),normalMap:texture('district_relief.jpg',false,288,176),normalScale:new T.Vector2(.73,.73)}),
  road:mat({map:texture('asphalt_02_d.webp',true),normalMap:texture('asphalt_02_n.webp'),roughnessMap:texture('asphalt_02_r.webp'),color:0xaaa8a8}),
  pad:mat({map:texture('district_micro.jpg',true),color:0xffe9cf}),
  line:mat({color:0xece6d9}),kerb:mat({color:0xcdc3b6}),
  rye:mat({roughness:.78}),blade:mat({color:0xd9e6b9}),weed:leaf('district_weed'),leaves:leaf('district_green','district_veins'),
  sprig:mat({map:texture('tree_small_02_leaves_diff.webp',true),alphaMap:texture('tree_small_02_leaves_alpha.webp'),alphaTest:.32,alphaToCoverage:true}),
  bark:mat({map:texture('district_bark.jpg',true)}),pebble:mat({color:0xe2ceb2,map:texture('district_mud.jpg',true)})
 };
 const detail=texture('district_mud.jpg',true),herbs=texture('leafy_grass_d.webp',true);
 // Close range ground grain is locked to world space. Distance filtering suppresses sparkle.
 mats.soil.onBeforeCompile=s=>{
  s.uniforms.grainMap={value:detail};s.uniforms.herbs={value:herbs};
  s.fragmentShader='uniform sampler2D grainMap, herbs;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   vec3 grain=texture2D(grainMap,vMapUv*vec2(367.,224.)).rgb;
   vec3 herbage=texture2D(herbs,vMapUv*vec2(540.,330.)).rgb;
   float nearby=1.-smoothstep(8.,38.,length(vViewPosition));
   grain=mix(vec3(.17,.135,.086),mix(grain*1.3,herbage,.49),nearby);
   diffuseColor.rgb*=clamp(1.+(grain-vec3(.17,.135,.086))*7.6,.42,1.68);`);
 };
 // Share vertex, normal, UV and colour buffers. Split only the index list so
 // WebGL can reject terrain outside each camera (including mirror views).
 function terrain(g,matrices){
  const a=g.index.array,p=g.attributes.position,tiles=new Map(),v=new T.Vector3();
  const key=i=>Math.floor(p.getX(i)/128)*65536+Math.floor(p.getY(i)/128);
  for(let i=0;i<a.length;i+=3){
   const id=key(a[i]);
   let t=tiles.get(id);
   if(!t){t={count:0,box:new T.Box3()};tiles.set(id,t)}
   t.count+=3
  }
  for(const t of tiles.values()){t.index=new Uint32Array(t.count);t.count=0}
  for(let i=0;i<a.length;i+=3){
   const t=tiles.get(key(a[i]));
   for(let j=i;j<i+3;j++){
    t.index[t.count++]=a[j];t.box.expandByPoint(v.fromBufferAttribute(p,a[j]))
   }
  }
  for(const t of tiles.values()){
   const part=new T.BufferGeometry();part.attributes=g.attributes;
   part.setIndex(new T.BufferAttribute(t.index,1));
   part.boundingBox=t.box;part.boundingSphere=t.box.getBoundingSphere(new T.Sphere());
   batch('base soil',part,mats.soil,matrices,false)
  }
 }
 const batches={};
 function batch(name,g,m,items,shadows){
  const inst=new T.InstancedMesh(g,m,items.length);
  inst.name=name;inst.raycast=()=>{};inst.receiveShadow=true;inst.castShadow=shadows;
  for(let i=0;i<items.length;i++)inst.setMatrixAt(i,items[i]);
  if(name.startsWith('rye'))inst.userData.groundCover=true;
  if(/^(tuft|stone)/.test(name))inst.userData.micro=true;
  inst.matrixAutoUpdate=false;root.add(inst);return inst
 }
 const tmp=new T.Object3D();
 let tYield=performance.now();
 for(const [name,type,offset,count,n] of layout.geo){
  const g=new T.BufferGeometry();
  const array=new Float32Array(buf,offset,count*8);
  const data=new T.InterleavedBuffer(array,8);
  for(const [attr,len,off] of [['position',3,0],['uv',2,3],['color',3,5]])g.setAttribute(attr,new T.InterleavedBufferAttribute(data,len,off));
  g.setIndex(new T.BufferAttribute(new Uint32Array(buf,offset+count*32,n),1));g.computeVertexNormals();
  if(!batches[name]){
   const chunks=batches[name]={};
   for(const [x,y,z,s,a,t] of layout.instances[name]){
    const span=name.startsWith('tuft')?48:135;
    const tile=name==='base'?'all':Math.floor(x/span)+'_'+Math.floor(y/span);
    tmp.position.set(x,y,z);tmp.rotation.set(0,0,a);tmp.scale.set(s,s,s*t);tmp.updateMatrix();
    (chunks[tile]??=[]).push(tmp.matrix.clone())
   }
  }
  if(type==='soil'){terrain(g,batches[name].all);continue}
  for(const matrices of Object.values(batches[name]))batch(name+' '+type,g,mats[type],matrices,name!=='base'&&!name.startsWith('stone')&&!name.startsWith('tuft'));
  if(performance.now()-tYield>8){await yieldFrame();tYield=performance.now()}
 }
 for(const [isWorks,asset] of [[true,works],[false,apartments]]){
  const mesh=asset?.scene?.getObjectByProperty('isMesh',true);
  if(!mesh)continue;
  const g=mesh.geometry;
  g.rotateX(Math.PI/2);g.computeBoundingBox();const box=g.boundingBox;
  const c=box.getCenter(new T.Vector3()),length=box.max.y-box.min.y;
  g.translate(-c.x,-c.y,-box.min.z);
  const byGroup={};
  for(const [area,x,y,l,a] of layout.buildings)if((area==='works')===isWorks){
   tmp.position.set(x,y,-.115);tmp.rotation.set(0,0,a);tmp.scale.setScalar(l/length);tmp.updateMatrix();
   (byGroup[area]??=[]).push(tmp.matrix.clone())
  }
  const url='models/'+(isWorks?'underconstructionbuilding':'outsideapartment')+'-far.bin';
  const r=await fetch(url),indices=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const far=new T.BufferGeometry();far.attributes=g.attributes;
  far.setIndex(new T.BufferAttribute(new Uint32Array(indices),1));far.computeBoundingSphere();
  for(const [zone,items] of Object.entries(byGroup)){
   items.sort((a,b)=>a.elements[12]-b.elements[12]);
   for(let i=0;i<items.length;i+=4){
    const inst=batch(zone,g,mesh.material,items.slice(i,i+4),true);
    inst.userData.detail=g;inst.userData.far=far
   }
  }
 }
 await Promise.all(pending);
 return root
}
