import {isIOS,isLowMemory,loadBitmap,resolveMapUrl,yieldFrame} from './mobile.js';
import {fetchGunzipProgress} from './progress.js';
import {installBalcony,slide} from './balcony.js';
import {canClose,extra,planRoom,amenityAt} from './rooms.js';
import {access,cutPanels} from './access.js';
import {glazing} from './reflections.js';
import {Architecture} from './architecture.js';
import {Fittings} from './fittings.js';
import {WalkGrid} from './walk-grid.js';
import {framing} from './radiance.js';
import {Mirrors} from './mirrors.js';
import {Interior} from './interior.js';
import {district} from './district.js';
import {canopy} from './landscape.js';
import * as T from 'three';
import {OrbitControls} from './lib/OrbitControls.js';
import {HDRLoader} from './lib/HDRLoader.js';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';

const V=(...a)=>new T.Vector3(...a), up=V(0,0,1), group=()=>new T.Group();
const get=async url=>{let r=await fetch(url);if(!r.ok)throw Error(url);return r};
const json=name=>get('data/'+name+'.json').then(r=>r.json());
const unpack=(name,onProgress,expectedBytes)=>fetchGunzipProgress('data/'+name+'.bin',{expectedBytes,onProgress});
const loadPack=async(name,meter)=>{
 const pPlan=meter?.track('pack:plan',0.6,'Loading floor layouts');
 const pBin=meter?.track('pack:'+name,name==='homes'?13.5:3.5,'Loading 3D geometry');
 const pLit=meter?.track('pack:lit:'+name,name==='homes'?6.8:5.3,'Loading baked lighting');
 const [plan,info,buf,lighting]=await Promise.all([
  name==='homes'?unpack('overview',pPlan,615233):null,
  json(name),
  unpack(name,pBin,name==='homes'?14268757:3632441),
  unpack(name==='homes'?'walk-light':'podium-light',pLit,name==='homes'?7124816:5512313)
 ]);
 const cache={},coarse=new Map();
 if(plan){
  const a=new Uint32Array(plan);
  for(let p=0;p<a.length;){const off=a[p++],n=a[p++];coarse.set(off,a.subarray(p,p+n));p+=n}
 }
 function geom([,offset,n,count]){
  if(cache[offset])return cache[offset];
  const g=new T.BufferGeometry(),a=new Float32Array(buf,offset,n*8);
  const p=new Float32Array(n*3),ns=new Float32Array(n*3),uv=new Float32Array(n*2);
  for(let j=0;j<n;j++){
   for(let i=0;i<3;i++){p[j*3+i]=a[j*8+i];ns[j*3+i]=a[j*8+i+3]}
   uv[j*2]=a[j*8+6];uv[j*2+1]=a[j*8+7];
  }
  for(const [name,array,size] of [['position',p,3],['normal',ns,3],['uv',uv,2]])g.setAttribute(name,new T.BufferAttribute(array,size));
  g.setIndex(new T.BufferAttribute(new Uint32Array(buf,offset+n*32,count),1));
  return cache[offset]=g;
 }
 return {info,geom,lighting,coarse};
};
const signs={1:[1,-1],2:[1,1],3:[1,1],4:[-1,1],5:[-1,-1]};
const ids=[1,2,3,4,5];
const COLLIDER_RE=/Perimeter|partitions|Floor plate|Stairwell|Foyer|Lift|Bath|Kitchen|TV and media|swing|Structural deck|Common plot|demising walls|Office & reading|Toddler room|Indoor games|Retail arcade|Banquet hall|Fitness suite|Shop [0-9]|cross-grooved|fridge|Balcony|West road & court/i;
const WALL_RADIAL_ANGLES=[0,Math.PI/4,Math.PI/2,3*Math.PI/4,Math.PI,-3*Math.PI/4,-Math.PI/2,-Math.PI/4];

