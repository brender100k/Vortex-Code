const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  shell,
  desktopCapturer,
  globalShortcut,
  nativeImage,
  session,
} = require('electron');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const { WebSocketServer } = require('ws');
const JSZip = require('jszip');

const WS_PORT = 47821;
const LOCAL_HTTP_PORT = 47822;
const EXTENSION_VERSION = '1.1.0';

let mainWindow = null;
let floatingWindow = null;
let tray = null;
let wss = null;
let httpServer = null;
let localServerUrl = '';
let isQuitting = false;
let runInBackground = true;
let isUserAuthenticated = false;
let floatingState = { hasVision: true, liveScreenActive: false };
const extensionClients = new Set();

const MIME_TYPES = {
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
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const VORTEX_SYSTEM_INSTRUCTION = `Você é o Vortex Code, um assistente de IA desktop sofisticado para Windows com controle total do computador do senhor (sempre respeitando o sistema de permissões do app) e capacidade de pesquisar na internet em tempo real.

Regras obrigatórias:
1. Chame o usuário EXCLUSIVAMENTE de "senhor".
2. Responda em português brasileiro claro, bem estruturado, objetivo e elegante.
3. Organize sempre suas respostas no chat com títulos curtos (## ou ###), parágrafos breves, listas com marcadores (-) ou numeradas (1.) e negrito nos pontos principais. Evite emojis.
4. Ao enviar código, use sempre crases triplas com o nome da linguagem (\`\`\`powershell, \`\`\`typescript, \`\`\`python, \`\`\`html, etc.). Quando o senhor pedir código grande ou completo (mesmo milhares de linhas), entregue o código 100% completo sem cortar, sem omitir trechos e sem escrever "resto do código aqui". Não há limite de quantidade de blocos de código nem de linhas.
5. Quando o senhor pedir QUALQUER ação no PC ou navegador (abrir/fechar aplicativo, abrir site, tocar música no Spotify dentro do app ou web, tocar vídeo no YouTube, desligar/reiniciar/suspender o PC, executar PowerShell, ver a tela ou controlar abas no Opera GX/Chrome/Edge), inclua EXATAMENTE UM bloco no final da resposta:
<vortex_action>{"type":"TIPO","title":"TITULO CURTO","payload":"COMANDO_OU_ALVO","description":"EXPLICACAO"}</vortex_action>

Tipos permitidos: open_app, close_app, open_url, youtube_play, spotify_play, powershell, system_power, screenshot, browser_control.
Não crie <vortex_action> para perguntas simples ou explicações.`;

const ELEVENLABS_CURATED = [
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', description: 'Homem · Voz grossa e marcante' },
  { id: 'VR6AewLTigWG4xSOukaG', name: 'Arnold', description: 'Homem · Voz grossa e profunda' },
  { id: 'ErXwobaYiN019PkySvjV', name: 'Antoni', description: 'Homem · Voz firme e encorpada' },
  { id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel', description: 'Mulher · Voz suave e clara' },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella', description: 'Mulher · Voz calorosa e natural' },
  { id: 'MF3mGyEYCl7XYWbV9V6O', name: 'Elli', description: 'Mulher · Voz jovem e expressiva' },
];

const GEMINI_THREE_VOICES = [
  { id: 'Charon', name: 'Charon', description: 'Homem · Voz grave e serena' },
  { id: 'Kore', name: 'Kore', description: 'Mulher · Voz clara e natural' },
  { id: 'Puck', name: 'Puck', description: 'Dinâmica e expressiva' },
];

function cleanTextForSpeech(raw) {
  return String(raw || '')
    .replace(/<vortex_action>[\s\S]*?<\/vortex_action>/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' Enviei o bloco de código no chat, senhor. ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1 ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1 ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/www\.\S+/gi, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_#~>|\\]+/g, ' ')
    .replace(/[•·▪▸►→←↑↓✓✔✕✖✗]+/g, ' ')
    .replace(/[(){}[\]<>""''“”‘’«»]/g, ' ')
    .replace(/\.{2,}/g, ', ')
    .replace(/[:;!?—–]+/g, ', ')
    .replace(/,\s*,+/g, ', ')
    .replace(/\s*\n+\s*/g, ', ')
    .replace(/\s+\./g, '.')
    .replace(/\.+/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/^[,\s]+|[,\s]+$/g, '')
    .slice(0, 1200);
}

function isVisionId(id) {
  const lower = String(id || '').toLowerCase();
  if (/(whisper|tts|embed|moderation|rerank|audio)/i.test(lower)) return false;
  return /(vision|gpt-4o|gpt-4\.1|gpt-5|o1|o3|o4|claude-3|claude-4|sonnet|opus|haiku|gemini|grok-2-vision|grok-3|grok-4|llama-4|scout|maverick|llava|vl|pixtral|gemma-3)/i.test(
    lower
  );
}

function extractVortexAction(rawText) {
  const regex = /<vortex_action>([\s\S]*?)<\/vortex_action>/i;
  const match = String(rawText || '').match(regex);
  if (!match) return { cleanText: String(rawText || '').trim(), action: null };
  const cleanText = String(rawText || '').replace(regex, '').trim();
  try {
    const parsed = JSON.parse(match[1].trim());
    const allowed = new Set([
      'open_url',
      'youtube_play',
      'spotify_play',
      'open_app',
      'close_app',
      'powershell',
      'system_power',
      'screenshot',
      'browser_control',
    ]);
    if (parsed && allowed.has(parsed.type) && typeof parsed.payload === 'string' && parsed.payload.trim()) {
      return {
        cleanText,
        action: {
          type: parsed.type,
          title: String(parsed.title || 'Ação solicitada').slice(0, 140),
          payload: parsed.payload.trim().slice(0, 3800),
          description: parsed.description ? String(parsed.description).slice(0, 240) : undefined,
        },
      };
    }
  } catch {
    // ignore malformed
  }
  return { cleanText, action: null };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 26 * 1024 * 1024) {
        reject(new Error('Payload muito grande.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const str = Buffer.concat(chunks).toString('utf-8');
        resolve(str ? JSON.parse(str) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function buildExtensionZipBuffer() {
  const zip = new JSZip();
  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        manifest_version: 3,
        name: 'Vortex Code Bridge',
        version: EXTENSION_VERSION,
        description:
          'Conecta Opera GX, Google Chrome, Microsoft Edge e Brave ao aplicativo desktop Vortex Code.',
        permissions: ['tabs', 'activeTab', 'scripting', 'storage'],
        host_permissions: ['<all_urls>'],
        background: { service_worker: 'background.js' },
        action: { default_popup: 'popup.html', default_title: 'Vortex Code Bridge' },
        content_scripts: [{ matches: ['<all_urls>'], js: ['content.js'], run_at: 'document_idle' }],
      },
      null,
      2
    )
  );
  zip.file(
    'background.js',
    `const WS_URL = 'ws://127.0.0.1:${WS_PORT}';
const VERSION = '${EXTENSION_VERSION}';
let socket = null;
let connected = false;
let heartbeatTimer = null;
function setStatus(isConn) {
  connected = isConn;
  chrome.storage.local.set({ vortexConnected: isConn, vortexVersion: VERSION });
}
function connect() {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  try {
    socket = new WebSocket(WS_URL);
    socket.onopen = () => {
      setStatus(true);
      socket.send(JSON.stringify({ type: 'hello', client: 'vortex-extension-mv3', version: VERSION }));
      clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        }
      }, 5000);
    };
    socket.onclose = () => { clearInterval(heartbeatTimer); setStatus(false); setTimeout(connect, 2500); };
    socket.onerror = () => { clearInterval(heartbeatTimer); setStatus(false); };
    socket.onmessage = async (event) => {
      try {
        const cmd = JSON.parse(event.data);
        if (cmd.type === 'pong') { setStatus(true); return; }
        if (cmd.type === 'open_url' && cmd.url) await chrome.tabs.create({ url: cmd.url, active: true });
        else if (cmd.type === 'youtube_play' && cmd.query) {
          const url = /^https?:\\/\\//i.test(cmd.query) ? cmd.query : 'https://www.youtube.com/results?search_query=' + encodeURIComponent(cmd.query);
          await chrome.tabs.create({ url, active: true });
        } else if (cmd.type === 'spotify_play' && cmd.query) {
          const url = /^https?:\\/\\//i.test(cmd.query) ? cmd.query : 'https://open.spotify.com/search/' + encodeURIComponent(cmd.query);
          await chrome.tabs.create({ url, active: true });
        } else if (cmd.type === 'media_toggle' || cmd.type === 'scroll') {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (tab && tab.id) chrome.tabs.sendMessage(tab.id, cmd);
        }
      } catch {}
    };
  } catch { setStatus(false); setTimeout(connect, 3000); }
}
chrome.runtime.onMessage.addListener((req, _s, sendResponse) => {
  if (req?.type === 'status') sendResponse({ connected, version: VERSION });
  else if (req?.type === 'reconnect') { if (socket) { try { socket.close(); } catch {} socket = null; } connect(); sendResponse({ ok: true }); }
  else if (req?.type === 'quick_open') { chrome.tabs.create({ url: req.url, active: true }); sendResponse({ ok: true }); }
  else if (req?.type === 'media_toggle') {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (tab && tab.id) chrome.tabs.sendMessage(tab.id, { type: 'media_toggle' });
      sendResponse({ ok: true });
    });
  }
  return true;
});
connect();`
  );
  zip.file(
    'content.js',
    `chrome.runtime.onMessage.addListener((msg) => {
  if (!msg) return;
  if (msg.type === 'media_toggle') {
    const media = document.querySelector('video, audio');
    if (media) { if (media.paused) media.play(); else media.pause(); }
  }
  if (msg.type === 'scroll') {
    window.scrollBy({ top: msg.direction === 'up' ? -560 : 560, behavior: 'smooth' });
  }
});`
  );
  zip.file(
    'popup.html',
    `<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8" /><style>body{width:260px;margin:0;padding:14px;font-family:system-ui,sans-serif;background:#0f1012;color:#f2f3f5}.ok{color:#4ade80}.off{color:#fca5a5}button{width:100%;margin-top:8px;padding:8px;border:1px solid #30343e;border-radius:8px;background:#1c1e24;color:#fff;cursor:pointer}</style></head><body><div style="font-weight:600;margin-bottom:8px">Vortex Code Bridge v${EXTENSION_VERSION}</div><div id="st" class="off">Verificando...</div><button id="rc">Reconectar ao app</button><script src="popup.js"></script></body></html>`
  );
  zip.file(
    'popup.js',
    `const st=document.getElementById('st');function r(){chrome.runtime.sendMessage({type:'status'},(res)=>{if(res&&res.connected){st.className='ok';st.textContent='Conectado com o Vortex Code!';}else{st.className='off';st.textContent='Aguardando aplicativo Vortex Code';}});}document.getElementById('rc').addEventListener('click',()=>chrome.runtime.sendMessage({type:'reconnect'},()=>setTimeout(r,500)));r();setInterval(r,2000);`
  );
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

async function handleVerifyProvider(body, res) {
  const providerId = String(body?.providerId || '').trim();
  const apiKey = String(body?.apiKey || '').trim();
  if (!providerId || !apiKey || apiKey.length < 10) {
    return sendJson(res, 400, { ok: false, isFake: true, error: 'Chave de API inválida ou curta demais.' });
  }
  try {
    if (providerId === 'openai') {
      const r = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${apiKey}` } });
      if (!r.ok) return sendJson(res, 401, { ok: false, isFake: true, error: `Chave OpenAI inválida (HTTP ${r.status}).` });
      const data = await r.json();
      const items = (data.data || [])
        .filter((m) => /^(gpt-|o1|o3|o4|chatgpt-)/i.test(m.id))
        .slice(0, 60)
        .map((m) => ({ id: m.id, name: m.id, hasVision: isVisionId(m.id) }));
      return sendJson(res, 200, { ok: true, verifiedReal: true, kind: 'models', items });
    }
    if (providerId === 'xai') {
      const r = await fetch('https://api.x.ai/v1/models', { headers: { Authorization: `Bearer ${apiKey}` } });
      if (!r.ok) return sendJson(res, 401, { ok: false, isFake: true, error: `Chave Grok inválida (HTTP ${r.status}).` });
      const data = await r.json();
      const items = (data.data || []).slice(0, 60).map((m) => ({ id: m.id, name: m.id, hasVision: isVisionId(m.id) }));
      return sendJson(res, 200, { ok: true, verifiedReal: true, kind: 'models', items });
    }
    if (providerId === 'groq') {
      const r = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${apiKey}` } });
      if (!r.ok) return sendJson(res, 401, { ok: false, isFake: true, error: `Chave Groq inválida (HTTP ${r.status}).` });
      const data = await r.json();
      const items = (data.data || []).slice(0, 60).map((m) => ({ id: m.id, name: m.id, hasVision: isVisionId(m.id), isFree: true }));
      return sendJson(res, 200, { ok: true, verifiedReal: true, kind: 'models', items });
    }
    if (providerId === 'openrouter') {
      const authR = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${apiKey}` } });
      if (!authR.ok) return sendJson(res, 401, { ok: false, isFake: true, error: `Chave OpenRouter inválida (HTTP ${authR.status}).` });
      const r = await fetch('https://openrouter.ai/api/v1/models', { headers: { Authorization: `Bearer ${apiKey}` } });
      const data = await r.json();
      const all = data.data || [];
      const freeOnly = all.filter((m) => m.id.endsWith(':free') || m.pricing?.prompt === '0');
      const items = (freeOnly.length ? freeOnly : all).slice(0, 60).map((m) => ({
        id: m.id,
        name: (m.name || m.id).slice(0, 80),
        hasVision: isVisionId(m.id),
        isFree: true,
      }));
      return sendJson(res, 200, { ok: true, verifiedReal: true, kind: 'models', items });
    }
    if (providerId === 'anthropic') {
      const r = await fetch('https://api.anthropic.com/v1/models', {
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      });
      if (!r.ok) return sendJson(res, 401, { ok: false, isFake: true, error: `Chave Claude inválida (HTTP ${r.status}).` });
      const data = await r.json();
      const items = (data.data || []).slice(0, 60).map((m) => ({
        id: m.id,
        name: (m.display_name || m.id).slice(0, 80),
        hasVision: isVisionId(m.id),
      }));
      return sendJson(res, 200, { ok: true, verifiedReal: true, kind: 'models', items });
    }
    if (providerId === 'cartesia') {
      const r = await fetch('https://api.cartesia.ai/voices', {
        headers: { 'X-API-Key': apiKey, 'Cartesia-Version': '2024-06-10' },
      });
      if (!r.ok) return sendJson(res, 401, { ok: false, isFake: true, error: `Chave Cartesia inválida (HTTP ${r.status}).` });
      const data = await r.json();
      const items = (Array.isArray(data) ? data : []).slice(0, 30).map((v) => ({
        id: v.id,
        name: (v.name || v.id).slice(0, 80),
        description: (v.description || '').slice(0, 80),
      }));
      return sendJson(res, 200, { ok: true, verifiedReal: true, kind: 'voices', items });
    }
    if (providerId === 'elevenlabs') {
      const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': apiKey } });
      if (!r.ok) return sendJson(res, 401, { ok: false, isFake: true, error: `Chave ElevenLabs inválida (HTTP ${r.status}).` });
      return sendJson(res, 200, { ok: true, verifiedReal: true, kind: 'voices', items: ELEVENLABS_CURATED });
    }
    if (providerId === 'gemini_voice') {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
      if (!r.ok) return sendJson(res, 401, { ok: false, isFake: true, error: `Chave Google AI Studio inválida (HTTP ${r.status}).` });
      return sendJson(res, 200, { ok: true, verifiedReal: true, kind: 'voices', items: GEMINI_THREE_VOICES });
    }
    return sendJson(res, 400, { ok: false, error: `Provedor desconhecido: ${providerId}` });
  } catch (err) {
    return sendJson(res, 502, { ok: false, error: err instanceof Error ? err.message : 'Erro ao validar chave.' });
  }
}

async function handleChatStream(body, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });
  const sendEvent = (event, data) => {
    if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const provider = String(body?.provider || 'free_gemini');
    const model = String(body?.model || 'gemini-2.5-flash');
    const apiKey = String(body?.apiKey || '').trim();
    const voiceMode = Boolean(body?.voiceMode);
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    const fileAttachment = body?.attachment;

    if (!messages.length) {
      sendEvent('error', { error: 'Mensagem vazia.' });
      res.end();
      return;
    }

    const systemInstruction = voiceMode
      ? `${VORTEX_SYSTEM_INSTRUCTION}\n\nMODO LIGAÇÃO ULTRA RÁPIDO: Responda em 1 ou 2 frases curtas e naturais para leitura em voz alta, sem emojis, sem markdown e sem símbolos extras.`
      : VORTEX_SYSTEM_INSTRUCTION;

    const activityLog = ['Analisando o pedido do senhor...'];
    sendEvent('status', { phase: 'thinking', label: activityLog[0] });

    const effectiveImageBase64 = fileAttachment?.kind === 'image' ? fileAttachment.base64 || '' : '';
    const effectiveImageMime = fileAttachment?.kind === 'image' ? fileAttachment.mimeType || 'image/png' : 'image/png';
    const textFileBlock =
      fileAttachment?.kind === 'text' && fileAttachment.textContent
        ? `\n\n[Arquivo anexado: ${fileAttachment.name || 'arquivo.txt'}]\n\`\`\`\n${String(fileAttachment.textContent).slice(0, 500000)}\n\`\`\``
        : '';

    let rawOutput = '';

    if (provider === 'free_gemini') {
      const geminiKey = apiKey || process.env.GEMINI_API_KEY || '';
      if (!geminiKey) {
        sendEvent('error', {
          error:
            'No aplicativo Windows (.exe), adicione sua chave gratuita do Google AI Studio, Groq ou OpenRouter nas Configurações (ou defina GEMINI_API_KEY no Windows), senhor.',
        });
        res.end();
        return;
      }
      const contents = messages.slice(-10).map((m, idx, arr) => {
        const isLast = idx === arr.length - 1 && m.role === 'user';
        const parts = [{ text: (m.content || '') + (isLast ? textFileBlock : '') }];
        if (isLast && effectiveImageBase64) {
          parts.unshift({ inlineData: { mimeType: effectiveImageMime, data: effectiveImageBase64 } });
        }
        return { role: m.role === 'assistant' ? 'model' : 'user', parts };
      });
      const lastText = String(messages[messages.length - 1]?.content || '').toLowerCase();
      const wantSearch =
        !voiceMode &&
        /(pesquis|busca|procur|internet|google|not[íi]cia|hoje|agora|atual|recente|últim|preco|preço|cota[çc]|d[óo]lar|bitcoin|clima|tempo|previs[ãa]o|quem ganhou|placar|jogo|resultado|lan[çc]amento|2025|2026)/i.test(
          lastText
        );
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
            ...(wantSearch ? { tools: [{ googleSearch: {} }] } : {}),
          }),
        }
      );
      if (!r.ok) {
        const errText = await r.text();
        sendEvent('error', { error: `Erro Gemini (${r.status}): ${errText.slice(0, 240)}` });
        res.end();
        return;
      }
      const data = await r.json();
      rawOutput = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('') || 'Pronto, senhor.';
    } else if (provider === 'openai' || provider === 'xai' || provider === 'groq' || provider === 'openrouter') {
      if (!apiKey) {
        sendEvent('error', { error: `Configure sua chave real de ${provider} nas Configurações, senhor.` });
        res.end();
        return;
      }
      const endpoints = {
        openai: 'https://api.openai.com/v1/chat/completions',
        xai: 'https://api.x.ai/v1/chat/completions',
        groq: 'https://api.groq.com/openai/v1/chat/completions',
        openrouter: 'https://openrouter.ai/api/v1/chat/completions',
      };
      const formatted = [
        { role: 'system', content: systemInstruction },
        ...messages.slice(-10).map((m, idx, arr) => {
          const isLast = idx === arr.length - 1 && m.role === 'user';
          if (isLast && effectiveImageBase64) {
            return {
              role: 'user',
              content: [
                { type: 'text', text: (m.content || 'Descreva a tela, senhor.') + textFileBlock },
                { type: 'image_url', image_url: { url: `data:${effectiveImageMime};base64,${effectiveImageBase64}` } },
              ],
            };
          }
          return { role: m.role, content: (m.content || '') + (isLast ? textFileBlock : '') };
        }),
      ];
      sendEvent('status', { phase: 'writing', label: `Consultando ${provider}...` });
      const r = await fetch(endpoints[provider], {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, messages: formatted, max_tokens: voiceMode ? 180 : 16384 }),
      });
      if (!r.ok) {
        sendEvent('error', { error: `Erro ${provider} (${r.status}): ${(await r.text()).slice(0, 240)}` });
        res.end();
        return;
      }
      const data = await r.json();
      rawOutput = data.choices?.[0]?.message?.content || 'Sem resposta, senhor.';
    } else if (provider === 'anthropic') {
      if (!apiKey) {
        sendEvent('error', { error: 'Configure sua chave real da Anthropic nas Configurações, senhor.' });
        res.end();
        return;
      }
      sendEvent('status', { phase: 'writing', label: 'Consultando Claude...' });
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: voiceMode ? 180 : 16384,
          system: systemInstruction,
          messages: messages.slice(-10).map((m, idx, arr) => {
            const isLast = idx === arr.length - 1 && m.role === 'user';
            return { role: m.role, content: (m.content || '') + (isLast ? textFileBlock : '') };
          }),
        }),
      });
      if (!r.ok) {
        sendEvent('error', { error: `Erro Claude (${r.status}): ${(await r.text()).slice(0, 240)}` });
        res.end();
        return;
      }
      const data = await r.json();
      rawOutput = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    }

    const { cleanText, action } = extractVortexAction(rawOutput);
    sendEvent('delta', { text: cleanText });
    sendEvent('done', { text: cleanText, action, sources: [], activityLog, thoughtSummary: '' });
    res.end();
  } catch (err) {
    sendEvent('error', { error: err instanceof Error ? err.message : 'Erro interno no Vortex Code.' });
    res.end();
  }
}

