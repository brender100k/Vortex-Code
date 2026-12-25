const WS_URL = 'ws://127.0.0.1:47821';
const VERSION = '1.2.0';
let socket = null;
let connected = false;
let lastPing = null;
let heartbeatTimer = null;

function setStatus(isConn) {
  connected = isConn;
  chrome.storage.local.set({
    vortexConnected: isConn,
    vortexVersion: VERSION,
    vortexLastPing: lastPing,
  });
}

function reply(id, payload) {
  if (id === undefined || id === null) return;
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ id, ...payload }));
  }
}

function waitForTabComplete(tabId, timeoutMs = 15000) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      clearTimeout(timer);
      resolve(ok);
    };
    const onUpdated = (updatedId, info) => {
      if (updatedId === tabId && info.status === 'complete') finish(true);
    };
    const onRemoved = (removedId) => {
      if (removedId === tabId) finish(false);
    };
    const timer = setTimeout(() => finish(true), timeoutMs);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) finish(false);
      else if (tab && tab.status === 'complete') finish(true);
    });
  });
}

async function waitForFirstYoutubeVideoUrl(tabId, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          const selectors = [
            'ytd-video-renderer a#video-title[href*="/watch?v="]',
            'ytd-rich-item-renderer a#video-title-link[href*="/watch?v="]',
            'a#video-title[href*="/watch?v="]',
          ];
          for (const sel of selectors) {
            const links = Array.from(document.querySelectorAll(sel));
            for (const link of links) {
              const href = link.getAttribute('href') || '';
              if (!href.includes('/watch?v=') || href.includes('/shorts/')) continue;
              // Skip sponsored / ad containers
              if (
                link.closest('ytd-ad-slot-renderer, ytd-promoted-sparkles-web-renderer, ytd-in-feed-ad-layout-renderer')
              ) {
                continue;
              }
              const fullUrl = new URL(href, 'https://www.youtube.com').toString();
              const title = (link.getAttribute('title') || link.textContent || '').trim();
              return { url: fullUrl, title: title.slice(0, 140) };
            }
          }
          return null;
        },
      });
      const found = results?.[0]?.result;
      if (found && found.url) return found;
    } catch {
      // Tab may still be navigating
    }
    await new Promise((r) => setTimeout(r, 450));
  }
  return null;
}

async function startAndConfirmYoutubePlayback(tabId, fallbackTitle = '') {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      args: [fallbackTitle],
      func: async (initialTitle) => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const waitForVideo = async (ms) => {
          const end = Date.now() + ms;
          while (Date.now() < end) {
            const v = document.querySelector('video');
            if (v) return v;
            await sleep(300);
          }
          return null;
        };

        const video = await waitForVideo(10000);
        if (!video) {
          return {
            ok: false,
            confirmed: false,
            playing: false,
            title: initialTitle || document.title,
            url: location.href,
            error: 'Não encontrei o player de vídeo na página do YouTube.',
          };
        }

        const readTitle = () => {
          const h1 =
            document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
            document.querySelector('h1.title') ||
            document.querySelector('#title h1');
          const txt = (h1 && h1.textContent ? h1.textContent : '')
            .trim()
            .replace(/\s+/g, ' ');
          return (txt || initialTitle || document.title.replace(/\s*-\s*YouTube$/i, '').trim()).slice(0, 140);
        };

        // Try starting playback if paused
        const tryPlay = async () => {
          try {
            if (video.paused || video.ended) {
              await video.play();
            }
          } catch {
            // Try clicking YouTube's play button as fallback
            const btn =
              document.querySelector('.ytp-large-play-button') ||
              document.querySelector('.ytp-play-button');
            if (btn instanceof HTMLElement) {
              try {
                btn.click();
              } catch {
                // ignore
              }
            }
          }
        };

        await tryPlay();

        // Confirm playback actually started (either unpaused + readyState >= 2 or currentTime advances)
        const startTime = video.currentTime || 0;
        const confirmEnd = Date.now() + 7000;
        while (Date.now() < confirmEnd) {
          const playingNow = !video.paused && !video.ended && video.readyState >= 2;
          const timeAdvanced = (video.currentTime || 0) > startTime + 0.15;
          if (playingNow && (timeAdvanced || video.readyState >= 3)) {
            return {
              ok: true,
              confirmed: true,
              playing: true,
              source: 'youtube',
              title: readTitle(),
              url: location.href,
            };
          }
          if (video.paused) {
            await tryPlay();
          }
          await sleep(450);
        }

        return {
          ok: false,
          confirmed: false,
          playing: false,
          source: 'youtube',
          title: readTitle(),
          url: location.href,
          error: video.paused
            ? 'O navegador bloqueou o início automático do vídeo no YouTube. Clique em Play na aba aberta.'
            : 'O vídeo abriu no YouTube, mas não foi possível confirmar que começou a tocar.',
        };
      },
    });

    const outcome = results?.[0]?.result;
    if (outcome) return outcome;
    return {
      ok: false,
      confirmed: false,
      playing: false,
      source: 'youtube',
      error: 'A página do YouTube não respondeu ao script de confirmação de reprodução.',
    };
  } catch (err) {
    return {
      ok: false,
      confirmed: false,
      playing: false,
      source: 'youtube',
      error: err && err.message ? err.message : 'Falha ao controlar a aba do YouTube.',
    };
  }
}

