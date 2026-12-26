import fs from 'node:fs';
import path from 'node:path';

// Package the Vite frontend and server API into one independently deployable worker.
const assets = {};
const types = {'.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2','.woff':'font/woff','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'};
function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir,name);
    if (fs.statSync(p).isDirectory()) walk(p);
    else assets['/'+path.relative('client-dist',p).split(path.sep).join('/')] = {
      type: types[path.extname(p)] || 'application/octet-stream',
      data: fs.readFileSync(p).toString('base64')
    };
  }
}
walk('client-dist');
fs.mkdirSync('dist/server',{recursive:true});
fs.writeFileSync('dist/server/index.js',`const ASSETS=${JSON.stringify(assets)};\n`+fs.readFileSync('worker/index.js','utf8'));
console.log('Worker packaged',Object.keys(assets).length,'assets',fs.statSync('dist/server/index.js').size,'bytes');

// The hosted Site archive also needs its retained deployment manifest.
if (fs.existsSync('.openai/hosting.json')) {
  fs.mkdirSync('dist/.openai', {recursive:true});
  fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
}
