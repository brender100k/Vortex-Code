import JSZip from 'jszip';

export interface ParsedDevFileOp {
  path: string;
  action: 'create' | 'edit' | 'delete';
  content: string;
}

export interface DiffLine {
  type: 'same' | 'add' | 'remove';
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface ComputedDiff {
  lines: DiffLine[];
  added: number;
  removed: number;
  truncated?: boolean;
}

const SKIP_SEGMENTS = new Set(['.git', 'node_modules']);

/**
 * Validates and normalizes a relative project file path.
 * Blocks absolute paths, Windows drive letters, UNC paths, null bytes,
 * `..` traversal, and `.git` / `node_modules` writes.
 */
export function normalizeSafeRelativePath(rawPath: string): string | null {
  let s = String(rawPath || '').trim();
  if (!s || s.length > 260) return null;
  if (s.includes('\0') || /[\r\n]/.test(s)) return null;
  if (/^[a-zA-Z]:/.test(s)) return null;
  if (s.startsWith('/') || s.startsWith('\\')) return null;

  s = s.replace(/\\/g, '/').replace(/^\.\//, '');
  const parts = s.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  for (const seg of parts) {
    if (seg === '.' || seg === '..') return null;
    if (SKIP_SEGMENTS.has(seg)) return null;
    if (/[<>:"|?*]/.test(seg)) return null;
  }

  return parts.join('/');
}

/**
 * Extracts `<vortex_file path="..." action="create|edit|delete">...</vortex_file>`
 * blocks from a Dev mode AI response and strips them from the visible chat prose.
 */
export function parseDevFileBlocks(rawText: string): {
  cleanText: string;
  files: ParsedDevFileOp[];
  activeFileHint: string;
} {
  const input = String(rawText || '');
  const files: ParsedDevFileOp[] = [];
  const regex = /<vortex_file\b([^>]*)>([\s\S]*?)<\/vortex_file>/gi;

  const cleanWithoutClosed = input.replace(regex, (_match, rawAttrs: string, rawBody: string) => {
    const pathMatch = rawAttrs.match(/\bpath\s*=\s*["']([^"']+)["']/i);
    const actionMatch = rawAttrs.match(/\baction\s*=\s*["']([^"']+)["']/i);
    const rawPath = pathMatch ? pathMatch[1].trim() : '';
    const safePath = normalizeSafeRelativePath(rawPath);
    const actionRaw = (actionMatch ? actionMatch[1] : 'create').trim().toLowerCase();
    const action: 'create' | 'edit' | 'delete' =
      actionRaw === 'delete' || actionRaw === 'remove'
        ? 'delete'
        : actionRaw === 'edit' || actionRaw === 'update' || actionRaw === 'modify'
          ? 'edit'
          : 'create';

    if (safePath) {
      let content = rawBody;
      // Strip single leading/trailing newline produced by XML tag formatting
      if (content.startsWith('\r\n')) content = content.slice(2);
      else if (content.startsWith('\n')) content = content.slice(1);
      if (content.endsWith('\r\n')) content = content.slice(0, -2);
      else if (content.endsWith('\n')) content = content.slice(0, -1);
      // Avoid accidental markdown fence wrapping inside <vortex_file>
      const fenced = content.match(/^```[a-zA-Z0-9_+-]*\r?\n([\s\S]*?)\r?\n```$/);
      if (fenced) content = fenced[1];

      files.push({
        path: safePath,
        action,
        content: action === 'delete' ? '' : content,
      });
    }
    return '';
  });

  // Hide any trailing incomplete <vortex_file ...> block during live streaming
  let activeFileHint = '';
  let finalClean = cleanWithoutClosed;
  const openIdx = finalClean.search(/<vortex_file\b/i);
  if (openIdx !== -1) {
    const tail = finalClean.slice(openIdx);
    const hintMatch = tail.match(/\bpath\s*=\s*["']([^"']+)["']/i);
    activeFileHint = hintMatch ? hintMatch[1].trim() : '...';
    finalClean = finalClean.slice(0, openIdx);
  } else {
    // Also hide partial "<vortex_f" prefix at the very tail
    const ltIdx = finalClean.lastIndexOf('<');
    if (ltIdx !== -1 && finalClean.length - ltIdx < 16) {
      const maybe = finalClean.slice(ltIdx).toLowerCase();
      if ('<vortex_file'.startsWith(maybe) || '</vortex_file>'.startsWith(maybe)) {
        finalClean = finalClean.slice(0, ltIdx);
      }
    }
  }

  finalClean = finalClean
    .replace(/<\/vortex_file>/gi, '')
    .replace(/<\|(?:end|eot_id|im_end|start|assistant|begin_of_text)\|>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText: finalClean, files, activeFileHint };
}

/**
 * Pure TypeScript line-by-line diff (LCS with safe cap for very large files).
 */
export function computeUnifiedDiff(before: string, after: string): ComputedDiff {
  const normA = String(before ?? '').replace(/\r\n/g, '\n');
  const normB = String(after ?? '').replace(/\r\n/g, '\n');

  if (normA === normB) {
    const lines = normB === '' ? [] : normB.split('\n');
    return {
      lines: lines.map((text, i) => ({ type: 'same', text, oldLine: i + 1, newLine: i + 1 })),
      added: 0,
      removed: 0,
    };
  }

  const a = normA === '' ? [] : normA.split('\n');
  const b = normB === '' ? [] : normB.split('\n');

  // New file fast-path
  if (a.length === 0) {
    return {
      lines: b.map((text, i) => ({ type: 'add', text, newLine: i + 1 })),
      added: b.length,
      removed: 0,
    };
  }

  // Deleted file fast-path
  if (b.length === 0) {
    return {
      lines: a.map((text, i) => ({ type: 'remove', text, oldLine: i + 1 })),
      added: 0,
      removed: a.length,
    };
  }

  const MAX_CELLS = 400_000;
  if (a.length * b.length > MAX_CELLS) {
    // Simple prefix/suffix fallback for very large files to keep UI instantaneous
    let prefix = 0;
    while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++;
    let suffix = 0;
    while (
      suffix < a.length - prefix &&
      suffix < b.length - prefix &&
      a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
    ) {
      suffix++;
    }
    const out: DiffLine[] = [];
    for (let i = 0; i < prefix; i++) {
      out.push({ type: 'same', text: a[i], oldLine: i + 1, newLine: i + 1 });
    }
    const removedSlice = a.slice(prefix, a.length - suffix);
    const addedSlice = b.slice(prefix, b.length - suffix);
    removedSlice.forEach((text, i) => out.push({ type: 'remove', text, oldLine: prefix + i + 1 }));
    addedSlice.forEach((text, i) => out.push({ type: 'add', text, newLine: prefix + i + 1 }));
    for (let i = 0; i < suffix; i++) {
      const oi = a.length - suffix + i;
      const ni = b.length - suffix + i;
      out.push({ type: 'same', text: a[oi], oldLine: oi + 1, newLine: ni + 1 });
    }
    return { lines: out, added: addedSlice.length, removed: removedSlice.length, truncated: true };
  }

  const m = a.length;
  const n = b.length;
  const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) row[j] = nextRow[j + 1] + 1;
      else row[j] = row[j + 1] >= nextRow[j] ? row[j + 1] : nextRow[j];
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: a[i], oldLine: i + 1, newLine: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'remove', text: a[i], oldLine: i + 1 });
      removed++;
      i++;
    } else {
      out.push({ type: 'add', text: b[j], newLine: j + 1 });
      added++;
      j++;
    }
  }
  while (i < m) {
    out.push({ type: 'remove', text: a[i], oldLine: i + 1 });
    removed++;
    i++;
  }
  while (j < n) {
    out.push({ type: 'add', text: b[j], newLine: j + 1 });
    added++;
    j++;
  }

  return { lines: out, added, removed };
}