export class Viewer{
 constructor(canvas,dirty){
  this.original=new URLSearchParams(location.search).get('quality')==='original';
  this.mobile=!this.original&&isLowMemory();
  this.isIOS=!this.original&&isIOS;
  this.constrained=!this.original&&(this.isIOS||(navigator.deviceMemory&&navigator.deviceMemory<=3));
  this.resScale=1;this.perfSkipMirror=false;
  this.canvas=canvas;this.dirty=dirty;
  const s=this.scene=new T.Scene(),cam=this.camera=new T.PerspectiveCamera(40,1,.12,260);
  cam.up.copy(up);cam.position.set(0,-23,45);
  const aa=!this.constrained;
  const r=this.r=new T.WebGLRenderer({canvas,alpha:true,antialias:aa,powerPreference:this.mobile?'default':'high-performance'});
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;r.shadowMap.autoUpdate=false;
  r.toneMapping=T.AgXToneMapping??T.ACESFilmicToneMapping;r.toneMappingExposure=1;
  const c=this.ctrl=new OrbitControls(cam,canvas);
  c.maxPolarAngle=1.46;c.enableDamping=true;c.dampingFactor=.09;c.rotateSpeed=.84;c.zoomSpeed=1.05;c.panSpeed=.88;
  c.addEventListener('change',()=>this.dirty());
  this.arch=new Architecture(this);this.fittings=new Fittings(this);this.root=group();s.add(this.root);
  this.ambient=new T.HemisphereLight(0xfff5e3,0xc5cbe2,1.35);this.ambient.position.copy(up);s.add(this.ambient);
  const sun=this.sun=new T.DirectionalLight(0xffedcf,2.6);sun.castShadow=true;
  const initShadow=this.constrained?512:this.mobile?1024:2048;
  sun.shadow.mapSize.set(initShadow,initShadow);sun.shadow.normalBias=.018;sun.shadow.bias=-.00015;sun.shadow.radius=2;
  s.add(sun,sun.target);
  this.interiors={homes:new Interior('walk',this.mobile,this.isIOS,this.original),podium:new Interior('podium',this.mobile,this.isIOS,this.original)};
  this.mirrors=new Mirrors();
  this.assets=[];
  this._skyProgress=0;
  if(this.constrained){
   this.skyReady=true;
  }else{
   this.assets.push(new HDRLoader().loadAsync('maps/sky.hdr',e=>{
    if(e.total)this._skyProgCb?.(e.loaded/e.total);
   }).then(t=>{
    this._skyProgCb?.(1);
    this.sky=t;t.mapping=T.EquirectangularReflectionMapping;s.environment=t;this.skyReady=true;this.background();dirty()
   }));
  }
  s.environmentRotation.x=Math.PI/2;s.backgroundRotation.x=Math.PI/2;
  this.overviews=new WeakMap();this.images=new Map();this.materials={};this.textures={};this.groups={};this.ray=new T.Raycaster();
  this.doors=[];this.colliders=[];this.mirrorMeshes=[];this.packs={};
  this._v1=V();this._v2=V();this._v3=V();this._next=V();this._lastShadowMs=0;
  this.resize();
 }
 resize(){
  const density=this.isIOS?Math.min(devicePixelRatio,1.35):this.mobile?Math.min(devicePixelRatio,1.65):Math.min(1.5,Math.max(1,devicePixelRatio));
  const maxPx=this.isIOS?1050000:this.mobile?1450000:2200000;
  const capDpr=Math.min(density,Math.max(1,Math.sqrt(maxPx/(innerWidth*innerHeight))));
  this.r.setPixelRatio(Math.max(0.85,capDpr*(this.resScale||1)));
  this.r.setSize(innerWidth,innerHeight,false);this.camera.aspect=innerWidth/innerHeight;
  this.camera.updateProjectionMatrix();
  if(this.aerial&&this.camera.position.z>540)this.frameMap();
  this.dirty()
 }
 texture(k,s,colour){
  if(!k)return null;
  const id=k+'-'+s+'-'+colour;
  if(this.textures[id])return this.textures[id];
  const t=new T.Texture();
  const cap=this.constrained?(colour?512:256):this.mobile?(colour?1024:512):(this.original?this.r.capabilities.maxTextureSize:(colour?2048:1024));
  const src=k+'-'+cap;
  if(!this.images.has(src)){
   const prog=this.meter?.track('tex:'+src,.22,'Loading material textures');
   const p=!this.original
    ?resolveMapUrl(k+'.webp',true).then(url=>loadBitmap(url,{maxDim:cap,flipY:true,queue:true,onProgress:f=>prog?.(f)}))
    :get('maps/'+k+'.webp').then(r=>r.blob()).then(async blob=>{
     const opts={imageOrientation:'flipY',colorSpaceConversion:'none'};
     const bmp=await createImageBitmap(blob,opts);
     if(Math.max(bmp.width,bmp.height)<=cap){prog?.(1);return bmp}
     const scale=cap/Math.max(bmp.width,bmp.height);
     const out=await createImageBitmap(blob,{...opts,resizeWidth:Math.round(bmp.width*scale),resizeHeight:Math.round(bmp.height*scale),resizeQuality:'high'});
     bmp.close();prog?.(1);return out
    });
   this.images.set(src,p)
  }
  this.imageSources??=new Map();
  if(!this.imageSources.has(src))this.imageSources.set(src,new T.TextureSource());
  t.source=this.imageSources.get(src);t.flipY=false;
  this.assets.push(this.images.get(src).then(im=>{t.image=im;t.needsUpdate=true}));
  t.colorSpace=colour?T.SRGBColorSpace:T.NoColorSpace;
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(s,s);
  t.anisotropy=Math.min(this.mobile?8:16,this.r.capabilities.getMaxAnisotropy());
  return this.textures[id]=t;
 }
 material(name){
  if(this.materials[name])return this.materials[name];
  const a=this.surfaces[name]||{c:[.65,.63,.61],r:.5,m:0};
  const c=new T.Color(Math.min(1,a.c[0]),Math.min(1,a.c[1]),Math.min(1,a.c[2])),s=a.s||1;
  const m=new T.MeshStandardMaterial({color:c,roughness:a.r,metalness:a.m,map:/^Chalk/.test(name)&&a.normalStrength?null:this.texture(a.d,s,true),normalMap:this.texture(a.n,s,false),normalScale:new T.Vector2().setScalar(a.normalStrength??.28)});
  if(a.rough){m.roughnessMap=this.texture(a.rough,s,false);m.roughness=a.normalStrength?1:Math.min(1,a.r*1.3+.08)}
  if(a.orm){m.metalnessMap=m.roughnessMap;m.metalness=a.orm}
  if(a.a){m.alphaMap=this.texture(a.a,s,false);m.alphaTest=.39;m.side=T.DoubleSide}
  if(a.glass){m.transparent=true;m.opacity=.128;m.depthWrite=false;m.roughness=.06;m.metalness=.81;m.envMapIntensity=1.7}
  if(name.startsWith('Fired clay')){m.normalScale.setScalar(.54);m.roughness=.72}
  if(name.startsWith('Power trowelled')){m.normalScale.setScalar(.24);m.roughness=.45}
  if(name==='Stall   /   light sealer.001')m.color.multiplyScalar(.65);
  if(name==='Petrol blue.001')m.color.setHex(0x0c4445);
  if(name==='Traffic amber.001')m.color.setHex(0xffa20a);
  if(name==='Formed concrete.001')m.color.setRGB(.72,.66,.57);
  if(name==='Anodised bronze.001')m.color.setHex(0x231d19);
  if(name==='Pipe   /   vermilion.001')m.color.setHex(0xae1b0b);
  if(a.e>1){m.emissive.copy(c);m.emissiveIntensity=a.e;if(/Cove/.test(name))m.emissive.setRGB(1,.76,.48)}
  if(/Mirror/i.test(name)){
   m.color.setHex(0xffffff);m.metalness=1.0;m.roughness=.025;
   m.envMapIntensity=.72;m.side=T.FrontSide;
  }else if(/Smoked walnut|Rift walnut|Honey oak|Natural oak/i.test(name)){
   m.roughness=Math.max(.48,m.roughness);m.envMapIntensity=.42;m.side=T.FrontSide;
  }else if(/Vitrified pearl|Nero/i.test(name)){
   m.roughness=a.normalStrength?1:Math.min(.16,Math.max(.08,a.r*.55));m.envMapIntensity=.82;m.side=T.FrontSide;
  }else if(/tweed|velvet|linen|cotton|Wool|Oat sofa|Flax|paper|Loop pile|Boucle|leaves|Plants_Set/i.test(name)){
   m.side=T.DoubleSide;
  }else{
   m.side=T.FrontSide;
  }
  if(a.a){m.side=T.DoubleSide;m.alphaToCoverage=true}
  if(/Black screen/.test(name)){m.color.setRGB(.009,.011,.015);m.roughness=.19;m.metalness=.35}
  if(/Honey oak/.test(name))m.color.setRGB(1.28,1.04,.84);
  if(/walnut/.test(name))m.color.multiplyScalar(1.75);
  m.name=name||'';return this.materials[name]=m;
 }
 async load(type,context=true,meter=null){
  this.meter=meter;
  if(meter&&!this.skyReady)this._skyProgCb=meter.track('sky',4.5,'Loading sky lighting');
  try{
   if(!this.setup)this.setup=Promise.all([json('surfaces'),json('cameras'),json('stops')]).then(([s,c,f])=>{this.fixed=f;this.surfaces=s;this.cameras=c});
   if(!this.packs[type])this.packs[type]=Promise.all([loadPack(type,meter),this.setup,this.interiors[type].load(meter),this.fittings.prepare(type,meter),this.arch.task]).then(async ([pack])=>{
    await this.construct(pack,this.interiors[type]);this.arch.build(this);
    await Promise.all(this.assets)
   });
   if(type==='homes'&&context){
    if(this.mobile){
     await this.load('podium',false,meter);
     this.contextTask??=district(this,meter).then(g=>this.neighbourhood=g);
     await this.contextTask
    }else{
     this.contextTask??=district(this,meter).then(g=>this.neighbourhood=g);
     await Promise.all([this.load('podium',false,meter),this.contextTask])
    }
   }
   return await this.packs[type];
  }finally{
   this.meter=null;this._skyProgCb=null
  }
 }
 async construct({info,geom,lighting,coarse},interior){
  const batch=new Map(),groups=this.groups;
  const add=(obj,g,m,isMirror)=>{const mesh=new T.Mesh(g,m);mesh.castShadow=!m.transparent;mesh.receiveShadow=true;mesh.frustumCulled=true;if(isMirror)mesh.userData.isMirror=true;obj.add(mesh)};
  const trees=info.objects.filter(o=>o.g==='trees');
  if(trees.length){
   const first=trees[0],container=groups.trees=group();
   canopy(container,trees,this.material('tree_small_02_leaves'));
   for(const chunk of info.geo[first.mesh]){
    const mesh=new T.InstancedMesh(geom(chunk),this.material(first.m[chunk[0]]),trees.length);
    mesh.castShadow=true;mesh.receiveShadow=true;
    trees.forEach((o,i)=>mesh.setMatrixAt(i,new T.Matrix4().fromArray(o.matrix)));
    container.add(mesh)
   }
  }
  let tYield=performance.now();
  for(const o of info.objects){
   if(o.g==='trees'||/^(Coupe   \/|car_cover|wheel_0[1-4])/.test(o.name))continue;
   const key=o.g+(o.u?'Up':'')+(o.name.startsWith('Outer balcony rail')?'Rail':'');
   const parent=groups[key]??=group();
   const mat=new T.Matrix4().fromArray(o.matrix);
   const pivot=o.door?group():null;
   if(pivot){
    pivot.position.setFromMatrixPosition(mat);mat.setPosition(0,0,0);
    pivot.userData={door:o.door,kind:o.kind,sign:o.sign,end:o.end};parent.add(pivot);
   }
   for(const [ci,chunk] of info.geo[o.mesh].entries()){
    if(/^B1.*Bay (03|06|12|14|17|21|23|29|32|34|37|39|43|46|50|52|56|60|63|66|68|70)$/.test(o.name)&&o.m[chunk[0]].startsWith('Anodised'))continue;
    const g=geom(chunk).clone().applyMatrix4(mat),offset=o.lighting?.[ci];
    if(o.g==='street'&&!cutPanels(g,this.fittings.access.cut[o.name+'|'+ci]))continue;
    const base=this.material(o.m[chunk[0]]);
    if(key==='road'&&o.name==='Landscape   |   West road & court'&&/^(Bitumen|Traffic white)/.test(base.name))continue;
    if(o.g==='skin'||base.name.startsWith('Power trowelled')||base.name.startsWith('Formed concrete')){
     const {position:p,normal:n,uv}=g.attributes;
     for(let j=0;j<p.count;j++)uv.setXY(j,Math.abs(n.getX(j))>.7?p.getY(j):p.getX(j),Math.abs(n.getZ(j))>.7?p.getY(j):p.getZ(j))
    }
    if(o.g==='203'&&o.name.endsWith('Kitchen and utility.005')&&base.name==='Warm brushed gold'){
     const disc=new T.Mesh(new T.CircleGeometry(.266,64),this.material('Mirror'));
     disc.rotation.x=-Math.PI/2;disc.position.set(2.715,5.041,5.63);
     disc.userData.isMirror=true;parent.add(disc)
    }
    if(o.name.includes('Woven throw')){
     // Keep the draped ends outside the duvet, even on the wider 3 BHK bed.
     g.computeBoundingBox();
     const center=g.boundingBox.getCenter(V()),size=g.boundingBox.getSize(V());
     const axis=size.x>size.y?'x':'y';
     const scale=1.73/size[axis],p=g.attributes.position;
     for(let j=0;j<p.count;j++){
      if(axis==='x')p.setX(j,center.x+(p.getX(j)-center.x)*scale);
      else p.setY(j,center.y+(p.getY(j)-center.y)*scale);
     }
     g.translate(0,0,.018)
    }
    // The layered landscape prints were authored facing into the wall.
    if(chunk[2]===280&&/Living room|Drawing and living/.test(o.name)){
     const ii=g.index.array;
     for(let j=0;j<ii.length;j+=3)[ii[j],ii[j+1]]=[ii[j+1],ii[j]];
     const normal=g.attributes.normal;
     for(let j=0;j<normal.array.length;j++)normal.array[j]*=-1
    }
    const m=base.transparent&&o.g==='street'?(this.shopGlass??=glazing(this,true)):offset==null?base:interior.material(base);
    if(offset!=null)g.setAttribute('irradianceData',new T.BufferAttribute(new Uint16Array(lighting,offset,chunk[2]*3),3,true));
    if(mat.determinant()<0){
     const ii=g.index.array;
     for(let i=0;i<ii.length;i+=3){let x=ii[i];ii[i]=ii[i+1];ii[i+1]=x}
    }
    const simpler=coarse.get(chunk[1]);
    if(simpler){
     const ii=simpler.slice();
     if(mat.determinant()<0)for(let i=0;i<ii.length;i+=3)[ii[i],ii[i+1]]=[ii[i+1],ii[i]];
     this.overviews.set(g,ii)
    }
    const isMirror=/Mirror|Display glass/i.test(m.name);
    if(pivot||isMirror){add(pivot||parent,g,m,isMirror);continue}
    const shell=/^(202|203|Core)$/.test(o.g)&&/Perimeter|Floor plate|Balcony|Foyer|Stairwell|Lift|Thresholds/.test(o.name)&&
     !/plant|shrub|vase|Stonewashed|Wool grey|lamp/i.test(o.name+' '+m.name);
    const tag=key+'|'+m.id+(shell?'|shell':'')+(COLLIDER_RE.test(o.name)?'|col':'');
    if(!batch.has(tag))batch.set(tag,{parent,m,parts:[],shell,isCol:COLLIDER_RE.test(o.name),isMirror});
    batch.get(tag).parts.push(g);
   }
   if(performance.now()-tYield>9){await yieldFrame();tYield=performance.now()}
  }
   for(const {parent,m,parts,shell,isCol,isMirror} of batch.values()){
   const g=parts.length===1?parts[0]:mergeGeometries(parts);
   if(parts.some(part=>this.overviews.has(part))){
    const plan=new T.BufferGeometry();
    plan.attributes=g.attributes;
    const index=[];let offset=0;
    for(const part of parts){
     for(const i of this.overviews.get(part)??part.index.array)index.push(i+offset);
     offset+=part.attributes.position.count
    }
    plan.setIndex(index);plan.computeBoundingSphere();this.overviews.set(g,plan)
   }
   for(const part of parts){this.overviews.delete(part);if(parts.length>1)part.dispose()}
   g.computeBoundingSphere();
   const mesh=new T.Mesh(g,m);
   mesh.castShadow=!m.transparent;mesh.receiveShadow=true;mesh.frustumCulled=true;
   if(isCol)mesh.userData.isCollider=true;
   if(shell)mesh.userData.shell=true;
   if(isMirror)mesh.userData.isMirror=true;
   parent.add(mesh);
   if(performance.now()-tYield>9){await yieldFrame();tYield=performance.now()}
  }
 }
 copy(name,parent=this.root){
  const g=this.groups[name]?.clone();if(!g)return;
  if(!this.walk)g.traverse(o=>{
   if(o.isMesh&&this.overviews.has(o.geometry))o.geometry=this.overviews.get(o.geometry)
  });
  parent.add(g);return g
 }
 background(){
  const home=this.floor>0&&!this.exterior;
  this.scene.background=(home||this.exterior||this.floor===0)&&this.interiors.homes.park?this.interiors.homes.park:(this.walk||this.exterior)&&this.skyReady?this.sky:null;
  if(this.isolated)this.scene.background=null;
  this.scene.fog=this.floor>=0?new T.Fog(0xc4cccf,100,490):null;
  this.scene.backgroundRotation.set(Math.PI/2,0,home?.74:0,'ZXY');
  this.scene.backgroundIntensity=home?1.82:1.2;
  this.scene.backgroundBlurriness=home?0:this.walk?.018:.04;
 }
 light(target,size){
  const sun=this.sun,c=sun.shadow.camera;
  const home=this.walk&&this.floor>0;
  this.interiors.homes.enabled.value=home;
  this.interiors.podium.enabled.value=this.walk&&this.floor<=0;
  const outside=this.exterior||this.floor===0;
  sun.color.setHex(outside?0xffd1a1:0xffedcf);
  this.ambient.color.setHex(outside?0xffeddd:0xfff5e3);
  this.ambient.groundColor.setHex(outside?0x604b43:0xc5cbe2);
  this.r.toneMapping=outside||this.floor<0?T.ACESFilmicToneMapping:T.AgXToneMapping;
  const mapSz=this.mobile?1024:2048;
  if(sun.shadow.mapSize.x!==mapSz){
   sun.shadow.mapSize.set(mapSz,mapSz);
   sun.shadow.map?.dispose();sun.shadow.map=null;
  }
  sun.position.copy(target).add(outside?V(-34,46,32):V(-21,26,43));sun.target.position.copy(target);
  Object.assign(c,{left:-size,right:size,top:size,bottom:-size,near:.5,far:140});c.updateProjectionMatrix();
  sun.intensity=this.walk?3.65:2.4;this.ambient.intensity=this.walk?1.25:this.exterior?.68:1.09;
  this.scene.environmentIntensity=this.walk?.56:.48;
  if(this.floor===-1&&this.walk){this.scene.environmentIntensity=.28;this.ambient.intensity=.86;sun.intensity=.32}
  if(home){
   sun.intensity=2.52;this.ambient.intensity=1.0;this.scene.environmentIntensity=.18;
  }
  if(outside){
   sun.intensity=4.9;this.ambient.intensity=.74;this.scene.environmentIntensity=.61
  }
  this.r.shadowMap.enabled=true;
  this.r.toneMappingExposure=home?1.10:outside?.94:this.floor<0?1.01:.91;
  this.r.shadowMap.needsUpdate=true;this.background();
 }
 showStack(enabled){
  this.isolated=!enabled;
  if(enabled)this.buildTower(this.floor,false);
  else if(this.city)this.city.removeFromParent();
  this.background();this.r.shadowMap.needsUpdate=true;this.dirty()
 }
 setupView(mode,floor,id,isolated=false,cooperative=false){
  this.cooperative=cooperative;
  const retained=new Set(this.floor===floor&&['floor','unit','walk'].includes(this.mode)?
   this.doors.filter(d=>d.open).map(d=>[d.unit,d.key,d.index].join('/')):[]);
  this.isolated=isolated;this.arriveUp=false;
  this.grid=null;this.mirrors.clear();this.camera.layers.set(0);
  for(const a of this.root.children)if(a.userData.temp)a.geometry.dispose();
  this.root.clear();this.doors=[];this.colliders=[];this.mirrorMeshes=[];this.units={};this.mode=mode;this.floor=floor;this.id=id;
  const walk=this.walk=mode==='walk',ext=this.exterior=(mode==='orbit'||mode==='map'),single=mode==='unit';
  this.camera.near=ext?.45:walk?.045:.12;
  this.aerial=mode==='map';this.camera.far=this.aerial?5200:1200;
  this.camera.updateProjectionMatrix();
  this.ctrl.enabled=!walk;this.ctrl.enablePan=!ext;this.ctrl.maxPolarAngle=ext?1.565:1.46;
  this.ctrl.maxDistance=230;this.ctrl.minDistance=ext?32:3;
  if(this.aerial){
   this.buildTower();this.ctrl.enablePan=true;this.ctrl.maxDistance=4200;this.ctrl.minDistance=12;
   this.frameMap();this.light(V(0,0,15),515);this.scene.fog=null;
   this.sun.position.set(-415,559,393);Object.assign(this.sun.shadow.camera,{near:10,far:1550});
   this.sun.shadow.camera.updateProjectionMatrix();return
  }
  if(ext){
   this.buildTower();this.frame(V(0,0,26),65,65,false,true);this.light(V(0,0,24),45);return;
  }
  if(floor===0&&walk){
   this.fittings.attach([],walk,false);
   this.buildTower();
   this.band.visible=false;
   access(this,this.city,0,true);
   this.indexScene();
   this.light(V(0,0,21),43);return
  }
  if(floor<=0){
   this.fittings.attach([],walk,floor<0);
   if(floor<0)this.copy('shared');this.copy(floor===0?'street':'base');
   if(walk&&floor<0){this.copy('baseUp');this.copy('deck');this.arch.parking(this)}
   if(floor===0){this.copy('deck');this.copy('trees');access(this,this.root,0,true)}
   this.indexScene();
   if(!walk)this.frame(V(8,1,floor? -3.4:0),floor?72:77,45);
   this.light(V(4,0,0),42);return;
  }
  if(!single){this.copy('Core');if(walk)this.copy('CoreUp')}
  if(floor===1)for(const j of single?[id]:ids)this.copy('garden'+j);
  for(const i of single?[id]:ids){
   const g=this.units[i]=group(),type=i===3?'203':'202',[sx,sy]=signs[i];
   g.scale.set(sx,sy,1);g.userData.unit=i;this.root.add(g);
   this.copy(type,g);if(floor!==1)this.copy(type+'Rail',g);
   if(walk)this.copy(type+'Up',g);
   const pivots={};
   g.traverse(p=>{
    if(!p.userData.door)return;
    const d=pivots[p.userData.door]??={unit:i,key:p.userData.door,parts:[],angle:0,open:false,sign:p.userData.sign,kind:p.userData.kind};
    d.parts.push(p);p.children.forEach(m=>{m.userData.pivot=d;m.userData.isCollider=true});
   });
   this.doors.push(...Object.values(pivots))
  }
  this.fittings.attach(this.doors,walk,false);
  for(const [key,u] of Object.entries(this.units))installBalcony(this,u,Number(key));
  for(const d of this.doors)if(retained.has([d.unit,d.key,d.index].join('/'))){
   d.open=true;d.angle=1;
   if(d.balcony)slide(d,1);else for(const p of d.parts)p.rotation.z=d.sign*d.max
  }
  if(walk){
   for(const [j,g] of Object.entries(this.units))if(+j!==id)g.traverse(o=>{
    if(o.isMesh&&this.overviews.has(o.geometry))o.geometry=this.overviews.get(o.geometry)
   })
  }
  if(!single&&floor===1&&walk)access(this,this.root,1,false);
  // Keep the picked floor in local coordinates. Offset the rest of the tower.
  this.indexScene();
  const center=single?this.center(id):V(0,.57,4.5);
  if(single&&floor===1&&[1,5].includes(id))center.x+=Math.sign(-center.x)*1.8;
  if(!walk)this.frame(center,single?floor===1&&id!==3?21:17:46,single?14:28);
  if(!isolated)this.buildTower(floor,walk);
  this.light(V(0,0,4-(floor-1)*1.6775),49);
  if(walk)this.mirrors.install(this);

 }
 async prepareWalk(){
  const jobs=[this.grid?.ready];
  const r=this.r,cam=this.camera;
  if(r.compileAsync){
   const nearby=this.mirrors.items.filter(o=>o.center.distanceToSquared(cam.position)<81);
   const reflection=nearby[0]?.surface??(this.floor<0?this.arch.reflector:null);
   if(reflection){
    const prior=r.getRenderTarget();
    try{
     for(const o of nearby)r.initRenderTarget?.(o.surface.getRenderTarget());
     r.setRenderTarget(reflection.getRenderTarget());
     jobs.push(r.compileAsync(this.scene,cam))
    }finally{r.setRenderTarget(prior)}
   }
   jobs.push(r.compileAsync(this.scene,cam))
  }
  await Promise.all(jobs)
 }
 indexScene(){
  this.colliders=[];this.mirrorMeshes=[];
  this.root.traverse(o=>{
   if(!o.isMesh)return;
   if(o.userData.isCollider||o.userData.pivot)this.colliders.push(o);
   if(o.userData.isMirror||/Mirror/i.test(o.material?.name||''))this.mirrorMeshes.push(o);
  });
  this.root.updateMatrixWorld(true);
  if(!this.walk)return;
  const key=this.floor<0?'b1':this.floor===0?'ground':this.floor===1?'terrace':'typical';
  this.grids??=new Map();
  const old=this.grids.get(key);
  this.grid=new WalkGrid(this.colliders,old,this.cooperative);
  if(!old){
   if(this.grids.size>=(this.mobile?1:2))this.grids.delete(this.grids.keys().next().value);
   this.grids.set(key,{cells:this.grid.cells,triangles:this.grid.triangles})
  }
 }
 center(i){const [x,y]=signs[i];return i===3?V(0,8.1,4.6):V(-14.38*x,6.35*y,4.6)}
 buildTower(selected=0,walk=false){
  const pitch=3.355;
  if(!this.city){
   const city=this.city=group();
   this.stacks=[];
   // Share each exterior mesh across storeys. Detailed furniture stays on the active floor.
   const repeat=(source,parent,kind)=>{
    for(const mesh of this.groups[source]?.children||[]){
     if(!mesh.isMesh||kind!=='skin'&&!mesh.userData.shell)continue;
     let skin=this.material(mesh.material.name);
     if(skin.transparent){
      skin=this.glassSkin??=glazing(this,false)
     }
     const inst=new T.InstancedMesh(mesh.geometry,skin,14);
     inst.castShadow=mesh.castShadow;inst.receiveShadow=true;
     inst.name=source+' / '+mesh.material.name;
     this.stacks.push({inst,kind});parent.add(inst);
    }
   };
   repeat('skin',city,'skin');repeat('Core',city,'body');repeat('CoreUp',city,'body');
   for(const i of ids){
    const part=group(),type=i===3?'203':'202';
    const [sx,sy]=signs[i];part.scale.set(sx,sy,1);
    repeat(type,part,'body');repeat(type+'Up',part,'body');repeat(type+'Rail',part,'rail');
    city.add(part)
   }
   this.crown=this.copy('roof',city);
   this.terraces=group();city.add(this.terraces);
   for(const i of ids)this.copy('garden'+i,this.terraces);
   for(const name of ['street','deck','road','trees','streetUp'])this.copy(name,city);
   this._cityPodium=!!this.groups.street;
   this.fittings.road(city);this.arch.attach(this,city);
   if(this.neighbourhood){city.add(this.neighbourhood);this._cityEnv=true}
   this.band=new T.Mesh(new T.BoxGeometry(44.9,27.6,3.29),new T.MeshBasicMaterial({color:0xffce77,transparent:true,opacity:.46,depthWrite:false}));
   city.add(this.band)
  }else{
   if(!this._cityPodium&&this.groups.street){
    for(const name of ['street','deck','road','trees','streetUp'])this.copy(name,this.city);
    this.fittings.road(this.city);this._cityPodium=true
   }
   if(!this._cityEnv&&this.neighbourhood){this.city.add(this.neighbourhood);this._cityEnv=true}
  }
  this.band.visible=false;
  access(this,this.city,0,false);
  this.city.position.z=selected?-(selected-1)*pitch:0;
  this.arch.stack(selected,walk);
  if(this.crown)this.crown.visible=!selected||walk;
  this.terraces.visible=selected!==1;
  const matrix=new T.Matrix4();
  for(const {inst,kind} of this.stacks){
   let count=0;
   for(let level=1;level<=14;level++){
    if(selected&&!walk&&level>=selected)break;
    if(level===selected&&kind!=='skin'||level===1&&kind==='rail')continue;
    inst.setMatrixAt(count++,matrix.makeTranslation(0,0,(level-1)*pitch))
   }
   inst.count=count;inst.visible=count>0;inst.instanceMatrix.needsUpdate=true;
   if(count)inst.computeBoundingSphere()
  }
  this.root.add(this.city);this.city.updateMatrixWorld(true);
  for(const o of this.city.children)if(o===this.accessSet.zones.hall||o===this.accessSet.zones.stair)o.visible=true
 }
 frameMap(preset='plan'){
  const c=this.camera;
  if(preset!=='plan'){
   const meadow=preset==='meadow';
   c.fov=meadow?65:42;c.near=meadow?.09:.6;c.updateProjectionMatrix();
   if(meadow){
    this.ctrl.target.set(-8,-35,-3.7);c.position.set(-42,-44,1.17)
   }else{
    this.ctrl.target.set(-20,-25,0);c.position.set(-139,89,161)
   }
   this.ctrl.update();this.dirty();return
  }
  c.fov=34;c.near=1.1;c.updateProjectionMatrix();
  const span=Math.min(658,1100/c.aspect,Math.max(461,913/c.aspect));
  const dist=span/(2*Math.tan(17*Math.PI/180));
  this.ctrl.maxDistance=dist*1.035;
  this.ctrl.target.set(0,0,0);c.position.set(-.15,0,dist);
  this.ctrl.update();this.dirty()
 }
 selectBand(f){if(!this.band)return;this.band.visible=f!=null&&f>=0;this.band.position.set(0,.5,f===0?1.9:5.55+(f-1)*3.355);this.dirty()}
 frame(target,w,h,top=false,ext=false){
  const c=this.camera;c.fov=ext?36:34;c.updateProjectionMatrix();
  const factor=ext?1.29:top?1.23:innerWidth<700?1.31:w>=40?1.405:1.32;
  const dist=factor*Math.max(w/c.aspect,h)/(2*Math.tan(T.MathUtils.degToRad(c.fov/2)));
  this.ctrl.target.copy(target);
  c.position.copy(target).addScaledVector(top?V(0,-.001,1):ext?V(-.46,1,.05).normalize():V(.09,-.64,1).normalize(),dist);
  this.ctrl.update();this.dirty()
 }
 look(){
  const a=this.yaw,b=this.pitch;
  this._v1.set(Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b)).add(this.camera.position);
  this.camera.lookAt(this._v1);
  this.dirty()
 }
 pose(num,id){
  const spot=extra[num];
  const [p,d]=spot?[[spot[1],spot[2],this.floor===0?1.59:5.46],[spot[3],spot[4],-.1]]:this.fixed[num]||this.cameras[num];
  const [x,y]=num==='15'||this.floor<=0?[1,1]:signs[id];
  const yaw=Math.atan2(x*d[0],y*d[1]),frame=framing(num,x*y<0);
  return {position:V(x*p[0],y*p[1],p[2]),yaw,frame}
 }
 enter(num,id){
  const {position,yaw,frame}=this.pose(num,id);
  this.roomOrigin=position;this.currentZone=null;this.pendingZone=null;
  this.camera.position.copy(position);this.yaw=yaw+frame.az-Math.PI;
  this.pitch=frame.alt;this.camera.fov=frame.fov;this.anchorYaw=yaw;
  this.camera.updateProjectionMatrix();this.look()
 }
 // Keep the selected shot until the user has walked away from its camera.
 // A short second sample avoids flashing labels on either side of a threshold.
 walkedRoom(){
  const p=this.camera.position;
  if(!this.roomOrigin||this.floor<0)return;
  if(!this.currentZone&&p.distanceToSquared(this.roomOrigin)<1.44)return;
  let key;
  if(this.floor===0)key=amenityAt(p.x,p.y);
  else{
   const [sx,sy]=signs[this.id],x=p.x*sx,y=p.y*sy;
   if(Math.abs(p.x)<6.68&&p.y<2.45)key='15';
   else if(this.id!==3&&x> -10.6&&x< -6.68&&y>.12&&y<2.48)key='entry';
   else key=planRoom(this.id,x,y)
  }
  if(!key||key===this.currentZone){this.pendingZone=null;return}
  if(key!==this.pendingZone){this.pendingZone=key;this.zoneAt=p.clone();return}
  if(p.distanceToSquared(this.zoneAt)<.0256)return;
  this.pendingZone=null;this.currentZone=key;
  this.anchorYaw=this.pose(key,this.id).yaw;
  return key
 }
 stairMove(pos,dir,dist){
  const next=this._next.copy(pos).addScaledVector(dir,dist);
  const onFlight=p=>p.y< -1.14&&p.y> -6.44&&p.x> -3.08&&p.x<3.08&&
   (p.y< -5.09||p.x>1.05||p.x< -1.05&&p.y< -2.23);
  const old=onFlight(pos),inside=onFlight(next);
  if(!old&&!inside)return false;
  if(!old&&(next.x<1.17||next.x>2.91||next.y< -1.34))return true;
  if(next.y< -6.22||Math.abs(next.x)>2.92)return true;
  if(next.y> -5.2&&Math.abs(next.x)<1.2)return true;
  if(next.x<0&&next.y> -2.48){
   if(pos.z>4.8)this.arriveUp=true;
   return true
  }
  if(!inside&&next.y< -1.14)return true;
  const z=next.x>0?1.59+2.07*T.MathUtils.clamp((-next.y-1.32)/3.76,0,1):
   3.66+1.82*T.MathUtils.clamp((next.y+5.08)/2.64,0,1);
  next.z=z;pos.copy(next);this.look();return true
 }
 move(x,y){
  const pos=this.camera.position,dir=this._v1.set(Math.sin(this.yaw),Math.cos(this.yaw),0);
  dir.multiplyScalar(y).addScaledVector(this._v2.set(Math.cos(this.yaw),-Math.sin(this.yaw),0),x);
  const dist=dir.length();if(!dist)return;
  dir.normalize();
  if(this.floor===0&&this.stairMove(pos,dir,dist))return;
  const caster=this.ray,grid=this.grid;grid.select(pos);
  caster.far=dist+.28;
  for(const dz of [0,-.78]){
   caster.set(this._v3.set(pos.x,pos.y,pos.z+dz),dir);
   if(grid.distance(caster)<Infinity)return;
  }
  const next=this._next.copy(pos).addScaledVector(dir,dist);
  // Radial wall clearance so fast strafing & camera rotation never slices near plane into corridor walls
  caster.far=.28;
  for(const ang of WALL_RADIAL_ANGLES){
   this._v2.set(Math.cos(ang),Math.sin(ang),0);
   caster.set(next,this._v2);
   const clearance=grid.distance(caster);
   if(clearance<.26){
    next.addScaledVector(this._v2,-(.26-clearance));
   }
  }
  caster.set(next,this._v2.set(0,0,-1));caster.far=1.93;
  if(grid.distance(caster)<Infinity){pos.copy(next);this.look()}
 }
 hit(x,y){
  this.ray.far=450;this.ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},this.camera);
  if(this.exterior){
   const point=this.ray.ray.intersectBox(this.facade??=new T.Box3(V(-22,-12.75,0),V(22,12.75,51)),this._v1);
   return point?{floor:Math.min(14,Math.max(0,1+Math.floor((point.z-3.88)/3.355)))}:{}
  }
  if(this.walk){
   const h=this.ray.intersectObjects(this.grid.doors,false)[0];
   return h&&h.distance<3.25?{door:h.object.userData.pivot}:{}
  }
  // Picking a residence only needs its bounds, not a ray through every textile triangle.
  if(this.mode==='floor'&&this.floor>0){
   const point=this.ray.ray.intersectPlane(this.deckPlane??=new T.Plane(up,-4.3),this._v1);
   if(!point||Math.abs(point.x)>22||Math.abs(point.y)>13)return {};
   if(Math.abs(point.x)<6.6)return point.y>2.5?{unit:3}:{};
   return {unit:point.x<0?(point.y<0?1:2):(point.y<0?5:4)}
  }
  const hit=this.ray.intersectObjects(this.doors.flatMap(d=>d.parts.map(p=>p.children[0])),false)[0];
  if(!hit&&this.mode==='unit'){
   const p=this.ray.ray.intersectPlane(this.unitPlane??=new T.Plane(up,-4.40),this._v1);
   const [x,y]=signs[this.id];
   return p?{room:planRoom(this.id,p.x*x,p.y*y)}:{}
  }
  if(!hit&&this.mode==='floor'&&this.floor===0){
   const p=this.ray.ray.intersectPlane(this.groundPlane??=new T.Plane(up,-.31),this._v1);
   return p?{room:amenityAt(p.x,p.y)}:{}
  }
  if(!hit)return {};
  let p=hit.object;while(p&&!p.userData.unit)p=p.parent;
  return {unit:p?.userData.unit,door:hit.object.userData.pivot,floor:Math.min(14,Math.max(0,1+Math.floor((hit.point.z-3.88)/3.355)))}
 }
 nearest(){
  let best=2.4,near;
  for(const d of this.doors){
   const p=d.parts[0],mid=p.localToWorld(this._v1.set(...p.userData.end).multiplyScalar(.45));mid.z=this.camera.position.z;
   if(d.lift)mid.y=p.userData.start;
   if(d.balcony){
    mid.x=T.MathUtils.clamp(this.camera.position.x,d.center.x-d.half+.2,d.center.x+d.half-.2);
    mid.y=d.center.y
   }
   const distance=mid.distanceTo(this.camera.position);
   if(distance>2.4)continue;
   const score=distance-this._v2.copy(mid).sub(this.camera.position).normalize().dot(this._v3.set(Math.sin(this.yaw),Math.cos(this.yaw),0))*.49-(d.open?.19:0);
   if(score<best){near=d;best=score}
  }return near
 }
 tick(dt){
  if(this.ctrl.enabled)this.ctrl.update();
  let doorMoving=false,doorStopped=false;
  for(const d of this.doors){
   if(d.balcony&&this.walk&&d.angle&&!d.open&&!canClose(d,this.camera))d.open=true;
   const goal=d.open?1:0;
   if(goal===d.angle)continue;
   doorMoving=true;
   d.angle+=Math.sign(goal-d.angle)*Math.min(dt*1.65,Math.abs(goal-d.angle));
   const ease=.5-.5*Math.cos(Math.PI*d.angle);
   if(d.balcony)slide(d,ease);
   else for(const p of d.parts){
    if(d.lift)p.position.y=p.userData.start+p.userData.travel*ease;
    else p.rotation.z=d.sign*(d.max??1.51)*ease
   }
   if(d.angle===goal)doorStopped=true;
   this.dirty()
  }
  if(doorMoving||doorStopped){
   const now=performance.now();
   if(doorStopped){
    this.r.shadowMap.needsUpdate=true;
    this._lastShadowMs=now;
   }
  }
 }
 draw(){
  this.fittings.update(this.camera,this.walk);
  if(this.aerial){
   const d=this.camera.position.z;
   this.scene.fog=d<350?(this.mapFog??=new T.Fog(0xc4cccf,148,545)):null;
   if(this.scene.fog){this.mapFog.near=148+d*1.6;this.mapFog.far=545+d*2.6}
  }
  if(this.neighbourhood&&this.city?.parent){
   const p=this.camera.position;
   const within=(p.x+37)**2+(p.y+43)**2+(p.z-this.city.position.z)**2<29**2;
   for(const o of this.neighbourhood.children){
    if(o.userData.groundCover)o.visible=within;
    if(o.userData.micro)o.visible=this.aerial||this.exterior||this.floor<=4&&this.walk;
    if(o.userData.far)o.geometry=this.aerial&&!this.mobile?o.userData.detail:o.userData.far
   }
  }
  if(this.mirrors.items.length)this.mirrors.update(this.camera,this.perfSkipMirror);
  this.r.render(this.scene,this.camera)
 }
}


