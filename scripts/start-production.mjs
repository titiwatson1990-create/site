import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { serveRoute } from '../server/vercel-adapter.mjs';

const root=resolve(fileURLToPath(new URL('../client-dist/',import.meta.url)));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.woff2':'font/woff2','.woff':'font/woff','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'};
const security={'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
const routes=new Set(['/api/config','/api/advisor','/robots.txt','/sitemap.xml']);
const server=createServer(async (req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(routes.has(path)){
   const request=new Request('http://'+(req.headers.host||'localhost')+req.url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Readable.toWeb(req),duplex:'half'})});
   const response=await serveRoute(request,path);
   res.writeHead(response.status,{...security,...Object.fromEntries(response.headers)});
   if(req.method==='HEAD'||!response.body)return res.end();
   return Readable.fromWeb(response.body).pipe(res);
  }
  if(path.startsWith('/api/')){res.writeHead(404,{'Content-Type':'application/json; charset=utf-8',...security});return res.end(JSON.stringify({error:'مسیر پیدا نشد.'}));}
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD',...security});return res.end();}
  let file=resolve(root,'.'+decodeURIComponent(path==='/'?'/index.html':path));let status=200;
  if(!file.startsWith(root+sep)||!(await fs.stat(file).catch(()=>null))?.isFile()){file=resolve(root,'404.html');status=404;}
  const stat=await fs.stat(file);
  res.writeHead(status,{'Content-Type':types[extname(file)]||'application/octet-stream','Content-Length':stat.size,'Cache-Control':path.startsWith('/assets/')?'public,max-age=31536000,immutable':'no-cache',...security});
  if(req.method==='HEAD')return res.end();
  createReadStream(file).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(500,security);res.end('خطای سرور');}
});
await fs.access(resolve(root,'index.html'));
const host=process.env.HOST||'127.0.0.1';
server.listen(Number(process.env.PORT||4173),host,()=>console.log('SCENTIFY production preview: http://'+host+':'+server.address().port));
