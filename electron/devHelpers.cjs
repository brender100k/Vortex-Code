const path = require('path');
const fs = require('fs');
const http = require('http');

const TRUSTED_DEV_PACKAGES = new Set([
  'react',
  'react-dom',
  'vite',
  '@vitejs/plugin-react',
  'tailwindcss',
  '@tailwindcss/vite',
  '@tailwindcss/postcss',
  'postcss',
  'autoprefixer',
  'lucide-react',
  'framer-motion',
  'typescript',
  '@types/react',
  '@types/react-dom',
  'clsx',
  'tailwind-merge',
  'tw-animate-css',
]);

const DEV_SAFE_NPM_NAME_RE = /^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i;
const DEV_ZIP_SKIP_DIRS = new Set(['.git', 'node_modules', '.cache', '.turbo']);

const PREVIEW_MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const DEV_PREVIEW_CSP =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https: data: blob:; style-src 'unsafe-inline' https: data: blob:; img-src https: data: blob:; font-src https: data: blob:; media-src https: data: blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';">`;

const DEV_PREVIEW_ERROR_AND_NAV_BRIDGE = `<script>(function(){try{
var recordedErrors=[];
var sendErr=function(msg){var clean=String(msg||'').slice(0,400);if(clean&&recordedErrors.indexOf(clean)===-1)recordedErrors.push(clean);try{parent.postMessage({type:'vortex-preview-error',message:clean},'*');}catch(_){}};
window.addEventListener('error',function(e){sendErr((e&&e.message)||'Erro de execução na página');});
window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;sendErr((r&&r.message)||String(r||'Erro assíncrono na página'));});
var origConsoleErr=console.error;
console.error=function(){try{var parts=[];for(var i=0;i<arguments.length;i++){parts.push(typeof arguments[i]==='string'?arguments[i]:String(arguments[i]));}var joined=parts.join(' ').trim();if(joined)sendErr(joined);}catch(_){}if(origConsoleErr)return origConsoleErr.apply(console,arguments);};
window.open=function(){return null;};
document.addEventListener('click',function(ev){
  var el=ev.target&&ev.target.closest?ev.target.closest('a[href]'):null;
  if(!el)return;
  var href=(el.getAttribute('href')||'').trim();
  if(!href||href==='#'){ev.preventDefault();return;}
  if(href.charAt(0)==='#'){
    ev.preventDefault();
    try{
      var targetId=href.slice(1);
      var target=document.getElementById(targetId)||document.querySelector('[name="'+targetId.replace(/"/g,'')+'"]');
      if(target&&target.scrollIntoView)target.scrollIntoView({behavior:'smooth'});
    }catch(_){}
    return;
  }
  // Keep preview strictly inside the site; never allow top/iframe navigation off the page
  if(/^(https?:|mailto:|tel:|\/\/|\/|[a-zA-Z0-9_-]+\.html)/i.test(href)){
    ev.preventDefault();
  }
},true);
window.addEventListener('message',function(ev){
  if(!ev.data||ev.data.type!=='vortex-preview-audit-request')return;
  setTimeout(function(){
    var brokenLinks=[];
    var brokenImages=[];
    var testedButtons=0;
    var testedLinks=0;
    var imgs=document.querySelectorAll('img');
    for(var i=0;i<imgs.length;i++){
      var img=imgs[i];
      if(img.complete&&img.naturalWidth===0){
        brokenImages.push(img.getAttribute('alt')||img.getAttribute('src')||'Imagem quebrada');
      }
    }
    var clickables=Array.prototype.slice.call(document.querySelectorAll('a[href], button')).slice(0,40);
    for(var j=0;j<clickables.length;j++){
      var el=clickables[j];
      var rect=el.getBoundingClientRect();
      if(rect.width===0||rect.height===0)continue;
      if(el.tagName==='A'){
        var href=(el.getAttribute('href')||'').trim();
        if(!href||href==='#'){
          brokenLinks.push('Link vazio ou apenas "#" em: '+(el.textContent||'').trim().slice(0,40));
          continue;
        }
        if(/^javascript:/i.test(href)){
          brokenLinks.push('Link javascript: inválido');
          continue;
        }
        if(href.charAt(0)==='#'){
          var tid=href.slice(1);
          var target=document.getElementById(tid)||document.querySelector('[name="'+tid.replace(/"/g,'')+'"]');
          if(!target){
            brokenLinks.push('Âncora sem destino: '+href);
          }else{
            el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
          }
          testedLinks++;
        }else{
          testedLinks++;
        }
      }else if(el.tagName==='BUTTON'){
        var bType=(el.getAttribute('type')||'button').toLowerCase();
        if(bType==='submit'||el.disabled)continue;
        try{
          el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
          testedButtons++;
        }catch(err){
          sendErr('Botão lançou erro: '+(err&&err.message||String(err)));
        }
      }
    }
    var rootEl=document.getElementById('root')||document.body;
    var whiteScreen=!rootEl||rootEl.innerHTML.trim().length===0||((document.body.innerText||'').trim().length<8&&document.body.getBoundingClientRect().height<40);
    var overflow=document.documentElement.scrollWidth>window.innerWidth+8;
    try{
      parent.postMessage({
        type:'vortex-preview-audit-result',
        testedButtons:testedButtons,
        testedLinks:testedLinks,
        brokenLinks:brokenLinks.slice(0,20),
        brokenImages:brokenImages.slice(0,15),
        consoleErrors:recordedErrors.slice(0,15),
        overflow:overflow,
        whiteScreen:whiteScreen
      },'*');
    }catch(_){}
  },120);
});
}catch(_){}})();</script>`;