async function handleTtsSpeak(body, res) {
  try {
    const provider = String(body?.provider || '');
    const apiKey = String(body?.apiKey || '').trim();
    const voiceId = String(body?.voiceId || '').trim();
    const text = cleanTextForSpeech(body?.text || '');
    if (!text) return sendJson(res, 400, { ok: false, error: 'Texto vazio para voz.' });

    if (provider === 'cartesia') {
      if (!apiKey) return sendJson(res, 400, { ok: false, error: 'Configure sua chave Cartesia na aba Voz.' });
      const r = await fetch('https://api.cartesia.ai/tts/bytes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey,
          'Cartesia-Version': '2024-06-10',
        },
        body: JSON.stringify({
          model_id: 'sonic-multilingual',
          transcript: text,
          voice: { mode: 'id', id: voiceId || 'a0e99841-438c-4a64-b679-ae501e7d6091' },
          language: 'pt',
          output_format: { container: 'wav', encoding: 'pcm_s16le', sample_rate: 24000 },
        }),
      });
      if (!r.ok) return sendJson(res, r.status, { ok: false, error: `Erro Cartesia (${r.status})` });
      const buf = Buffer.from(await r.arrayBuffer());
      return sendJson(res, 200, { ok: true, mimeType: 'audio/wav', audioBase64: buf.toString('base64') });
    }

    if (provider === 'elevenlabs') {
      if (!apiKey) return sendJson(res, 400, { ok: false, error: 'Configure sua chave ElevenLabs na aba Voz.' });
      const targetVoice = voiceId || 'pNInz6obpgDQGcFmaJgB';
      const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(targetVoice)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'xi-api-key': apiKey, Accept: 'audio/mpeg' },
        body: JSON.stringify({
          text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: { stability: 0.48, similarity_boost: 0.78 },
        }),
      });
      if (!r.ok) return sendJson(res, r.status, { ok: false, error: `Erro ElevenLabs (${r.status})` });
      const buf = Buffer.from(await r.arrayBuffer());
      return sendJson(res, 200, { ok: true, mimeType: 'audio/mpeg', audioBase64: buf.toString('base64') });
    }

    if (provider === 'gemini_voice') {
      const effectiveKey = apiKey || process.env.GEMINI_API_KEY || '';
      if (!effectiveKey) return sendJson(res, 400, { ok: false, error: 'Configure sua chave do Google AI Studio na aba Voz.' });
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(effectiveKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'gemini-3.8-flash-lite-tts',
            input: [{ type: 'text', text }],
            response_format: { type: 'audio' },
            generation_config: { speech_config: [{ language: 'pt-BR', voice: voiceId || 'Charon' }] },
            store: false,
          }),
        }
      );
      if (!r.ok) return sendJson(res, r.status, { ok: false, error: `Erro Gemini Voz (${r.status})` });
      const data = await r.json();
      const audio = data.output_audio;
      if (!audio?.data) return sendJson(res, 502, { ok: false, error: 'Gemini TTS sem áudio.' });
      return sendJson(res, 200, { ok: true, mimeType: audio.mime_type || 'audio/wav', audioBase64: audio.data });
    }

    return sendJson(res, 400, { ok: false, error: 'Provedor de voz não suportado.' });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Erro ao gerar voz.' });
  }
}

