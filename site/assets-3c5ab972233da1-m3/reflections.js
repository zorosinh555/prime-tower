import * as T from 'three';
// Equirectangular reflection probe only. Projected direction comes from the actual
// glass surface, camera position and normal. All room and balcony geometry stays visible.
export function glazing(view,shop){
 if(!view.treeProbe){
  view.treeProbe=new T.TextureLoader().load('maps/walk-park.webp',()=>view.dirty());
  view.treeProbe.colorSpace=T.SRGBColorSpace;
  view.treeProbe.wrapS=T.RepeatWrapping
 }
 return new T.ShaderMaterial({
  uniforms:{trees:{value:view.treeProbe},shop:{value:shop}},
  transparent:true,depthWrite:false,
  vertexShader:`varying vec3 pt; varying vec3 norm;varying float localHeight;
   void main(){
    vec4 p=vec4(position,1.);
    #ifdef USE_INSTANCING
     p=instanceMatrix*p;
    #endif
    pt=(modelMatrix*p).xyz;norm=normalize(mat3(modelMatrix)*normal);localHeight=position.z;
    gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
   }`,
  fragmentShader:`uniform sampler2D trees; uniform bool shop;
   varying vec3 pt;varying vec3 norm;varying float localHeight;
   void main(){
    vec3 N=normalize(norm);
    vec3 V=normalize(pt-cameraPosition);
    vec3 R=reflect(V,N);
    vec2 st=vec2(atan(R.y,R.x)*.159155+.48,asin(clamp(R.z,-1.,1.))*.31831+.54);
    vec3 forest=texture2D(trees,st,1.25).rgb;
    float grazing=pow(1.-abs(dot(N,V)),3.);
    vec3 sky=mix(vec3(.48,.49,.54),vec3(.12,.23,.4),smoothstep(-.2,.5,R.z));
    vec3 tint=mix(forest*vec3(1.05,.93,.82),sky,smoothstep(.03,.42,abs(R.z)));
    float line=pow(max(0.,dot(R,normalize(vec3(-.53,.78,.22)))),128.);
    float warm=pow(1.-abs(sin(pt.x*1.5+pt.y*1.49)),2.)*exp(-6.*abs(localHeight-(shop?3.1:6.52)));
    vec3 lit=tint*(shop?.85:.65)+vec3(.74,.31,.085)*(warm+line*2.);
    gl_FragColor=vec4(lit,(shop?.37:.29)+.38*grazing);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 })
}