function injectPreviewIsolation(html) {
  let out = String(html || '');
  if (/<head\b[^>]*>/i.test(out)) {
    return out.replace(
      /<head\b[^>]*>/i,
      (tag) => `${tag}\n${DEV_PREVIEW_CSP}\n${DEV_PREVIEW_ERROR_AND_NAV_BRIDGE}`
    );
  }
  if (/<html\b[^>]*>/i.test(out)) {
    return out.replace(
      /<html\b[^>]*>/i,
      (tag) => `${tag}\n<head>${DEV_PREVIEW_CSP}\n${DEV_PREVIEW_ERROR_AND_NAV_BRIDGE}</head>`
    );
  }
  return `<!doctype html><html><head><meta charset="utf-8">${DEV_PREVIEW_CSP}\n${DEV_PREVIEW_ERROR_AND_NAV_BRIDGE}</head><body>${out}</body></html>`;
}

function inspectPackageJsonDependencies(pkgObj, projectBaseReal) {
  const result = {
    declaredPackages: [],
    unknownPackages: [],
    invalidPackages: [],
    missingNodeModules: [],
  };
  if (!pkgObj || typeof pkgObj !== 'object') return result;

  const sections = [pkgObj.dependencies, pkgObj.devDependencies];
  const seen = new Set();
  for (const sec of sections) {
    if (!sec || typeof sec !== 'object') continue;
    for (const [rawName, rawVer] of Object.entries(sec)) {
      const name = String(rawName || '').trim();
      const ver = String(rawVer || '').trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);

      if (
        !DEV_SAFE_NPM_NAME_RE.test(name) ||
        name.startsWith('-') ||
        name.startsWith('.') ||
        /^(file:|git\+|git:|https?:|ssh:|link:|workspace:)/i.test(ver) ||
        /[;&|`$<>]/.test(ver)
      ) {
        result.invalidPackages.push(name || '(vazio)');
        continue;
      }

      result.declaredPackages.push(name);
      if (!TRUSTED_DEV_PACKAGES.has(name)) {
        result.unknownPackages.push(name);
      }

      if (projectBaseReal) {
        const modPkgJson = path.join(projectBaseReal, 'node_modules', ...name.split('/'), 'package.json');
        const modDir = path.join(projectBaseReal, 'node_modules', ...name.split('/'));
        if (!fs.existsSync(modPkgJson) && !fs.existsSync(modDir)) {
          result.missingNodeModules.push(name);
        }
      }
    }
  }
  return result;
}

function sanitizeBuildChildEnv(baseEnv) {
  const env = { ...(baseEnv || {}) };
  const stripKeys = [
    'GOOGLE_API_KEY',
    'GEMINI_API_KEY',
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'FIREBASE_TOKEN',
    'ELECTRON_RUN_AS_NODE',
  ];
  for (const k of stripKeys) {
    delete env[k];
  }
  env.NO_COLOR = '1';
  env.CI = 'true';
  return env;
}

function listAllZipFilesRecursive(baseReal, maxFiles = 2500) {
  const results = [];
  const boundary = baseReal.endsWith(path.sep) ? baseReal : baseReal + path.sep;

  function walk(dirReal) {
    if (results.length >= maxFiles) return;
    let entries;
    try {
      entries = fs.readdirSync(dirReal, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (results.length >= maxFiles) return;
      if (ent.isSymbolicLink()) continue;
      if (ent.isDirectory() && DEV_ZIP_SKIP_DIRS.has(ent.name)) continue;
      const full = path.join(dirReal, ent.name);
      if (!full.startsWith(boundary)) continue;
      const rel = path.relative(baseReal, full).split(path.sep).join('/');
      if (ent.isDirectory()) {
        walk(full);
      } else if (ent.isFile()) {
        try {
          const st = fs.statSync(full);
          results.push({ path: rel, size: st.size });
        } catch {
          // ignore unreadable file
        }
      }
    }
  }

  walk(baseReal);
  return results;
}

function resolveStaticServeFile(serveDirReal, urlPath) {
  let cleanPath = '/';
  try {
    cleanPath = decodeURIComponent(String(urlPath || '/').split('?')[0].split('#')[0]);
  } catch {
    return null;
  }
  if (cleanPath.includes('\0') || cleanPath.includes('\\')) return null;
  const rel = cleanPath.replace(/^\/+/, '');
  const parts = rel.split('/').filter(Boolean);
  for (const seg of parts) {
    if (seg === '.' || seg === '..' || seg.startsWith('.')) return null;
  }

  const boundary = serveDirReal.endsWith(path.sep) ? serveDirReal : serveDirReal + path.sep;
  let candidate = parts.length === 0 ? path.join(serveDirReal, 'index.html') : path.resolve(serveDirReal, ...parts);
  if (candidate !== serveDirReal && !candidate.startsWith(boundary)) return null;

  try {
    if (fs.existsSync(candidate)) {
      const real = fs.realpathSync(candidate);
      if (real !== serveDirReal && !real.startsWith(boundary)) return null;
      const st = fs.statSync(real);
      if (st.isDirectory()) {
        const subIndex = path.join(real, 'index.html');
        if (fs.existsSync(subIndex)) {
          const subReal = fs.realpathSync(subIndex);
          if (subReal.startsWith(boundary) && fs.statSync(subReal).isFile()) return subReal;
        }
        return null;
      }
      if (st.isFile()) return real;
    }
  } catch {
    return null;
  }

  // SPA fallback only for extensionless HTML routes
  const ext = path.extname(candidate).toLowerCase();
  if (!ext) {
    const fallbackIndex = path.join(serveDirReal, 'index.html');
    if (fs.existsSync(fallbackIndex)) {
      try {
        const fallbackReal = fs.realpathSync(fallbackIndex);
        if (fallbackReal.startsWith(boundary) && fs.statSync(fallbackReal).isFile()) {
          return fallbackReal;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function createLoopbackStaticServer(serveDirReal) {
  return new Promise((resolve, reject) => {
    const sockets = new Set();
    const server = http.createServer((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }
      const targetFile = resolveStaticServeFile(serveDirReal, req.url || '/');
      if (!targetFile) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(targetFile).toLowerCase();
      const mime = PREVIEW_MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(targetFile).pipe(res);
    });

    server.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });

    server.once('error', (err) => reject(err));
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr !== 'object') {
        reject(new Error('Falha ao obter porta local em 127.0.0.1.'));
        return;
      }
      const closeServer = () =>
        new Promise((done) => {
          for (const s of sockets) {
            try {
              s.destroy();
            } catch {
              // ignore
            }
          }
          sockets.clear();
          try {
            server.close(() => done());
          } catch {
            done();
          }
        });
      resolve({
        server,
        port: addr.port,
        url: `http://127.0.0.1:${addr.port}`,
        close: closeServer,
      });
    });
  });
}

module.exports = {
  TRUSTED_DEV_PACKAGES,
  DEV_PREVIEW_CSP,
  DEV_PREVIEW_ERROR_AND_NAV_BRIDGE,
  injectPreviewIsolation,
  inspectPackageJsonDependencies,
  sanitizeBuildChildEnv,
  listAllZipFilesRecursive,
  resolveStaticServeFile,
  createLoopbackStaticServer,
};