/**
 * Generates and downloads a real `.zip` archive from an in-memory virtual project (web mode).
 */
export async function downloadVirtualProjectZip(
  projectName: string,
  files: Record<string, string>
): Promise<{ ok: boolean; fileCount: number }> {
  const safeName =
    String(projectName || 'vortex-project')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'vortex-project';

  const zip = new JSZip();
  let fileCount = 0;

  for (const [rawPath, content] of Object.entries(files)) {
    const safePath = normalizeSafeRelativePath(rawPath);
    if (!safePath) continue;
    zip.file(safePath, content);
    fileCount++;
  }

  if (fileCount === 0) {
    return { ok: false, fileCount: 0 };
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { ok: true, fileCount };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function detectRuntimeForFile(relPath: string): 'python' | 'node' | null {
  const lower = String(relPath || '').trim().toLowerCase();
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) return 'node';
  return null;
}

const PREFERRED_ENTRY_NAMES = [
  'main.py',
  'app.py',
  'index.py',
  'run.py',
  'index.js',
  'server.js',
  'app.js',
  'main.js',
  'index.mjs',
  'server.mjs',
];

export function findRunnableFiles(
  files: Array<{ path: string; isDirectory: boolean }>
): Array<{ path: string; runtime: 'python' | 'node' }> {
  const items: Array<{ path: string; runtime: 'python' | 'node' }> = [];
  for (const f of files) {
    if (f.isDirectory) continue;
    const rt = detectRuntimeForFile(f.path);
    if (rt) items.push({ path: f.path, runtime: rt });
  }
  items.sort((a, b) => {
    const aBase = a.path.split('/').pop()?.toLowerCase() || '';
    const bBase = b.path.split('/').pop()?.toLowerCase() || '';
    const aDepth = a.path.split('/').length;
    const bDepth = b.path.split('/').length;
    const aPref = PREFERRED_ENTRY_NAMES.indexOf(aBase);
    const bPref = PREFERRED_ENTRY_NAMES.indexOf(bBase);
    if (aPref !== -1 && bPref === -1) return -1;
    if (aPref === -1 && bPref !== -1) return 1;
    if (aPref !== -1 && bPref !== -1 && aPref !== bPref) return aPref - bPref;
    if (aDepth !== bDepth) return aDepth - bDepth;
    return a.path.localeCompare(b.path);
  });
  return items;
}

const SAFE_PACKAGE_SPEC_RE = /^[a-zA-Z0-9@][a-zA-Z0-9._\-/=~<>^,+!]*$/;

export function parseSafePackageList(raw: string): {
  valid: string[];
  invalid: string[];
} {
  const tokens = String(raw || '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const tok of tokens) {
    if (tok.length > 100 || tok.startsWith('-') || !SAFE_PACKAGE_SPEC_RE.test(tok)) {
      invalid.push(tok);
      continue;
    }
    if (!seen.has(tok)) {
      seen.add(tok);
      valid.push(tok);
    }
  }
  return { valid: valid.slice(0, 20), invalid };
}

/**
 * Removes raw fenced code blocks and <vortex_file> tags from Dev chat messages
 * so only concise prose, questions, plans, and progress show in the chat view.
 */
export function stripCodeBlocksForDevChat(raw: string): string {
  let s = String(raw || '');
  s = s.replace(/<vortex_file\b[^>]*>[\s\S]*?(?:<\/vortex_file>|$)/gi, '');
  s = s.replace(/```[\s\S]*?(?:```|$)/g, '');
  s = s.replace(/<\/vortex_file>/gi, '');
  s = s.replace(/<\|(?:end|eot_id|im_end|start|assistant|begin_of_text)\|>/gi, '');
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.trim();
}

