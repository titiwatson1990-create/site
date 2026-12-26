import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { serveRoute } from '../server/vercel-adapter.mjs';
import config from '../api/config.mjs';
import advisor from '../api/advisor.mjs';
import robots from '../api/robots.mjs';
import sitemap from '../api/sitemap.mjs';
const request=(path,init)=>new Request('https://scentify.example'+path,init);
const mockEnv={SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'sb_publishable_isolated_test',OPENAI_API_KEY:'synthetic-secret-never-live'};
const post=(q='عطر خنک')=>request('/api/advisor',{method:'POST',headers:{Authorization:'Bearer isolated-session','Content-Type':'application/json'},body:JSON.stringify({question:q})});

test('Vercel adapter: public config, privilege rejection, server-only AI key',async()=>{
 const response=await serveRoute(request('/api/config'),'/api/config',mockEnv);
 const body=await response.json();assert.deepEqual(body,{url:mockEnv.SUPABASE_URL,anonKey:mockEnv.SUPABASE_ANON_KEY,ai:true});
 assert.ok(!JSON.stringify(body).includes(mockEnv.OPENAI_API_KEY));assert.equal(response.headers.get('cache-control'),'no-store');
 const privileged=await serveRoute(request('/api/config'),'/api/config',{...mockEnv,SUPABASE_ANON_KEY:'sb_secret_isolated_test'});
 assert.deepEqual(await privileged.json(),{url:'',anonKey:'',ai:false});
 const legacy='a.'+Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')+'.b';
 assert.deepEqual(await (await serveRoute(request('/api/config'),'/api/config',{...mockEnv,SUPABASE_ANON_KEY:legacy})).json(),{url:'',anonKey:'',ai:false});
});
test('Vercel API route entrypoints expose the same methods and SEO URLs',async()=>{
 const prev=Object.fromEntries(['SUPABASE_URL','SUPABASE_ANON_KEY','OPENAI_API_KEY','OPENAI_MODEL'].map(k=>[k,process.env[k]]));
 try{
  for(const k in prev)delete process.env[k];
  assert.deepEqual(await (await config.fetch(request('/api/config'))).json(),{url:'',anonKey:'',ai:false});
  assert.equal((await advisor.fetch(post())).status,503);
  assert.match(await (await robots.fetch(request('/api/robots'))).text(),/Sitemap: https:\/\/scentify.example\/sitemap.xml/);
  const map=await sitemap.fetch(request('/api/sitemap'));assert.match(map.headers.get('content-type'),/application\/xml/);assert.match(await map.text(),/<loc>https:\/\/scentify.example\/app.html<\/loc>/);
  assert.equal(await (await robots.fetch(request('/robots.txt',{method:'HEAD'}))).text(),'');
 }finally{for(const [k,v] of Object.entries(prev))if(v===undefined)delete process.env[k];else process.env[k]=v;}
});
test('Vercel adapter: real advisor logic enforces authentication and quota; mocked service boundaries only',async()=>{
 assert.equal((await serveRoute(request('/api/advisor',{method:'POST'}),'/api/advisor',mockEnv)).status,401);
 const original=globalThis.fetch;let quota=true;const calls=[];const rows=JSON.parse(await readFile(new URL('../public/catalog-data.json',import.meta.url),'utf8'));
 const one=rows.find(p=>p.family.includes('مرکباتی')&&!p.accords.includes('شیرین'));
 const two=rows.find(p=>p.id!==one.id&&p.accords.includes('شیرین'));
 const valid={...one,family:['مرکباتی'],accords:['تازه'],notes:['Bergamot | ترنج'],seasons:['تابستان']};
 const blocked={...two,family:['مرکباتی'],accords:['شیرین'],notes:['Vanilla | وانیل'],seasons:['تابستان']};
 globalThis.fetch=async (url,options={})=>{
   const u=new URL(String(url));calls.push({path:u.pathname,body:options.body});
   if(u.pathname==='/auth/v1/user')return Response.json({id:'isolated-test-user'});
   if(u.pathname==='/rest/v1/rpc/claim_ai_request')return Response.json(quota);
   if(u.hostname==='api.openai.com')return Response.json({choices:[{message:{content:JSON.stringify({include:['مرکباتی'],exclude:['شیرین'],season:'تابستان',longevity:'',sillage:''})}}]});
   if(u.pathname==='/rest/v1/perfumes')return Response.json([valid,blocked]);
   if(u.pathname==='/rest/v1/recommendations')return new Response(null,{status:201});
   throw new Error('Unexpected mocked endpoint');
 };
 try{
   assert.equal((await serveRoute(post(''),'/api/advisor',mockEnv)).status,400);
   quota=false;assert.equal((await serveRoute(post(),'/api/advisor',mockEnv)).status,429);
   assert.ok(!calls.some(c=>c.path==='/v1/chat/completions'));
   quota=true;const result=await serveRoute(post(),'/api/advisor',mockEnv);assert.equal(result.status,200);const answer=await result.json();assert.deepEqual(answer.ids,[valid.id]);assert.ok(answer.summary);
   const saved=calls.find(c=>c.path==='/rest/v1/recommendations');assert.ok(saved);assert.deepEqual(JSON.parse(saved.body).perfume_ids,[valid.id]);
 }finally{globalThis.fetch=original;}
});
test('Built independent production HTTP server serves frontend, catalog, API and SEO',async(t)=>{
 const env={...process.env,PORT:'0',HOST:'127.0.0.1'};for(const k of ['SUPABASE_URL','SUPABASE_ANON_KEY','OPENAI_API_KEY','OPENAI_MODEL'])delete env[k];
 const child=spawn(process.execPath,['scripts/start-production.mjs'],{cwd:new URL('../',import.meta.url),env,stdio:['ignore','pipe','pipe']});
 t.after(()=>child.kill());
 const base=await new Promise((ok,fail)=>{let buf='';const timer=setTimeout(()=>fail(Error('Local production server startup timed out')),10000);child.stdout.on('data',data=>{buf+=data;const m=buf.match(/http:\/\/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(timer);ok('http://127.0.0.1:'+m[1]);}});child.once('exit',code=>{clearTimeout(timer);fail(Error('Server exit '+code));});child.once('error',fail);});
 const home=await fetch(base+'/');assert.equal(home.status,200);const html=await home.text();assert.match(html,/hero-olive/);
 assert.doesNotMatch(html,/fonts\.googleapis\.com/);const fontCSS=await fetch(base+'/fonts/home-fonts.css');assert.equal(fontCSS.status,200);const fontText=await fontCSS.text();const fonts=[...fontText.matchAll(/url\('\.\/([^']+)'\)/g)].map(m=>m[1]);assert.ok(fonts.length>=20);for(const file of new Set(fonts)){const res=await fetch(base+'/fonts/'+file);assert.equal(res.status,200);assert.equal(res.headers.get('content-type'),'font/woff2');}
 const asset=html.match(/(?:src|href)="(\/assets\/[^"]+\.js)"/)?.[1];assert.ok(asset);assert.equal((await fetch(base+asset)).status,200);
 const app=await fetch(base+'/app.html');assert.equal(app.status,200);assert.match(await app.text(),/id="root"/);
 const data=await (await fetch(base+'/catalog-data.json')).json();assert.equal(data.length,2233);assert.equal(new Set(data.map(p=>p.brand)).size,191);
 assert.equal((await fetch(base+'/hero.webp')).status,200);assert.equal((await fetch(base+'/favicon.ico')).status,200);
 const c=await fetch(base+'/api/config');assert.deepEqual(await c.json(),{url:'',anonKey:'',ai:false});
 assert.equal((await fetch(base+'/api/advisor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'عطر خنک'})})).status,503);
 assert.match(await (await fetch(base+'/robots.txt')).text(),new RegExp(base+'/sitemap.xml'));
 assert.match(await (await fetch(base+'/sitemap.xml')).text(),/<urlset/);
 assert.equal((await fetch(base+'/not-real')).status,404);
 assert.equal((await fetch(base+'/api/not-real')).status,404);
});
