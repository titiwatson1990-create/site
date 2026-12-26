// Optional interactive browser QA. Install Playwright and its Chromium browser, or set CHROMIUM_PATH.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const server=createServer(async (req,res)=>{
 try { const url='http://127.0.0.1'+req.url;const chunks=[];for await(const chunk of req)chunks.push(chunk);const response=await worker.fetch(new Request(url,{method:req.method,headers:req.headers, ...(req.method!=='GET'&&req.method!=='HEAD'?{body:Buffer.concat(chunks)}:{})}),{});res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer())); } catch(e){res.writeHead(500);res.end('test server error');console.error(e);}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
const errors=[];
async function contextPage(viewport){const context=await browser.newContext({viewport});const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url());});await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({status:200,contentType:'text/css',body:''}));await page.route('https://fonts.gstatic.com/**',r=>r.abort());await page.goto(base);await page.waitForFunction(()=>document.getElementById('result-counter')?.textContent?.includes('۲٬۲۳۳'),null,{timeout:20000});return {context,page};}
try {
 const {context,page}=await contextPage({width:1440,height:960});
 assert.equal(await page.locator('#perfume-grid .perfume-card').count(),12);
 assert.equal(await page.locator('#total-records').textContent(),'۲٬۲۳۳');
 assert.equal(await page.locator('#total-brands').textContent(),'۱۹۱');
 assert.equal(await page.locator('.hero-olive').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(149, 163, 97)');
 await page.screenshot({path:process.env.QA_DESKTOP_SCREENSHOT||'qa-desktop.png',fullPage:false});
 await page.locator('#pagination').getByRole('button',{name:'بعدی'}).click();await page.locator('#pagination').getByText(/صفحه ۲/).waitFor();
 await page.locator('#brand-select').selectOption('CHANEL');assert.match(await page.locator('#result-counter').textContent(),/عطر/);assert.ok(await page.locator('#perfume-grid .perfume-card').count()>0);
 await page.locator('#search-input').fill('qwerty_not_real_123');await page.locator('#perfume-grid .empty-state').waitFor();
 await page.locator('#perfume-grid button').click();assert.equal(await page.locator('#perfume-grid .perfume-card').count(),12);
 await page.locator('#perfume-grid .perfume-card').first().click();const id=await page.locator('#perfume-grid .perfume-card.is-selected').getAttribute('data-id');assert.ok(id);
 await page.locator('#dossier-bookmark-btn').click();assert.equal(await page.locator('#saved-count').textContent(),'۱');await page.locator('#saved-filter-btn').click();assert.equal(await page.locator('#perfume-grid .perfume-card').count(),1);
 await page.locator('#dossier-compare').click();assert.equal(await page.locator('#dossier-compare').textContent(),'مشاهده مقایسه');await page.locator('#dossier-compare').click();await page.waitForURL('**/app.html#/compare');await page.locator('.compare-table').waitFor({timeout:15000});assert.ok(await page.locator('.compare-table th').count()>=2);
 await page.goto(base+'/app.html#/perfume/'+encodeURIComponent(id));await page.locator('.detail-grid').waitFor({timeout:15000});
 await page.goto(base+'/app.html#/brands');await page.locator('.brand-card').first().waitFor({timeout:15000});
 await page.goto(base+'/app.html#/recommend');await page.getByText('عطریاب',{exact:false}).first().waitFor({timeout:15000});
 await page.goto(base+'/app.html#/login');await page.getByText('اتصال Supabase هنوز تنظیم نشده است.',{exact:false}).first().waitFor();
 await page.goto(base+'/app.html#/advisor');await page.getByText(/مشاور/).first().waitFor();
 await page.goto(base+'/app.html#/admin');await page.getByText(/مدیریت/).first().waitFor();
 await page.goto(base);await page.waitForFunction(()=>document.getElementById('result-counter')?.textContent?.includes('۲٬۲۳۳'));assert.equal(await page.locator('#retailers-grid a').count(),4);for(const l of await page.locator('#retailers-grid a').evaluateAll(as=>as.map(a=>a.href)))assert.ok(l.startsWith('https://'));
 assert.equal(await page.locator('#saved-count').textContent(),'۱');
 await context.close();
 const mobile=await contextPage({width:390,height:844});await mobile.page.screenshot({path:process.env.QA_MOBILE_SCREENSHOT||'qa-mobile.png',fullPage:false});
 const overflow=await mobile.page.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(overflow.scroll<=overflow.w+1,JSON.stringify(overflow));
 await mobile.page.locator('#search-input').fill('ترنج');assert.ok(await mobile.page.locator('#perfume-grid .perfume-card').count()>0);await mobile.context.close();
 assert.deepEqual(errors,[]);console.log('PASS: desktop/mobile, real counts, original olive palette, search/filter/reset, pagination, persistent bookmarks, compare, detail, brands, account/admin/advisor unconfigured states, four retailer links, no JS/HTTP errors, no mobile horizontal overflow.');
} finally {await browser.close();await new Promise(r=>server.close(r));}