/**
 * Scores model names to pick the strongest coding model available on the user's key,
 * avoiding Flash Lite / Mini / Nano / Haiku models whenever stronger options exist.
 */
export function pickStrongestModelForDev(
  provider: string,
  currentModel: string,
  availableModels: Array<{ id: string; name?: string; hasVision?: boolean }> = []
): { provider: string; model: string; hasVision?: boolean } {
  if (provider === 'free_gemini') {
    return { provider: 'free_gemini', model: 'gemini-helium', hasVision: true };
  }

  const scoreModel = (rawId: string): number => {
    const id = rawId.toLowerCase();
    if (/(whisper|tts|embed|moderation|audio|image|imagen|veo|lyria|rerank|guard)/i.test(id)) {
      return -999;
    }
    let score = 0;
    if (/(opus|o3-pro|gpt-5|gpt-4\.1(?!-mini|-nano)|grok-4|gemini-2\.5-pro|gemini-3.*pro)/i.test(id)) score += 100;
    else if (/(sonnet|gpt-4o(?!-mini)|o3(?!-mini)|o4|grok-3(?!-mini)|deepseek-r1|deepseek-chat|qwen.*coder.*32b|llama-3\.3-70b|llama-4-maverick)/i.test(id)) score += 80;
    else if (/(coder|coding|pro|reasoning|70b|405b|120b|large|max|plus)/i.test(id)) score += 55;
    else if (/(flash(?!-lite)|scout|32b|27b)/i.test(id)) score += 35;
    else score += 20;

    if (/(claude-4|claude-3\.7|claude-3-7|sonnet-4|opus-4)/i.test(id)) score += 20;
    if (/(2\.5|3\.5|3\.7|4\.1|4\.5)/i.test(id)) score += 10;
    if (/(flash-lite|lite\b|mini\b|nano\b|haiku|8b\b|3b\b|1b\b|small\b|tiny\b)/i.test(id)) score -= 50;
    if (/preview|exp/i.test(id)) score -= 5;
    return score;
  };

  const candidates = availableModels
    .filter((m) => m && typeof m.id === 'string' && m.id.trim())
    .map((m) => ({ ...m, score: scoreModel(m.id) }))
    .filter((m) => m.score > -100)
    .sort((a, b) => b.score - a.score);

  if (candidates.length > 0) {
    const best = candidates[0];
    return {
      provider,
      model: best.id,
      ...(typeof best.hasVision === 'boolean' ? { hasVision: best.hasVision } : {}),
    };
  }

  // Known safe non-lite fallback per provider if list isn't populated
  if (/flash-lite|lite/i.test(currentModel) && provider === 'free_gemini') {
    return { provider, model: 'gemini-helium', hasVision: true };
  }
  return { provider, model: currentModel };
}

