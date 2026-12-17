// Use the facade projection already on screen for the approach. On orbit use
// its actual perspective and colour buffer. The reveal is a live 3D floor.
const byId=id=>document.getElementById(id);
const ease='cubic-bezier(.45,.02,.15,1)';
export function approach(level,label,orbit){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||!Element.prototype.animate)return;
 const source=byId('frame'),band=byId('bands').querySelector('[data-floor="'+Math.max(0,level)+'"]');
 let {width,height,left,top}=source.getBoundingClientRect(),src=byId('render').currentSrc;
 let line=band.getAttribute('d').slice(1,-1).split('L').map(s=>s.split(',').map(Number));
 let bottom=line.slice(0,line.length/2),upper=line.slice(line.length/2).reverse();
 if(!orbit&&!src)return;
 if(orbit?.snapshot){
  const snap=orbit.snapshot(level);
  ({width,height,left,top}=snap.bounds);({upper,bottom,src}=snap);
 }else if(orbit){
  orbit.draw();src=orbit.canvas.toDataURL('image/jpeg',.98);
  width=innerWidth;height=innerHeight;left=top=0;
  const lo=level>0?3.88+3.355*(level-1):.04,hi=lo+(level>0?3.355:3.84);
  const cam=orbit.camera,vec=cam.position.clone();
  const pt=(x,y,z)=>{vec.set(x,y,z).project(cam);return [(vec.x+1)*800,(1-vec.y)*450]};
  const corners=[[-22,-12.65],[-22,12.65],[22,12.65],[22,-12.65]];
  const edges=corners.filter(([x,y])=>cam.position.x*Math.sign(x)>22||cam.position.y*Math.sign(y)>12.65)
   .sort((a,b)=>pt(...a,lo)[0]-pt(...b,lo)[0]);
  if(edges.length<2)return;
  upper=edges.map(p=>pt(...p,hi));bottom=edges.map(p=>pt(...p,lo));
 }
 const x=(upper[0][0]+upper.at(-1)[0])/2,y=upper.reduce((a,p,i)=>a+p[1]+bottom[i][1],0)/(2*upper.length);
 const ox=x*width/1600,oy=y*height/900,zoom=Math.max(1.36,Math.min(3.4,innerWidth*1.14/(width*(upper.at(-1)[0]-upper[0][0])/1600)));
 const wrap=document.createElement('div');wrap.className='approach';
 const stage=document.createElement('div');wrap.append(stage);
 stage.style.cssText='position:absolute;left:'+left+'px;top:'+top+'px;width:'+width+'px;height:'+height+'px;transform-origin:'+ox+'px '+oy+'px';
 const image=(pts,kind)=>{
  const item=new Image();item.src=src;item.className=kind;
  item.style.clipPath='polygon('+pts.map(([u,v])=>u/16+'% '+v/9+'%').join(',')+')';
  stage.append(item);return item
 };
 const edge=points=>[[0,points[0][1]],...points,[1600,points.at(-1)[1]]];
 const roof=image([[0,0],[1600,0],...edge(upper).reverse()],'cap');
 const foot=image([...edge(bottom),[1600,900],[0,900]],'foot');
 const mid=image([...edge(upper),...edge(bottom).reverse()],'slice');
 const glow=document.createElement('div');glow.className='glow';glow.style.clipPath=mid.style.clipPath;stage.append(glow);
 const tag=document.createElement('span');tag.textContent=label;wrap.append(tag);document.body.append(wrap);
 const transform='translate('+(innerWidth*.5-left-ox)+'px,'+(innerHeight*.49-top-oy)+'px) scale('+zoom+')';
 const zoomed=stage.animate([{transform:'none'},{transform}],{duration:760,easing:ease,fill:'forwards'}).finished;
 return {
  async reveal(){
   await zoomed;
   if(!wrap.isConnected)return;
   const opts={duration:910,easing:ease,fill:'forwards'};
   for(const [img,s] of [[roof,-1],[foot,1]]){
    img.animate([{transform:'none',opacity:1},{opacity:.94,offset:.45},{transform:'translateY('+s*90+'vh)',opacity:0}],opts)
   }
   wrap.animate([{backgroundColor:'#182339'},{backgroundColor:'transparent'}],opts);
   for(const el of [glow,mid,tag])el.animate([{opacity:1},{opacity:0,transform:'perspective(850px) rotateX(-48deg) scale(1.12)'}],{...opts,duration:600});
   await new Promise(done=>setTimeout(done,910))
  },
  remove(){wrap.remove()}
 }
}
