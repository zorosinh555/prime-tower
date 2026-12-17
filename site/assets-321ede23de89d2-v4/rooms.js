// Positions share the source plan axes. Reflections for flats 01/04/05 are applied by Viewer.
export const extra={
 skyDeck:['Balcony',4.05,10.08,.99,.10],
 bedWest:['Bedroom 3',-17.72,5.58,-.69,.73],
 bedSouth:['Bedroom 4',-18.04,4.57,-.58,-.82],
 bathTwo:['Guest bath',-20.14,9.88,-.75,-.67],
 bathThree:['En suite',-15.1,11.46,.32,-.94],
 wash:['Powder room',-16.02,3.02,-.85,-.53],
 utility:['Utility',-14.94,1.24,.89,-.35],
 bedEast:['Bedroom 2',.8,9.51,.54,.84],
 bedGarden:['Bedroom 3',-2.76,8.38,-.87,-.51],
 bathNorth:['Main bath',-3.72,12.83,-.21,-.98],
 bathWest:['Guest bath',-3.53,9.49,-.31,.95],
 bathSouth:['Powder room',-.57,6.99,-.21,-.98],
 pantry:['Utility',-.45,4.12,-.25,-.97]
};
export function planRoom(id,x,y){
 if(id===3){
  if(y>9.6&&x>3.31&&x<6.85&&y<11.3)return 'skyDeck';
  if(x< -6.67||x>6.85||y<2.38||y>13.91)return;
  if(y>9.02){
   if(x< -4.59||x>3.38)return;
   if(x< -3.09)return y>11.68?'bathNorth':'bathWest';
   return x<.18?'12':'bedEast'
  }
  if(x< -2.45&&y<5.86)return;
  if(x< -2.25&&y>5.86)return 'bedGarden';
  if(x<-.71&&y>=7.41)return 'bedGarden';
  if(x<-.65&&y<7.41)return y<4.63?'pantry':y>5.86?'bathSouth':'20';
  if(x<3.36)return y<5.4?'20':'13';
  return y<3.1?'central':x>5.32?'19':'11'
 }
 if(x< -22||x> -6.78||y<0||y>12.66)return;
 if(x> -12.17&&y>7.48)return y<9.06?'10':undefined;
 if(x< -19.72&&y>8.52)return y>10.77?'18':'bathTwo';
 if(x< -15.64&&y>8.52)return '06';
 if(x< -14&&x> -15.64&&y>10.06)return 'bathThree';
 if(x< -16.88&&y>4.99)return 'bedWest';
 if(x< -17.49&&y>1.78)return 'bedSouth';
 if(x< -15.64&&y>1.78&&y<3.39)return 'wash';
 if(x< -12.1&&x>=-15.64&&y>5.92)return '07';
 if(x< -11.0&&y<2.61)return x< -15.64?'utility':'08';
 if(y<2.48)return;
 if(x< -12.1)return '05';
 return y<3.56?'17':x< -10.28?'09':'04'
}
export function amenityAt(x,y){
 if(y>16&&y<29)return 'g03';
 if(Math.abs(x)>21.2||Math.abs(y)>12)return;
 if(y>4.32)return 'gStore';
 if(y< -2.57){
  if(x< -6.91)return 'g05';
  if(x< -3.11)return 'gPlay';
  if(x<3.13)return 'gStair';
  if(x<6.76)return 'gRear';
  return x<12.07?'gGames':x<15.39?'gYoga':'g11'
 }
 return x< -10.86?'gService':x>15.39?'gRead':x>10.86?'gOffice':'g10'
}