/**
 * Translates common HTML/JS/CSS/Vite/TypeScript build errors into plain Portuguese.
 */
export function formatCompileErrorPt(rawError: string): string {
  const s = String(rawError || '').trim();
  if (!s) return 'Não foi possível compilar o projeto. Verifique os arquivos.';
  if (/SyntaxError:\s*Unexpected token/i.test(s)) {
    return `Erro de sintaxe no JavaScript: símbolo inesperado. (${s.slice(0, 220)})`;
  }
  if (/SyntaxError:\s*Unexpected end of input/i.test(s)) {
    return `Erro de sintaxe no JavaScript: faltou fechar chaves, parênteses ou aspas. (${s.slice(0, 220)})`;
  }
  if (/Cannot find module|Module not found/i.test(s)) {
    return `Arquivo ou biblioteca não encontrado na compilação. (${s.slice(0, 240)})`;
  }
  if (/ReferenceError/i.test(s)) {
    return `Erro de execução: uma variável ou função foi usada antes de existir. (${s.slice(0, 220)})`;
  }
  if (/TypeError/i.test(s)) {
    return `Erro de execução: tipo de dado inválido ou elemento ausente na página. (${s.slice(0, 220)})`;
  }
  if (/index\.html/i.test(s) && /não encontrado|not found|missing/i.test(s)) {
    return 'Não foi encontrado um arquivo index.html para abrir a visualização do site.';
  }
  return s.slice(0, 360);
}

const PREVIEW_CSP_META =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https: data: blob:; style-src 'unsafe-inline' https: data: blob:; img-src https: data: blob:; font-src https: data: blob:; media-src https: data: blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';">`;