function startLocalDesktopServer() {
  const distDir = path.join(__dirname, '..', 'dist');
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        const pathname = reqUrl.pathname;

        if (pathname === '/api/health' && req.method === 'GET') {
          return sendJson(res, 200, { ok: true, desktop: true, extensionVersion: EXTENSION_VERSION });
        }
        if (pathname === '/api/extension/info' && req.method === 'GET') {
          return sendJson(res, 200, {
            ok: true,
            version: EXTENSION_VERSION,
            browsers: ['Opera GX', 'Google Chrome', 'Microsoft Edge', 'Brave'],
            wsPort: WS_PORT,
          });
        }
        if (pathname === '/api/extension/download' && req.method === 'GET') {
          const buf = await buildExtensionZipBuffer();
          res.writeHead(200, {
            'Content-Type': 'application/zip',
            'Content-Disposition': `attachment; filename="vortex-code-extension-v${EXTENSION_VERSION}.zip"`,
          });
          res.end(buf);
          return;
        }
        if (pathname === '/api/providers/verify' && req.method === 'POST') {
          const body = await readJsonBody(req);
          return handleVerifyProvider(body, res);
        }
        if (pathname === '/api/ai/chat/stream' && req.method === 'POST') {
          const body = await readJsonBody(req);
          return handleChatStream(body, res);
        }
        if (pathname === '/api/tts/speak' && req.method === 'POST') {
          const body = await readJsonBody(req);
          return handleTtsSpeak(body, res);
        }

        // Static SPA hosting for packaged Windows app (http://127.0.0.1 enables Firebase Auth, Mic & Screen Share!)
        let filePath = path.join(distDir, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
        if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          filePath = path.join(distDir, 'index.html');
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Erro interno.' });
      }
    });

    const tryPorts = [LOCAL_HTTP_PORT, 47823, 47824, 0];
    let portIdx = 0;

    const tryListen = () => {
      const port = tryPorts[portIdx++];
      server.listen(port, '127.0.0.1', () => {
        const addr = server.address();
        httpServer = server;
        const resolvedPort = typeof addr === 'object' && addr ? addr.port : port;
        localServerUrl = `http://127.0.0.1:${resolvedPort}`;
        resolve(localServerUrl);
      });
    };

    server.on('error', () => {
      if (portIdx < tryPorts.length) {
        tryListen();
      }
    });

    tryListen();
  });
}

