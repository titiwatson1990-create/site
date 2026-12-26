// DOM contract test for the original template's actual module, without a browser binary.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {test} from 'node:test';
const html=await fs.readFile(new URL('../index.html',import.meta.url),'utf8');
const original=await fs.readFile(new URL('../design-reference/index.html',import.meta.url),'utf8');
const extractCss=s=>s.match(/<style>([\s\S]*?)<\/style>/)?.[1];
const rows=JSON.parse(await fs.readFile(new URL('../public/catalog-data.json',import.meta.url),'utf8'));
class Element {
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attributes={};this.style={};this.value='';this.className='';this.hidden=false;this._text='';this._html='';}
  get classList(){return {contains:n=>this.className.split(/\s+/).includes(n),toggle:(n,on)=>{let a=this.className.split(/\s+/).filter(Boolean);let next=on??!a.includes(n);this.className=[...a.filter(x=>x!==n),...(next?[n]:[])].join(' ');},remove:n=>{this.className=this.className.split(/\s+/).filter(x=>x!==n).join(' ');}};}
  get options(){return this.children;} remove(i){this.children.splice(i,1);} setAttribute(k,v){this.attributes[k]=String(v);} getAttribute(k){return this.attributes[k]??null;} removeAttribute(k){delete this.attributes[k];if(k==='href')delete this.href;}
  append(...a){this.children.push(...a);} appendChild(a){this.append(a);return a;} replaceChildren(...a){this.children=[...a];this._html='';this._text='';}
  set innerHTML(v){this.replaceChildren();this._html=String(v);} get innerHTML(){return this._html;}
  set textContent(v){this.replaceChildren();this._text=String(v);} get textContent(){return this._text||this.children.map(c=>c.textContent||'').join('');}
  scrollIntoView(){} focus(){}
}
const walk=(root)=>[root,...root.children.flatMap(walk)];
test('original CSS unchanged; demo dataset removed; every inline handler supplied by the actual home module',async()=>{
 assert.equal(extractCss(html),extractCss(original));assert.doesNotMatch(html,/const PERFUMES = \[/);
 const ids=new Map([...html.matchAll(/<([a-z][a-z0-9-]*)\b[^>]*\bid="([^"]+)"[^>]*>/gi)].map(m=>[m[2],new Element(m[1])]));
 for(const el of ids.values())if(el.tagName==='SELECT')el.append(new Element('option'));
 const all=()=>[...ids.values()].flatMap(walk);
 const storage=new Map();const previousFetch=globalThis.fetch;
 globalThis.document={readyState:'complete',getElementById:id=>ids.get(id)||null,createElement:tag=>new Element(tag),querySelectorAll:s=>s==='.perfume-card'?all().filter(x=>x.classList.contains('perfume-card')):[],addEventListener(){}};
 globalThis.window={innerWidth:1440};globalThis.location={href:''};globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))};
 globalThis.fetch=async (path)=>path==='/api/config'?Response.json({url:'',anonKey:'',ai:false}):Response.json(rows);
 try{
   await import('../src/home.js');
   for(let tries=0;tries<100&&ids.get('total-records').textContent!=='۲٬۲۳۳';tries++)await new Promise(r=>setTimeout(r,10));
   assert.equal(ids.get('total-records').textContent,'۲٬۲۳۳');assert.equal(ids.get('total-brands').textContent,'۱۹۱');
   for(const [,handler] of html.matchAll(/on(?:click|input|change)="(\w+)\(/g))assert.equal(typeof window[handler],'function',handler);
   const grid=ids.get('perfume-grid');assert.equal(grid.children.length,12);assert.ok(ids.get('brand-select').children.length>=192);
   assert.equal(ids.get('retailers-grid').children.length,4);assert.ok(ids.get('retailers-grid').children.every(x=>x.children[1].href.startsWith('https://')));
   const prevFirst=grid.children[0].children[0].dataset.id;ids.get('pagination').children[2].onclick();assert.notEqual(grid.children[0].children[0].dataset.id,prevFirst);
   ids.get('brand-select').value='CHANEL';window.applyFilters();assert.ok(grid.children.length>0);assert.ok(grid.children.every(w=>rows.some(p=>p.id===w.children[0].dataset.id&&p.brand==='CHANEL')));
   ids.get('search-input').value='qwerty_not_real_123';window.applyFilters();assert.equal(grid.children[0].className,'empty-state');assert.equal(ids.get('dossier-panel').hidden,true);
   window.resetAllFilters();assert.equal(grid.children.length,12);assert.equal(ids.get('dossier-panel').hidden,false);
   grid.children[0].children[0].onclick();const selected=grid.children[0].children[0].dataset.id;window.toggleCurrentBookmark();assert.equal(ids.get('saved-count').textContent,'۱');assert.ok(JSON.parse(storage.get('scentify-guest-favorites')).includes(selected));
   window.toggleSavedOnly();assert.equal(grid.children.length,1);window.addToCompare();assert.ok(JSON.parse(storage.get('scentify-compare')).includes(selected));window.addToCompare();assert.equal(location.href,'/app.html#/compare');
   assert.equal(ids.get('dossier-detail').href,'/app.html#/perfume/'+encodeURIComponent(selected));assert.ok(ids.get('dossier-source').href.startsWith('https://'));
 } finally {globalThis.fetch=previousFetch;delete globalThis.document;delete globalThis.window;delete globalThis.location;delete globalThis.localStorage;}
});