// An unobstructed short move stays entirely in world space. Further apart rooms
// get an optical transition between two safe viewpoints instead of crossing walls.
export function clearPath(v,from,to){
 const delta=to.clone().sub(from),length=delta.length();
 if(length>4.5||Math.abs(delta.z)>.4)return false;
 if(length<.05)return true;
 delta.normalize();
 const ray=v.ray,eye=from.clone();
 for(let t=0;t<length;t+=.32){
  eye.copy(from).addScaledVector(delta,t);v.grid.select(eye);
  ray.far=Math.min(length-t,.38);
  for(const h of [0,-.64]){
   ray.set(eye,delta);
   if(h)ray.ray.origin.z+=h;
   if(v.grid.distance(ray)<Infinity)return false
  }
 }
 return true
}
const ease=t=>t*t*t*(10-15*t+6*t*t);
export class RoomMotion{
 constructor(canvas){
  this.canvas=canvas;this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
 }
 // Move toward the picked point while the roof is open, before switching
 // to the eye-level camera. Stop above the walls to avoid crossing geometry.
 descend(v,focus){
  const c=v.camera,from=c.position.clone(),target=v.ctrl.target.clone();
  const ray=from.clone().set(2*focus.x/innerWidth-1,1-2*focus.y/innerHeight,.5).unproject(c).sub(from);
  const end=from.clone().addScaledVector(ray,(target.z-from.z)/ray.z);
  const dest=from.clone().sub(target).normalize().multiplyScalar(6.4).add(end);
  dest.z=Math.max(dest.z,target.z+4.6);
  v.ctrl.enabled=false;
  const start=performance.now();
  return new Promise((done,fail)=>{
   const step=now=>{
    try{
     const t=Math.min(1,Math.max(0,(now-start)/730)),a=ease(t);
     c.position.lerpVectors(from,dest,a);c.position.z+=Math.sin(t*Math.PI)*.85;
     c.lookAt(v.ctrl.target.lerpVectors(target,end,a));v.draw();
     if(t<1)requestAnimationFrame(step);
     else{this.capture(v,null,true);done()}
    }catch(error){fail(error)}
   };
   requestAnimationFrame(step)
  })
 }
 arrival(v){
  return {from:v.camera.position.clone(),pan:v.yaw-.075,tilt:v.pitch-.42,zoom:Math.min(90,v.camera.fov+12)}
 }
 capture(v,focus,still=false){
  if(this.reduced.matches||v.mobile)return;
  this.layer?.remove();
  const layer=this.layer=document.createElement('canvas');
  const scale=Math.min(1,960/Math.max(1,this.canvas.width));
  layer.className='room-out';
  layer.width=Math.max(2,Math.round(this.canvas.width*scale));
  layer.height=Math.max(2,Math.round(this.canvas.height*scale));
  v.draw();layer.getContext('2d',{alpha:true}).drawImage(this.canvas,0,0,layer.width,layer.height);
  if(focus)layer.style.transformOrigin=focus.x+'px '+focus.y+'px';
  this.canvas.after(layer);
  if(!still)layer.animate([{transform:'scale(1)'},{transform:focus?'scale(1.55)':'scale(1.19)'}],{duration:740,easing:'cubic-bezier(.24,.04,.08,1)',fill:'forwards'})
 }
 end(v){
  const f=this.flight;
  if(f){v.camera.fov=f.fov;v.camera.updateProjectionMatrix();this.flight=null;v.dirty()}
  this.layer?.remove();this.layer=null
 }
 change(v,n,id){
  this.end(v);
  const c=v.camera,from=c.position.clone(),pan=v.yaw,tilt=v.pitch,zoom=c.fov;
  const {position}=v.pose(n,id);
  const glide=!this.reduced.matches&&clearPath(v,from,position);
  if(!glide)this.capture(v);
  v.enter(n,id);
  this.begin(v,glide?{from,pan,tilt,zoom}:null)
 }
 begin(v,glide){
  const c=v.camera;
  if(this.reduced.matches){this.end(v);return}
  if(glide)this.flight={glide,to:c.position.clone(),at:performance.now(),duration:750,yaw:v.yaw,pitch:v.pitch,fov:c.fov};
  if(this.layer){
   const layer=this.layer;
   const anim=layer.animate([{opacity:1},{opacity:0}],{duration:525,easing:'cubic-bezier(.36,.03,.19,1)',fill:'forwards'});
   anim.onfinish=()=>{layer.remove();if(this.layer===layer)this.layer=null}
  }
  // A cut across walls only needs one new 3D frame. The compositor handles the zoom.
  if(glide)this.tick(v,performance.now());else v.dirty()
 }
 tick(v,now){
  const f=this.flight;if(!f)return;
  const t=Math.max(0,Math.min(1,(now-f.at)/f.duration)),a=ease(t),g=f.glide;
  v.camera.position.lerpVectors(g.from,f.to,a);
  const delta=f.yaw-g.pan;
  v.yaw=g.pan+Math.atan2(Math.sin(delta),Math.cos(delta))*a;
  v.pitch=g.tilt+(f.pitch-g.tilt)*a;
  v.camera.fov=g.zoom+(f.fov-g.zoom)*a-2.2*Math.sin(a*Math.PI)
  v.camera.updateProjectionMatrix();v.look();
  if(t===1){v.yaw=f.yaw;this.flight=null}
 }
}

export function canClose(d,camera){
 const c=d.center,p=camera.position;
 return Math.abs(c.y-p.y)>.34||Math.abs(c.x-p.x)>d.half
}