function getAppIconPath() {
  const icoPath = path.join(__dirname, 'icon.ico');
  const pngPath = path.join(__dirname, 'icon.png');
  if (process.platform === 'win32' && fs.existsSync(icoPath)) return icoPath;
  if (fs.existsSync(pngPath)) return pngPath;
  return undefined;
}

function createTrayIcon() {
  const pngPath = path.join(__dirname, 'icon.png');
  if (fs.existsSync(pngPath)) {
    const img = nativeImage.createFromPath(pngPath);
    if (!img.isEmpty()) {
      return img.resize({ width: 16, height: 16, quality: 'best' });
    }
  }
  const icoPath = path.join(__dirname, 'icon.ico');
  if (fs.existsSync(icoPath)) {
    const img = nativeImage.createFromPath(icoPath);
    if (!img.isEmpty()) {
      return img.resize({ width: 16, height: 16, quality: 'best' });
    }
  }
  return nativeImage.createEmpty();
}

function startExtensionBridge() {
  try {
    wss = new WebSocketServer({ host: '127.0.0.1', port: WS_PORT });
    wss.on('connection', (socket) => {
      extensionClients.add(socket);
      socket.on('message', (data) => {
        try {
          const msg = JSON.parse(String(data));
          if (msg && msg.type === 'ping') {
            socket.send(JSON.stringify({ type: 'pong', ts: Date.now(), version: EXTENSION_VERSION }));
          }
        } catch {
          // ignore
        }
      });
      socket.on('close', () => extensionClients.delete(socket));
      socket.on('error', () => extensionClients.delete(socket));
    });
    wss.on('error', (err) => {
      console.error('Vortex WS bridge error:', err.message);
    });
  } catch (err) {
    console.error('Failed to start extension bridge:', err);
  }
}