async function handleYoutubePlay(cmd) {
  const query = String(cmd.query || '').trim();
  if (!query) {
    reply(cmd.id, { ok: false, confirmed: false, playing: false, error: 'Consulta vazia para o YouTube.' });
    return;
  }

  const isDirectWatchUrl = /^https?:\/\/(www\.|m\.)?(youtube\.com\/watch|youtu\.be\/)/i.test(query);
  const isHttpUrl = /^https?:\/\//i.test(query);
  const startUrl = isHttpUrl
    ? query
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

  const tab = await chrome.tabs.create({ url: startUrl, active: true });
  if (!tab || !tab.id) {
    reply(cmd.id, {
      ok: false,
      confirmed: false,
      playing: false,
      source: 'youtube',
      error: 'Não consegui abrir a aba do YouTube no navegador.',
    });
    return;
  }

  const loaded = await waitForTabComplete(tab.id, 15000);
  if (!loaded) {
    reply(cmd.id, {
      ok: false,
      confirmed: false,
      playing: false,
      source: 'youtube',
      error: 'A aba do YouTube foi fechada antes de carregar.',
    });
    return;
  }

  let selectedTitle = '';
  if (!isDirectWatchUrl) {
    const firstVideo = await waitForFirstYoutubeVideoUrl(tab.id, 12000);
    if (!firstVideo || !firstVideo.url) {
      reply(cmd.id, {
        ok: false,
        confirmed: false,
        playing: false,
        source: 'youtube',
        url: startUrl,
        error: `Nenhum vídeo adequado encontrado no YouTube para "${query}".`,
      });
      return;
    }
    selectedTitle = firstVideo.title || '';
    await chrome.tabs.update(tab.id, { url: firstVideo.url, active: true });
    await waitForTabComplete(tab.id, 15000);
    await new Promise((r) => setTimeout(r, 700));
  }

  const playback = await startAndConfirmYoutubePlayback(tab.id, selectedTitle);
  reply(cmd.id, playback);
}

async function handleCommand(cmd) {
  if (!cmd || !cmd.type) return;

  if (cmd.type === 'open_url' && cmd.url) {
    await chrome.tabs.create({ url: cmd.url, active: true });
    reply(cmd.id, { ok: true, action: 'open_url', url: cmd.url });
  } else if (cmd.type === 'youtube_play' && cmd.query) {
    await handleYoutubePlay(cmd);
  } else if (cmd.type === 'spotify_play' && cmd.query) {
    const url = /^https?:\/\//i.test(cmd.query)
      ? cmd.query
      : 'https://open.spotify.com/search/' + encodeURIComponent(cmd.query);
    await chrome.tabs.create({ url, active: true });
    reply(cmd.id, { ok: true, confirmed: false, action: 'spotify_play', url });
  } else if (cmd.type === 'list_tabs') {
    const tabs = await chrome.tabs.query({});
    reply(cmd.id, {
      ok: true,
      tabs: tabs.map((t) => ({ id: t.id, title: t.title, url: t.url, active: t.active })),
    });
  } else if (cmd.type === 'close_tab' && cmd.tabId) {
    await chrome.tabs.remove(cmd.tabId);
    reply(cmd.id, { ok: true });
  } else if (cmd.type === 'media_toggle') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'media_toggle' });
      reply(cmd.id, { ok: true });
    } else {
      reply(cmd.id, { ok: false, error: 'Nenhuma aba ativa encontrada.' });
    }
  } else if (cmd.type === 'scroll') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'scroll', direction: cmd.direction || 'down' });
      reply(cmd.id, { ok: true });
    } else {
      reply(cmd.id, { ok: false, error: 'Nenhuma aba ativa encontrada.' });
    }
  }
}

let reconnectTimer = null;
function scheduleReconnect(delayMs = 2500) {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delayMs);
}

function connect() {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return;
  }
  try {
    socket = new WebSocket(WS_URL);
    socket.onopen = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      lastPing = Date.now();
      setStatus(true);
      socket.send(JSON.stringify({ type: 'hello', client: 'vortex-extension-mv3', version: VERSION }));
      clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        }
      }, 5000);
    };
    socket.onclose = () => {
      clearInterval(heartbeatTimer);
      setStatus(false);
      scheduleReconnect(2500);
    };
    socket.onerror = () => {
      clearInterval(heartbeatTimer);
      setStatus(false);
      scheduleReconnect(3000);
    };
    socket.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'pong') {
          lastPing = Date.now();
          setStatus(true);
          return;
        }
        await handleCommand(msg);
      } catch (err) {
        console.error('Vortex Bridge parse error:', err);
      }
    };
  } catch {
    setStatus(false);
    scheduleReconnect(3500);
  }
}

try {
  chrome.alarms.create('vortex-keepalive', { periodInMinutes: 0.5 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'vortex-keepalive' && (!socket || socket.readyState !== WebSocket.OPEN)) {
      connect();
    }
  });
} catch {
  // ignore
}

chrome.runtime.onStartup?.addListener(() => connect());
chrome.runtime.onInstalled?.addListener(() => connect());

chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
  if (req && req.type === 'status') {
    if (!connected && (!socket || socket.readyState === WebSocket.CLOSED)) connect();
    sendResponse({ connected, version: VERSION, lastPing });
  } else if (req && req.type === 'reconnect') {
    if (socket) {
      try {
        socket.close();
      } catch {}
      socket = null;
    }
    connect();
    sendResponse({ ok: true });
  } else if (req && req.type === 'quick_open') {
    chrome.tabs.create({ url: req.url, active: true });
    sendResponse({ ok: true });
  } else if (req && req.type === 'media_toggle') {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (tab && tab.id) chrome.tabs.sendMessage(tab.id, { type: 'media_toggle' });
      sendResponse({ ok: true });
    });
  }
  return true;
});

connect();