const PREVIEW_ERROR_BRIDGE_SCRIPT = `<script>(function(){try{
var recordedErrors=[];
var send=function(msg){var clean=String(msg||'').slice(0,400);if(clean&&recordedErrors.indexOf(clean)===-1)recordedErrors.push(clean);try{parent.postMessage({type:'vortex-preview-error',message:clean},'*');}catch(_){}};
window.addEventListener('error',function(e){send((e&&e.message)||'Erro de execução na página');});
window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;send((r&&r.message)||String(r||'Erro assíncrono na página'));});
var origConsoleErr=console.error;
console.error=function(){try{var parts=[];for(var i=0;i<arguments.length;i++){parts.push(typeof arguments[i]==='string'?arguments[i]:String(arguments[i]));}var joined=parts.join(' ').trim();if(joined)send(joined);}catch(_){}if(origConsoleErr)return origConsoleErr.apply(console,arguments);};
window.open=function(){return null;};
document.addEventListener('click',function(ev){
  var el=ev.target&&ev.target.closest?ev.target.closest('a[href]'):null;
  if(!el)return;
  var href=(el.getAttribute('href')||'').trim();
  if(!href||href==='#'){ev.preventDefault();return;}
  if(href.charAt(0)==='#'){
    ev.preventDefault();
    try{
      var id=href.slice(1);
      var t=document.getElementById(id)||document.querySelector('[name="'+id.replace(/"/g,'')+'"]');
      if(t&&t.scrollIntoView)t.scrollIntoView({behavior:'smooth'});
    }catch(_){}
    return;
  }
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
          send('Botão lançou erro: '+(err&&err.message||String(err)));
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

/**
 * Bundles a virtual/static project into a self-contained, isolated HTML string
 * ready for `<iframe sandbox="allow-scripts allow-forms allow-modals" srcDoc={...}>`.
 * Also validates missing local references, uncompiled TSX/Vite entries, and incomplete skeleton markers.
 */
export function buildIsolatedPreviewBundle(files: Record<string, string>): {
  ok: boolean;
  html?: string;
  errors: string[];
  warnings: string[];
  errorSummaryPt?: string;
  requiresDesktopBuild?: boolean;
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  const fileMap = new Map<string, string>();
  for (const [rawPath, content] of Object.entries(files)) {
    const safe = normalizeSafeRelativePath(rawPath);
    if (safe) fileMap.set(safe.toLowerCase(), content);
  }
  const origKeys = new Map<string, string>();
  for (const rawPath of Object.keys(files)) {
    const safe = normalizeSafeRelativePath(rawPath);
    if (safe) origKeys.set(safe.toLowerCase(), safe);
  }

  let entryKey = '';
  if (fileMap.has('dist/index.html')) entryKey = 'dist/index.html';
  else if (fileMap.has('index.html')) entryKey = 'index.html';
  else if (fileMap.has('public/index.html')) entryKey = 'public/index.html';
  else {
    for (const k of fileMap.keys()) {
      if (k.endsWith('.html')) {
        entryKey = k;
        break;
      }
    }
  }

  if (!entryKey) {
    const hasReactOrTsx = Array.from(fileMap.keys()).some((k) => /\.(tsx|jsx|ts)$/.test(k));
    const msg = hasReactOrTsx
      ? 'Este projeto usa React + Vite + TypeScript (.tsx) e precisa ser compilado. No aplicativo desktop (.exe), o Vortex roda npm install e vite build automaticamente; no navegador, baixe o ZIP e rode npm install && npm run dev.'
      : 'Não foi encontrado um arquivo index.html para visualizar o site.';
    return {
      ok: false,
      errors: [msg],
      warnings,
      errorSummaryPt: msg,
      requiresDesktopBuild: hasReactOrTsx,
    };
  }

  let html = fileMap.get(entryKey) || '';

  // Detect uncompiled Vite/React entry script before rendering a blank white iframe
  const hasUncompiledTsxScript =
    /<script\b[^>]*src\s*=\s*["'][^"']+\.(?:tsx|jsx|ts)(?:\?[^"']*)?["'][^>]*>/i.test(html);
  const hasUncompiledTailwindImport =
    /@import\s+["']tailwindcss["']/i.test(fileMap.get('src/index.css') || '');
  if (entryKey !== 'dist/index.html' && (hasUncompiledTsxScript || (hasUncompiledTailwindImport && fileMap.has('package.json')))) {
    const msg =
      'Este projeto usa Vite + React + Tailwind + TypeScript e ainda não tem um build compilado (dist/index.html). No aplicativo desktop (.exe), clique em Visualizar para rodar npm install e vite build com capturas de tela e teste de botões. Na versão web, clique em "Baixar código (ZIP)" e execute npm install && npm run dev.';
    return {
      ok: false,
      errors: [msg],
      warnings,
      errorSummaryPt: msg,
      requiresDesktopBuild: true,
    };
  }

  // Warn/flag unfinished skeleton markers
  for (const [k, content] of fileMap.entries()) {
    if (!/\.(html|css|js|mjs|jsx|tsx)$/i.test(k)) continue;
    if (/\badicione aqui\b|\/\/\s*resto igual|\bTODO:\s*implement/i.test(content)) {
      warnings.push(`O arquivo ${origKeys.get(k) || k} parece conter trechos incompletos.`);
    }
  }

  const resolveRelativeKey = (refPath: string): string | null => {
    const clean = refPath.split('?')[0].split('#')[0].trim();
    if (!clean || /^(https?:|data:|blob:|mailto:|tel:|#)/i.test(clean)) return null;
    const baseDir = entryKey.includes('/') ? entryKey.slice(0, entryKey.lastIndexOf('/') + 1) : '';
    const joined = clean.startsWith('/') ? clean.slice(1) : `${baseDir}${clean}`;
    const safe = normalizeSafeRelativePath(joined);
    if (!safe) return null;
    return safe.toLowerCase();
  };

  // Inline local CSS <link rel="stylesheet" href="...">
  html = html.replace(
    /<link\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi,
    (fullTag, href: string) => {
      if (!/stylesheet/i.test(fullTag)) return fullTag;
      const key = resolveRelativeKey(href);
      if (!key) return fullTag;
      if (fileMap.has(key)) {
        return `<style data-vortex-inlined="${key}">\n${fileMap.get(key) || ''}\n</style>`;
      }
      errors.push(`Arquivo CSS não encontrado: ${href}`);
      return fullTag;
    }
  );

  // Inline local JS <script src="..."></script>
  html = html.replace(
    /<script\b([^>]*?)src\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
    (fullTag, attrsBefore: string, src: string, attrsAfter: string) => {
      const key = resolveRelativeKey(src);
      if (!key) return fullTag;
      if (fileMap.has(key)) {
        const js = fileMap.get(key) || '';
        const typeMatch = `${attrsBefore} ${attrsAfter}`.match(/\btype\s*=\s*["']([^"']+)["']/i);
        const typeAttr = typeMatch ? ` type="${typeMatch[1]}"` : '';
        return `<script${typeAttr} data-vortex-inlined="${key}">\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`;
      }
      errors.push(`Arquivo JS não encontrado: ${src}`);
      return fullTag;
    }
  );

  // Inject strict CSP + safe error & audit bridge inside <head> (or wrap fragment)
  if (/<head\b[^>]*>/i.test(html)) {
    html = html.replace(
      /<head\b[^>]*>/i,
      (headTag) => `${headTag}\n${PREVIEW_CSP_META}\n${PREVIEW_ERROR_BRIDGE_SCRIPT}`
    );
  } else if (/<html\b[^>]*>/i.test(html)) {
    html = html.replace(
      /<html\b[^>]*>/i,
      (htmlTag) => `${htmlTag}\n<head>${PREVIEW_CSP_META}${PREVIEW_ERROR_BRIDGE_SCRIPT}</head>`
    );
  } else {
    html = `<!doctype html><html><head><meta charset="utf-8">${PREVIEW_CSP_META}${PREVIEW_ERROR_BRIDGE_SCRIPT}</head><body>${html}</body></html>`;
  }

  return {
    ok: errors.length === 0,
    html,
    errors,
    warnings,
    errorSummaryPt: errors.length > 0 ? formatCompileErrorPt(errors[0]) : undefined,
  };
}