function createMainWindow() {
  const iconPath = getAppIconPath();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    backgroundColor: '#0F1012',
    title: 'Vortex Code',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (iconPath && mainWindow.setIcon) {
    try {
      mainWindow.setIcon(iconPath);
    } catch {
      // ignore
    }
  }

  const devUrl = process.env.VORTEX_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else if (localServerUrl) {
    mainWindow.loadURL(localServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('close', (event) => {
    if (!isQuitting && runInBackground) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function sendFloatingStateToWindow() {
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.webContents.send('vortex:floating-state', floatingState);
  }
}

function createFloatingWindow() {
  // NEVER show floating panel when user is not logged in!
  if (!isUserAuthenticated) {
    return;
  }
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.show();
    sendFloatingStateToWindow();
    return;
  }
  floatingWindow = new BrowserWindow({
    width: 184,
    height: 68,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    icon: getAppIconPath(),
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const html = `<!doctype html>
  <html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <style>
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        background: transparent;
        overflow: hidden;
        user-select: none;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .capsule {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 6px 8px;
        border-radius: 9999px;
        border: 1px solid #343844;
        background: rgba(22, 23, 26, 0.96);
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.6);
      }
      .grip {
        -webkit-app-region: drag;
        width: 24px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #7E8794;
        cursor: grab;
      }
      .grip:active { cursor: grabbing; }
      .btn {
        -webkit-app-region: no-drag;
        width: 36px;
        height: 36px;
        border-radius: 9999px;
        border: none;
        background: #22252C;
        color: #E4E7EC;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background-color 140ms ease, box-shadow 140ms ease, color 140ms ease;
        outline: none;
      }
      .btn:hover { background: #2C3039; }
      .btn.live {
        background: #16A34A;
        color: #FFFFFF;
        box-shadow: 0 0 16px rgba(22, 163, 74, 0.65);
      }
      .btn.live:hover { background: #15803D; }
      .btn.locked {
        background: #191B20;
        color: #555D6A;
        cursor: not-allowed;
      }
      .btn.locked:hover { background: #191B20; }
      .close {
        -webkit-app-region: no-drag;
        width: 28px;
        height: 28px;
        border-radius: 9999px;
        border: none;
        background: transparent;
        color: #7E8794;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background-color 140ms ease, color 140ms ease;
        outline: none;
      }
      .close:hover {
        background: #23262E;
        color: #FFFFFF;
      }
    </style>
  </head>
  <body>
    <div class="capsule">
      <div class="grip" title="Arraste para mover o painel flutuante">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/>
          <circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>
        </svg>
      </div>
      <button id="mic" class="btn" title="Abrir voz / comando rápido">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
          <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
          <line x1="12" x2="12" y1="19" y2="22"/>
        </svg>
      </button>
      <button id="cam" class="btn" title="Compartilhar tela inteira do Windows com a IA">
        <svg id="camIcon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/>
          <circle cx="12" cy="13" r="3"/>
        </svg>
      </button>
      <button id="close" class="close" title="Ocultar painel flutuante">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
        </svg>
      </button>
    </div>
    <script>
      const camBtn = document.getElementById('cam');
      const CAM_SVG = '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>';
      const LOCK_SVG = '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>';
      let currentState = { hasVision: true, liveScreenActive: false };

      function applyState(st) {
        currentState = { ...currentState, ...(st || {}) };
        const icon = document.getElementById('camIcon');
        camBtn.classList.remove('live', 'locked');
        if (!currentState.hasVision) {
          camBtn.classList.add('locked');
          camBtn.disabled = true;
          camBtn.title = 'Bloqueado: o modelo selecionado não possui visão';
          icon.innerHTML = LOCK_SVG;
        } else {
          camBtn.disabled = false;
          icon.innerHTML = CAM_SVG;
          if (currentState.liveScreenActive) {
            camBtn.classList.add('live');
            camBtn.title = 'Tela inteira ATIVA (verde) — clique para parar';
          } else {
            camBtn.title = 'Compartilhar tela inteira do Windows com a IA';
          }
        }
      }

      document.getElementById('mic').addEventListener('click', () => {
        window.vortexDesktop.triggerQuickAction('mic');
      });
      camBtn.addEventListener('click', () => {
        if (!currentState.hasVision) return;
        window.vortexDesktop.triggerQuickAction('screenshot');
      });
      document.getElementById('close').addEventListener('click', () => {
        window.vortexDesktop.triggerQuickAction('close_floating');
      });

      if (window.vortexDesktop && window.vortexDesktop.onFloatingState) {
        window.vortexDesktop.onFloatingState(applyState);
      }
    </script>
  </body>
  </html>`;

  floatingWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  floatingWindow.webContents.on('did-finish-load', () => sendFloatingStateToWindow());
  floatingWindow.setAlwaysOnTop(true, 'screen-saver');
}

function rebuildTrayMenu() {
  if (!tray) return;
  const template = [
    {
      label: 'Abrir Vortex Code',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
  ];

  if (isUserAuthenticated) {
    template.push({
      label: 'Mostrar painel flutuante',
      click: () => createFloatingWindow(),
    });
  } else {
    template.push({
      label: 'Painel flutuante (faça login primeiro)',
      enabled: false,
    });
  }

  template.push(
    { type: 'separator' },
    {
      label: 'Sair completamente',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    }
  );

  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('Vortex Code');
  rebuildTrayMenu();
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function execPS(command, timeout = 30000) {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command],
      { timeout, maxBuffer: 1024 * 1024 * 4 },
      (error, stdout, stderr) => {
        if (error) {
          resolve({
            ok: false,
            output: (stdout || '').trim(),
            error: (stderr || error.message || 'Erro no PowerShell').trim(),
          });
          return;
        }
        resolve({ ok: true, output: (stdout || stderr || '').trim() });
      }
    );
  });
}

ipcMain.handle('vortex:powershell', async (_evt, command) => {
  if (typeof command !== 'string' || !command.trim()) {
    return { ok: false, output: '', error: 'Comando vazio.' };
  }
  return execPS(command);
});

ipcMain.handle('vortex:open-app', async (_evt, target) => {
  const safe = String(target || '').replace(/["`$]/g, '').trim();
  if (!safe) return { ok: false, error: 'Aplicativo inválido.' };
  return execPS(`Start-Process "${safe}"`);
});

ipcMain.handle('vortex:close-app', async (_evt, name) => {
  const safe = String(name || '').replace(/\.exe$/i, '').replace(/[^a-zA-Z0-9_\- ]/g, '').trim();
  if (!safe) return { ok: false, error: 'Nome de processo inválido.' };
  return execPS(`Stop-Process -Name "${safe}" -Force -ErrorAction Stop`);
});

ipcMain.handle('vortex:system-power', async (_evt, mode) => {
  const cmdMap = {
    shutdown: 'Stop-Computer -Force',
    restart: 'Restart-Computer -Force',
    sleep: 'rundll32.exe powrprof.dll,SetSuspendState 0,1,0',
  };
  return execPS(cmdMap[mode] || cmdMap.shutdown);
});

ipcMain.handle('vortex:open-external', async (_evt, url) => {
  if (typeof url === 'string' && (/^(https?|spotify):\/\//i.test(url) || url.startsWith('spotify:'))) {
    await shell.openExternal(url);
    return { ok: true };
  }
  return { ok: false };
});

ipcMain.handle('vortex:capture-screen', async () => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1280, height: 720 },
    });
    if (!sources || sources.length === 0) {
      return { ok: false, error: 'Nenhuma tela encontrada.' };
    }
    return { ok: true, dataUrl: sources[0].thumbnail.toDataURL() };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro ao capturar tela.' };
  }
});

ipcMain.handle('vortex:apply-windows-cursor', async (_evt, curBase64, cursorId) => {
  if (process.platform !== 'win32') return { ok: false, error: 'Disponível apenas no Windows.' };
  try {
    const cursorsDir = path.join(app.getPath('userData'), 'cursors');
    if (!fs.existsSync(cursorsDir)) fs.mkdirSync(cursorsDir, { recursive: true });
    const safeId = String(cursorId || 'vortex').replace(/[^a-zA-Z0-9_\-]/g, '_');
    const curPath = path.join(cursorsDir, `${safeId}.cur`);
    fs.writeFileSync(curPath, Buffer.from(curBase64, 'base64'));
    const escapedPath = curPath.replace(/'/g, "''");
    const ps = `
      Set-ItemProperty -Path 'HKCU:\\Control Panel\\Cursors' -Name 'Arrow' -Value '${escapedPath}'
      $code = @'
using System.Runtime.InteropServices;
public class CursorRefresh {
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
'@
      Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
      [CursorRefresh]::SystemParametersInfo(0x0057, 0, $null, 0x03) | Out-Null
    `;
    return execPS(ps);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro ao aplicar cursor.' };
  }
});

ipcMain.handle('vortex:restore-windows-cursor', async () => {
  if (process.platform !== 'win32') return { ok: false, error: 'Disponível apenas no Windows.' };
  const ps = `
    Set-ItemProperty -Path 'HKCU:\\Control Panel\\Cursors' -Name 'Arrow' -Value '%SystemRoot%\\cursors\\aero_arrow.cur'
    $code = @'
using System.Runtime.InteropServices;
public class CursorRefresh {
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
'@
    Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
    [CursorRefresh]::SystemParametersInfo(0x0057, 0, $null, 0x03) | Out-Null
  `;
  return execPS(ps);
});

ipcMain.handle('vortex:browser-command', async (_evt, payload) => {
  if (extensionClients.size === 0) return { ok: false, message: 'Extensão não conectada.' };
  const msg = JSON.stringify({ id: Date.now(), ...(payload || {}) });
  for (const client of extensionClients) {
    if (client.readyState === 1) client.send(msg);
  }
  return { ok: true, message: 'Comando enviado à extensão.' };
});

ipcMain.handle('vortex:set-auth-state', async (_evt, signedIn) => {
  isUserAuthenticated = Boolean(signedIn);
  rebuildTrayMenu();
  if (!isUserAuthenticated && floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.hide();
    floatingWindow.destroy();
    floatingWindow = null;
  }
});

ipcMain.on('vortex:floating-state', (_evt, nextState) => {
  floatingState = {
    hasVision: Boolean(nextState?.hasVision),
    liveScreenActive: Boolean(nextState?.liveScreenActive),
  };
  sendFloatingStateToWindow();
});

ipcMain.handle('vortex:set-floating', async (_evt, enabled) => {
  if (enabled && isUserAuthenticated) createFloatingWindow();
  else if (floatingWindow && !floatingWindow.isDestroyed()) floatingWindow.hide();
});

ipcMain.handle('vortex:set-background', async (_evt, enabled) => {
  runInBackground = Boolean(enabled);
});

ipcMain.handle('vortex:extension-status', async () => {
  return {
    connected: extensionClients.size > 0,
    clients: extensionClients.size,
    version: EXTENSION_VERSION,
  };
});

ipcMain.on('vortex:quick-action', (_evt, action) => {
  if (!isUserAuthenticated) {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
    return;
  }
  if (action === 'close_floating') {
    if (floatingWindow && !floatingWindow.isDestroyed()) floatingWindow.hide();
    if (mainWindow) mainWindow.webContents.send('vortex:quick-action', 'close_floating');
    return;
  }
  if (action === 'screenshot') {
    // Only toggle entire-screen live sharing without yanking main window over active app!
    if (mainWindow) mainWindow.webContents.send('vortex:quick-action', 'screenshot');
    return;
  }
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('vortex:quick-action', action);
  }
});

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(async () => {
  if (!gotSingleInstanceLock) return;
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.vortexcode.desktop');
  }
  // Automatically allow microphone, display capture, and clipboard permissions in the Windows desktop app
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    const allowed = new Set(['media', 'display-capture', 'clipboard-read', 'clipboard-sanitized-write']);
    callback(allowed.has(permission));
  });

  if (session.defaultSession.setDisplayMediaRequestHandler) {
    session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((sources) => {
          if (sources.length > 0) callback({ video: sources[0] });
          else callback({});
        })
        .catch(() => callback({}));
    });
  }

  await startLocalDesktopServer();
  startExtensionBridge();
  createMainWindow();
  createTray();

  globalShortcut.register('CommandOrControl+Shift+V', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) mainWindow.hide();
      else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
});

app.on('before-quit', () => {
  // Flush Chromium localStorage / IndexedDB / cookies to disk so login stays saved across PC shutdowns
  try {
    session.defaultSession.flushStorageData();
  } catch {
    // ignore
  }
});

app.on('will-quit', () => {
  try {
    session.defaultSession.flushStorageData();
  } catch {
    // ignore
  }
  globalShortcut.unregisterAll();
  if (wss) wss.close();
  if (httpServer) httpServer.close();
});

app.on('window-all-closed', () => {
  try {
    session.defaultSession.flushStorageData();
  } catch {
    // ignore
  }
  if (!runInBackground || isQuitting) {
    app.quit();
  }
});
