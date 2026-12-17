// Mobile texture-budget, pre-optimized fast map manifest, and decode helpers.
export const isIOS=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
export const isLowMemory=()=>{
 if(new URLSearchParams(location.search).get('quality')==='original')return false;
 return isIOS||/Android/i.test(navigator.userAgent)||
  matchMedia('(pointer:coarse)').matches||
  navigator.deviceMemory<=4
};

export const yieldFrame=()=>globalThis.scheduler?.yield?scheduler.yield():new Promise(r=>setTimeout(r,0));

let manifestPromise;
export function fastManifest(){
 return manifestPromise??=fetch('maps/fast/manifest.json').then(r=>r.ok?r.json():{}).catch(()=>({}))
}

export async function resolveMapUrl(file,useFast){
 if(!useFast)return 'maps/'+file;
 const map=await fastManifest();
 return 'maps/'+(map[file]||file)
}

export async function getGlbFastEntry(key){
 const map=await fastManifest();
 return map['glb:'+key]||null
}

let active=0;
const waiters=[];
function runQueued(fn){
 return new Promise((resolve,reject)=>{
  const run=()=>{
   active++;
   Promise.resolve().then(fn).then(resolve,reject).finally(()=>{
    active--;
    const next=waiters.shift();
    if(next)next()
   })
  };
  if(active<4)run();else waiters.push(run)
 })
}

async function probeSize(blob){
 const head=new Uint8Array(await blob.slice(0,Math.min(blob.size,262144)).arrayBuffer());
 if(head.length<24)return null;
 if(head[0]===0x89&&head[1]===0x50&&head[2]===0x4e&&head[3]===0x47){
  const v=new DataView(head.buffer,head.byteOffset,head.byteLength);
  return [v.getUint32(16),v.getUint32(20)]
 }
 if(head[0]===0x52&&head[1]===0x49&&head[2]===0x46&&head[3]===0x46&&head[8]===0x57&&head[9]===0x45&&head[10]===0x42&&head[11]===0x50){
  const v=new DataView(head.buffer,head.byteOffset,head.byteLength);
  const tag=String.fromCharCode(head[12],head[13],head[14],head[15]);
  if(tag==='VP8X'&&head.length>=30){
   return [1+(head[24]|(head[25]<<8)|(head[26]<<16)),1+(head[27]|(head[28]<<8)|(head[29]<<16))]
  }
  if(tag==='VP8L'&&head.length>=25){
   const b=v.getUint32(21,true);
   return [(b&0x3fff)+1,((b>>14)&0x3fff)+1]
  }
  if(tag==='VP8 '&&head.length>=30){
   return [v.getUint16(26,true)&0x3fff,v.getUint16(28,true)&0x3fff]
  }
 }
 if(head[0]===0xff&&head[1]===0xd8){
  let i=2;
  while(i+3<head.length){
   if(head[i]!==0xff){i++;continue}
   while(i<head.length&&head[i]===0xff)i++;
   if(i>=head.length)break;
   const m=head[i++];
   if(m===0xd9||m===0xda)break;
   if(m===0x01||(m>=0xd0&&m<=0xd7))continue;
   if(i+1>=head.length)break;
   const len=(head[i]<<8)|head[i+1];
   if(m>=0xc0&&m<=0xc3&&i+6<head.length){
    return [(head[i+5]<<8)|head[i+6],(head[i+3]<<8)|head[i+4]]
   }
   i+=len
  }
 }
 return null
}

function fitSize(w,h,maxDim){
 if(!maxDim||Math.max(w,h)<=maxDim)return null;
 const s=maxDim/Math.max(w,h);
 return {resizeWidth:Math.max(1,Math.round(w*s)),resizeHeight:Math.max(1,Math.round(h*s))}
}

function canvasFallback(blob,maxDim,flipY){
 return new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(blob),img=new Image();
  img.onload=()=>{
   URL.revokeObjectURL(url);
   const fit=fitSize(img.naturalWidth||img.width,img.naturalHeight||img.height,maxDim);
   const w=fit?fit.resizeWidth:(img.naturalWidth||img.width);
   const h=fit?fit.resizeHeight:(img.naturalHeight||img.height);
   const c=document.createElement('canvas');c.width=w;c.height=h;
   const ctx=c.getContext('2d');
   if(flipY){ctx.translate(0,h);ctx.scale(1,-1)}
   ctx.drawImage(img,0,0,w,h);
   resolve(c)
  };
  img.onerror=e=>{URL.revokeObjectURL(url);reject(e)};
  img.src=url
 })
}

export async function loadBitmap(source,{maxDim=0,flipY=false,queue=false,onProgress}={}){
 const job=async()=>{
  let blob=source;
  if(typeof source==='string'){
   const r=await fetch(source);
   if(!r.ok)throw Error(source);
   blob=await r.blob();
   onProgress?.(0.75);
  }
  const dim=maxDim?await probeSize(blob).catch(()=>null):null;
  const fit=dim?fitSize(dim[0],dim[1],maxDim):null;
  const opts={imageOrientation:flipY?'flipY':'none',colorSpaceConversion:'none'};
  let out;
  if(typeof createImageBitmap==='function'){
   try{
    if(fit){
     out=await createImageBitmap(blob,{...opts,...fit,resizeQuality:'medium'})
    }else{
     const bmp=await createImageBitmap(blob,opts);
     const over=fitSize(bmp.width,bmp.height,maxDim);
     if(!over){out=bmp}
     else{
      out=await createImageBitmap(bmp,{...over,resizeQuality:'medium'});
      bmp.close?.()
     }
    }
   }catch{
    out=await canvasFallback(blob,maxDim,flipY)
   }
  }else{
   out=await canvasFallback(blob,maxDim,flipY)
  }
  onProgress?.(1);
  return out
 };
 return queue?runQueued(job):job()
}

export function shrinkTexture(tex,maxDim){
 const im=tex?.image;
 if(!im||!maxDim)return;
 const sw=im.width||im.naturalWidth||0,sh=im.height||im.naturalHeight||0;
 const fit=fitSize(sw,sh,maxDim);
 if(!fit)return;
 const c=document.createElement('canvas');
 c.width=fit.resizeWidth;c.height=fit.resizeHeight;
 c.getContext('2d').drawImage(im,0,0,c.width,c.height);
 if(typeof ImageBitmap!=='undefined'&&im instanceof ImageBitmap)im.close?.();
 tex.image=c;tex.needsUpdate=true
}

export async function loadFastGlbMaterial(entry,T,{anisotropy=4}={}){
 const maxDim=isIOS?512:1024;
 const makeTex=async(url,colour)=>{
  if(!url)return null;
  const im=await loadBitmap(url,{maxDim,flipY:false,queue:true});
  const tex=new T.Texture(im);
  tex.flipY=false;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.colorSpace=colour?T.SRGBColorSpace:T.NoColorSpace;
  tex.anisotropy=anisotropy;
  tex.needsUpdate=true;
  return tex
 };
 const [map,orm,normalMap]=await Promise.all([
  makeTex(entry.d,true),
  makeTex(entry.orm,false),
  makeTex(entry.n,false)
 ]);
 return new T.MeshStandardMaterial({
  color:0xffffff,
  metalness:1,
  roughness:1,
  map,roughnessMap:orm,metalnessMap:orm,normalMap
 })
}
