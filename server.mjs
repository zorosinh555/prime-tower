import http from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
import {execFile} from 'node:child_process';
const base=fileURLToPath(new URL('./site/',import.meta.url));
const types={'.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.bin':'application/octet-stream','.gz':'application/octet-stream','.json':'application/json','.html':'text/html','.css':'text/css','.hdr':'application/octet-stream'};
const server=http.createServer((req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const f=resolve(base,'.'+(path==='/'?'/index.html':path));
  if(!f.startsWith(base)||!statSync(f).isFile())throw Error();
  const stat=statSync(f),etag='"'+stat.size+'-'+Math.trunc(stat.mtimeMs)+'"';
  res.setHeader('ETag',etag);
  if(req.headers['if-none-match']===etag){res.writeHead(304);res.end();return}
  res.writeHead(200,{'Content-Type':types[extname(f)]||'application/octet-stream','Content-Length':stat.size,'Cache-Control':'no-cache'});
  createReadStream(f).pipe(res)
 }catch{res.writeHead(404);res.end('Missing file')}
});
const open=process.argv.includes('--open');
server.listen(open?0:4193,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+server.address().port+'/';
 console.log('Prime Tower   '+url+'   Keep this window open during your tour.');
 if(open)execFile('explorer.exe',[url],()=>{})
})
