// Only the static-host build splits oversized, optional original models.
const parts={"door": ["models/door.0.bin", "models/door.1.bin", "models/door.2.bin"], "bmwm3": ["models/bmwm3.0.bin", "models/bmwm3.1.bin"], "lamborgini": ["models/lamborgini.0.bin", "models/lamborgini.1.bin"], "urus": ["models/urus.0.bin", "models/urus.1.bin"]};
export async function model(loader,key,original){
 const files=original&&parts[key];
 if(!files)return loader.loadAsync('models/'+key+(original?'.glb':'-live.glb'));
 const chunks=await Promise.all(files.map(async url=>{
  const r=await fetch(url);
  if(!r.ok)throw Error(url);
  return r.arrayBuffer()
 }));
 return loader.parseAsync(await new Blob(chunks).arrayBuffer(),'')
}
