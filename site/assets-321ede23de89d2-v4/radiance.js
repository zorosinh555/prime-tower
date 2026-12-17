import * as T from 'three';
import {isLowMemory,loadBitmap} from './mobile.js';

// Keep one outstanding decode per viewer. Delay GPU allocation until we know the
// room is still current, especially when scrubbing through the tour.
export class Radiance {
 constructor(renderer){this.r=renderer;this.mobile=isLowMemory()}
 cancel(){this.controller?.abort();this.controller=null}
 async load(n,apply,preview=false){
  this.cancel();
  const c=this.controller=new AbortController();
  const dirs=!this.mobile&&!preview&&this.r.capabilities.maxTextureSize>=8192?['ultra','views']:['views'];
  for(const dir of dirs){
   try{
    const response=await fetch(dir+'/p'+n+'.jpg',{signal:c.signal});
    if(!response.ok)continue;
    const blob=await response.blob();
    if(c.signal.aborted)return;
    const maxDim=this.mobile?Math.min(3072,this.r.capabilities.maxTextureSize||3072):0;
    const bitmap=this.mobile?await loadBitmap(blob,{maxDim,flipY:true}):await createImageBitmap(blob,{imageOrientation:'flipY',colorSpaceConversion:'none'});
    if(c.signal.aborted){bitmap.close?.();return}
    const t=new T.Texture(bitmap);
    t.flipY=false;
    t.wrapS=T.RepeatWrapping;t.anisotropy=Math.min(8,this.r.capabilities.getMaxAnisotropy());
    t.addEventListener('dispose',()=>bitmap.close?.());t.needsUpdate=true;
    apply(t);return
   }catch(e){if(c.signal.aborted)return;console.warn('Panorama',n,e)}
  }
 }
}

// Vertical field of view, horizontal offset and tilt, shared by both viewers.
const frames={
 'g03':[78,.19,.536], 'g04':[71,-.12,-.13], 'g14':[72,.05,-.08],
 '04':[70,-.19,-.078], '17':[72,-.10,-.072], '09':[72,-.06,-.09],
 '05':[73,-.08,-.09], '08':[73,.105,-.088], '06':[76,-.16,-.165],
 '07':[75,-.17,-.148], '10':[74,-.02,-.135], '18':[83,.02,-.282],
 '15':[73,-.25,-.087], '11':[71,-.125,-.085], '12':[75,-.1,-.165],
 '13':[73,.55,-.115], '19':[72,-.05,-.07], '20':[73,0,-.08]
};
export function framing(n,flip){
 const [angle,pan,alt]=frames[n]||[69,0,-.045];
 const narrow=innerWidth/innerHeight<1.15;
 return {fov:narrow?Math.max(angle,85):angle,az:Math.PI+pan*(flip?-1:1)*(narrow?.55:1),alt};
}
