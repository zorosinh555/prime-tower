import * as T from 'three';
import {loadBitmap,resolveMapUrl} from './mobile.js';

// Two fixed sources of indirect and direct irradiance. Planar charts have a
// blue component of 1. Curved meshes interpolate encoded RGB at the vertices.
// Neither sample coordinate depends on the camera or on nearby door state.
export class Interior {
 constructor(name,mobile=false,ios=false,original=false){
  this.name=name;
  this.mobile=mobile;
  this.ios=ios;
  this.original=original;
  this.enabled={value:false};
  this.atlas={value:null};
  this.materials=new Map();
 }
 async load(meter){
  const loadTex=async(file,maxDim,colour,weight,label)=>{
   const prog=meter?.track('int:'+file,weight,label);
   if(this.original){
    const t=await new T.TextureLoader().loadAsync('maps/'+file,e=>{if(e.total)prog?.(e.loaded/e.total)});
    prog?.(1);
    t.colorSpace=colour?T.SRGBColorSpace:T.NoColorSpace;
    return t
   }
   const url=await resolveMapUrl(file,true);
   const im=await loadBitmap(url,{maxDim,flipY:true,queue:true,onProgress:f=>prog?.(f)});
   const t=new T.Texture(im);
   t.flipY=false;
   t.colorSpace=colour?T.SRGBColorSpace:T.NoColorSpace;
   t.needsUpdate=true;
   return t
  };
  const dim=this.ios?1024:2048;
  const [t,park]=await Promise.all([
   loadTex(this.name+'-light.png',dim,false,1.6,'Loading interior lightmaps'),
   this.name==='walk'?loadTex('skyline.jpg',dim,true,0.6,'Loading skyline backdrop'):null
  ]);
  if(park){
   park.mapping=T.EquirectangularReflectionMapping;this.park=park
  }
  // Atlas padding protects bilinear taps. Whole-atlas mipmaps would bleed
  // across charts, especially when viewed obliquely in long corridors.
  t.generateMipmaps=false;t.minFilter=T.LinearFilter;
  this.atlas.value=t
 }
 material(base){
  if(this.materials.has(base))return this.materials.get(base);
  const m=base.clone();
  const podium=this.name==='podium',slab=base.name.startsWith('Power trowelled');
  m.customProgramCacheKey=()=> 'cycles-irradiance-v4-'+podium+'-'+slab;
  m.onBeforeCompile=shader=>{
   shader.uniforms.walkAtlas=this.atlas;
   shader.uniforms.useBake=this.enabled;
   shader.vertexShader='attribute vec3 irradianceData; varying vec3 vBake;varying vec3 vFixed;\n'+
    shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBake=irradianceData;vFixed=position;');
   shader.fragmentShader='uniform sampler2D walkAtlas; uniform bool useBake; varying vec3 vBake;varying vec3 vFixed;\n'+
    shader.fragmentShader.replace('#include <transmission_fragment>',`
    if(useBake){
     vec3 code=vBake.b>.75 ? texture2D(walkAtlas,vBake.xy).rgb : vBake*vec3(1.,1.,2.);
     vec3 light=12.*code*code;
     ${podium?`
      if(vFixed.z<-.2){
       vec2 p=vFixed.xy;
       float dy=min(min(abs(p.y-6.172),abs(p.y+11.133)),min(abs(p.y+3.945),abs(p.y-14.57)));
       float dx=abs(mod(p.x+7.7,7.65)-3.825);
       float pool=exp(-.22*dy*dy-.23*dx*dx);
       light=light*vec3(.55,.47,.42)+vec3(.056,.047,.033)+pool*vec3(.67,.42,.22);
       if(vFixed.z>-.56)light+=vec3(.34,.20,.094)*pool;
       ${slab?`
       vec2 seam=abs(fract(p/3.45+.5)-.5);
       float edge=min(seam.x,seam.y);
       diffuseColor.rgb*=.70+.30*smoothstep(.0003,.0008+fwidth(edge),edge);
       light*=1.13;
       vec3 D=normalize(vFixed-cameraPosition);
       vec3 ray=reflect(D,vec3(0.,0.,1.));
       vec2 ceilXY=vFixed.xy+ray.xy*2.7/max(.06,ray.z);
       float floorDy=min(min(abs(ceilXY.y-6.172),abs(ceilXY.y+11.133)),min(abs(ceilXY.y+3.945),abs(ceilXY.y-14.57)));
       float floorDx=max(0.,abs(mod(ceilXY.x+7.7,7.65)-3.825)-.87);
       float gleam=exp(-floorDy*floorDy*.55-floorDx*floorDx*1.6);
       totalEmissiveRadiance+=vec3(.33,.21,.113)*gleam;`:''}
      }else{
       light=light*vec3(.62,.46,.32)+vec3(.075,.042,.019);
       if(vFixed.y>11.8&&vFixed.z>0.)light+=vec3(.44,.253,.106);
      }
     `:''}
     // Keep the normal and roughness response on top of diffuse GI.
     vec3 surfaceNormal=normalize(vNormal);
     #ifdef DOUBLE_SIDED
      surfaceNormal*=faceDirection;
     #endif
     float weave=clamp(1.+.35*dot(normal-surfaceNormal,mat3(viewMatrix)*vec3(-.46,.79,.36)),.78,1.18);
     totalDiffuse=material.diffuseColor*(light*1.05+vec3(.033,.031,.029))*weave;
     totalSpecular=reflectedLight.indirectSpecular*clamp(.14+dot(light,vec3(.23,.48,.19)),.2,.95);
    }
    #include <transmission_fragment>`);
  };
  this.materials.set(base,m);return m
 }
}

