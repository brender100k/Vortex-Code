const WS_URL = 'ws://127.0.0.1:47821';
const VERSION = '1.3.0';
const STEP_TIMEOUT_MS = 10000;
const STORAGE_KEYS = {
  musicTabId: 'vortexMusicTabId',
  lastTrack: 'vortexLastTrack',
  connected: 'vortexConnected',
  version: 'vortexVersion',
  lastPing: 'vortexLastPing',
};

let socket = null;
let connected = false;
let lastPing = null;
let heartbeatTimer = null;
let reconnectAttempts = 0;
let reconnectTimer = null;
let musicTabId = null;
let lastTrack = null;

function createTimer() {
  const timings = [];
  const startStep = (step) => {
    const t0 = Date.now();
    return () => {
      timings.push({ step, ms: Date.now() - t0 });
    };
  };
  return { timings, startStep };
}

function setStatus(isConn) {
  connected = isConn;
  chrome.storage.local.set({
    [STORAGE_KEYS.connected]: isConn,
    [STORAGE_KEYS.version]: VERSION,
    [STORAGE_KEYS.lastPing]: lastPing,
  });
}

function saveMusicTabId(id) {
  musicTabId = typeof id === 'number' ? id : null;
  chrome.storage.local.set({ [STORAGE_KEYS.musicTabId]: musicTabId });
}

function saveLastTrack(track) {
  lastTrack = track || null;
  chrome.storage.local.set({ [STORAGE_KEYS.lastTrack]: lastTrack });
}

function hydrateState() {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEYS.musicTabId, STORAGE_KEYS.lastTrack], (data) => {
      if (typeof data?.[STORAGE_KEYS.musicTabId] === 'number') {
        musicTabId = data[STORAGE_KEYS.musicTabId];
      }
      if (data?.[STORAGE_KEYS.lastTrack]) {
        lastTrack = data[STORAGE_KEYS.lastTrack];
      }
      resolve();
    });
  });
}

chrome.tabs.onRemoved.addListener((removedId) => {
  if (removedId === musicTabId) {
    saveMusicTabId(null);
    if (lastTrack) {
      saveLastTrack({ ...lastTrack, playing: false });
    }
  }
});

function reply(id, payload) {
  if (id === undefined || id === null) return;
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ id, version: VERSION, ...payload }));
  }
}

function getTabSafe(tabId) {
  return new Promise((resolve) => {
    if (typeof tabId !== 'number') {
      resolve(null);
      return;
    }
    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError || !tab) resolve(null);
      else resolve(tab);
    });
  });
}

async function pauseTabMedia(tabId) {
  const tab = await getTabSafe(tabId);
  if (!tab || !tab.id) return false;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const spBtn = document.querySelector('[data-testid="control-button-playpause"]');
        if (spBtn instanceof HTMLElement) {
          const label = (spBtn.getAttribute('aria-label') || '').toLowerCase();
          if (label.includes('pause') || label.includes('pausar')) {
            spBtn.click();
          }
        }
        document.querySelectorAll('video, audio').forEach((el) => {
          try {
            if (!el.paused) el.pause();
          } catch {}
        });
      },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Reuses the single dedicated music tab without bringing the browser forward.
 * Only opens a new tab if the saved one was closed or newTab=true was explicitly requested.
 * Never touches personal tabs.
 */
async function ensureMusicTab(url, options = {}) {
  const newTab = Boolean(options.newTab);
  const focus = Boolean(options.focus);
  await hydrateState();

  const existing = await getTabSafe(musicTabId);
  if (existing && !newTab) {
    await chrome.tabs.update(existing.id, { url, active: focus });
    return { tabId: existing.id, reused: true };
  }

  // If user asked for a new tab, pause previous Vortex music tab so two audios don't overlap
  if (existing && newTab) {
    await pauseTabMedia(existing.id);
  }

  const created = await chrome.tabs.create({ url, active: focus });
  if (!created || !created.id) {
    return { tabId: null, reused: false };
  }
  saveMusicTabId(created.id);
  return { tabId: created.id, reused: false };
}

function waitForTabComplete(tabId, timeoutMs = STEP_TIMEOUT_MS) {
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

async function execInTab(tabId, func, args = []) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func,
      args,
    });
    return results?.[0]?.result ?? null;
  } catch {
    return null;
  }
}

async function waitForFirstYoutubeVideoUrl(tabId, timeoutMs = STEP_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = await execInTab(tabId, () => {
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
          if (
            link.closest(
              'ytd-ad-slot-renderer, ytd-promoted-sparkles-web-renderer, ytd-in-feed-ad-layout-renderer'
            )
          ) {
            continue;
          }
          const fullUrl = new URL(href, 'https://www.youtube.com').toString();
          const title = (link.getAttribute('title') || link.textContent || '').trim();
          return { url: fullUrl, title: title.slice(0, 140) };
        }
      }
      return null;
    });
    if (found && found.url) return found;
    await new Promise((r) => setTimeout(r, 180));
  }
  return null;
}

async function startAndConfirmYoutubePlayback(tabId, fallbackTitle = '') {
  const outcome = await execInTab(
    tabId,
    async (initialTitle) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const waitForVideo = (ms) =>
        new Promise((resolve) => {
          const existing = document.querySelector('video');
          if (existing) {
            resolve(existing);
            return;
          }
          let done = false;
          const finish = (v) => {
            if (done) return;
            done = true;
            obs.disconnect();
            clearTimeout(timer);
            resolve(v);
          };
          const obs = new MutationObserver(() => {
            const v = document.querySelector('video');
            if (v) finish(v);
          });
          obs.observe(document.documentElement || document.body, {
            childList: true,
            subtree: true,
          });
          const timer = setTimeout(() => finish(document.querySelector('video')), ms);
        });

      const video = await waitForVideo(8000);
      if (!video) {
        return {
          ok: false,
          confirmed: false,
          playing: false,
          source: 'youtube',
          title: initialTitle || document.title,
          url: location.href,
          error: 'Não encontrei o player de vídeo no YouTube.',
        };
      }

      const readInfo = () => {
        const h1 =
          document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
          document.querySelector('h1.title') ||
          document.querySelector('#title h1');
        const txt = (h1 && h1.textContent ? h1.textContent : '').trim().replace(/\s+/g, ' ');
        const channelEl =
          document.querySelector('ytd-channel-name #text a') ||
          document.querySelector('#owner #channel-name a');
        const artist = (channelEl?.textContent || '').trim().slice(0, 80);
        return {
          title: (txt || initialTitle || document.title.replace(/\s*-\s*YouTube$/i, '').trim()).slice(0, 140),
          artist,
        };
      };

      const tryPlay = async () => {
        try {
          if (video.paused || video.ended) {
            await video.play();
          }
        } catch {
          const btn =
            document.querySelector('.ytp-large-play-button') ||
            document.querySelector('.ytp-play-button');
          if (btn instanceof HTMLElement) {
            try {
              btn.click();
            } catch {}
          }
        }
      };

      await tryPlay();

      const startTime = video.currentTime || 0;
      const confirmEnd = Date.now() + 7000;
      while (Date.now() < confirmEnd) {
        const playingNow = !video.paused && !video.ended && video.readyState >= 2;
        const timeAdvanced = (video.currentTime || 0) > startTime + 0.12;
        if (playingNow && (timeAdvanced || video.readyState >= 3)) {
          const info = readInfo();
          return {
            ok: true,
            confirmed: true,
            playing: true,
            source: 'youtube',
            title: info.title,
            artist: info.artist,
            volume: Math.round((video.volume ?? 1) * 100),
            muted: Boolean(video.muted),
            repeat: Boolean(video.loop),
            url: location.href,
          };
        }
        if (video.paused) {
          await tryPlay();
        }
        await sleep(220);
      }

      const info = readInfo();
      return {
        ok: false,
        confirmed: false,
        playing: false,
        source: 'youtube',
        title: info.title,
        artist: info.artist,
        url: location.href,
        error: video.paused
          ? 'O navegador pausou o início automático. Clique em Play na aba de música.'
          : 'O vídeo abriu no YouTube, mas não consegui confirmar que está tocando.',
      };
    },
    [fallbackTitle]
  );

  if (outcome) return outcome;
  return {
    ok: false,
    confirmed: false,
    playing: false,
    source: 'youtube',
    error: 'A aba do YouTube não respondeu a tempo.',
  };
}

async function runYoutubePlayOnce(query, options = {}) {
  const { timings, startStep } = createTimer();
  const isDirectWatchUrl = /^https?:\/\/(www\.|m\.)?(youtube\.com\/watch|youtu\.be\/)/i.test(query);
  const isHttpUrl = /^https?:\/\//i.test(query);
  const startUrl = isHttpUrl
    ? query
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

  const endTab = startStep('youtube_aba');
  const { tabId, reused } = await ensureMusicTab(startUrl, {
    newTab: options.newTab,
    focus: options.focus,
  });
  endTab();

  if (!tabId) {
    return {
      ok: false,
      confirmed: false,
      playing: false,
      source: 'youtube',
      timings,
      error: 'Não consegui abrir a aba do YouTube.',
    };
  }

  const endLoad = startStep('youtube_carregar');
  const loaded = await waitForTabComplete(tabId, STEP_TIMEOUT_MS);
  endLoad();
  if (!loaded) {
    return {
      ok: false,
      confirmed: false,
      playing: false,
      source: 'youtube',
      tabId,
      timings,
      error: 'A aba de música foi fechada antes de carregar.',
    };
  }

  let selectedTitle = '';
  if (!isDirectWatchUrl) {
    const endSearch = startStep('youtube_buscar');
    const firstVideo = await waitForFirstYoutubeVideoUrl(tabId, STEP_TIMEOUT_MS);
    endSearch();
    if (!firstVideo || !firstVideo.url) {
      return {
        ok: false,
        confirmed: false,
        playing: false,
        source: 'youtube',
        tabId,
        reusedTab: reused,
        timings,
        error: `Não encontrei "${query}" no YouTube.`,
      };
    }
    selectedTitle = firstVideo.title || '';
    const endNav = startStep('youtube_abrir_video');
    await chrome.tabs.update(tabId, { url: firstVideo.url, active: Boolean(options.focus) });
    await waitForTabComplete(tabId, STEP_TIMEOUT_MS);
    endNav();
  }

  const endPlay = startStep('youtube_confirmar_play');
  const playback = await startAndConfirmYoutubePlayback(tabId, selectedTitle);
  endPlay();

  if (playback.ok && playback.confirmed) {
    saveLastTrack({
      title: playback.title || query,
      artist: playback.artist || '',
      source: 'youtube',
      playing: true,
      url: playback.url || '',
      volume: playback.volume,
      muted: playback.muted,
      repeat: playback.repeat,
      updatedAt: Date.now(),
    });
  }

  return { ...playback, tabId, reusedTab: reused, timings };
}

async function handleYoutubePlay(cmd) {
  const query = String(cmd.query || '').trim();
  if (!query) {
    reply(cmd.id, { ok: false, confirmed: false, playing: false, error: 'Diga o nome da música ou artista.' });
    return;
  }
  const options = { newTab: Boolean(cmd.newTab), focus: Boolean(cmd.focus) };
  let res = await runYoutubePlayOnce(query, options);
  if (!res.ok && !res.error?.includes('pausou o início automático')) {
    // At most 1 retry
    const retryRes = await runYoutubePlayOnce(query, { newTab: false, focus: options.focus });
    retryRes.timings = [...(res.timings || []), { step: 'youtube_tentativa_2', ms: 0 }, ...(retryRes.timings || [])];
    res = retryRes;
  }
  reply(cmd.id, res);
}

async function runSpotifyPlayOnce(query, options = {}) {
  const { timings, startStep } = createTimer();
  const isDirectSpotifyUrl = /^https?:\/\/open\.spotify\.com\/(track|album|playlist)\//i.test(query);
  const searchUrl = isDirectSpotifyUrl
    ? query
    : `https://open.spotify.com/search/${encodeURIComponent(query)}`;

  const endTab = startStep('spotify_aba');
  const { tabId, reused } = await ensureMusicTab(searchUrl, {
    newTab: options.newTab,
    focus: options.focus,
  });
  endTab();

  if (!tabId) {
    return {
      ok: false,
      confirmed: false,
      playing: false,
      source: 'spotify',
      timings,
      error: 'Não consegui abrir a aba do Spotify Web.',
    };
  }

  const endLoad = startStep('spotify_carregar');
  const loaded = await waitForTabComplete(tabId, STEP_TIMEOUT_MS);
  endLoad();
  if (!loaded) {
    return {
      ok: false,
      confirmed: false,
      playing: false,
      source: 'spotify',
      tabId,
      timings,
      error: 'A aba do Spotify Web foi fechada antes de carregar.',
    };
  }

  const endDetect = startStep('spotify_buscar_e_tocar');
  const result = await execInTab(
    tabId,
    async (rawQuery, directMode) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const norm = (s) =>
        String(s || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const queryTokens = norm(rawQuery)
        .split(' ')
        .filter((t) => t.length >= 2);

      const isLoggedOut = () => {
        const loginBtn = document.querySelector('[data-testid="login-button"], a[href*="/login"]');
        const hasPlayer = Boolean(
          document.querySelector('[data-testid="now-playing-widget"], [data-testid="control-button-playpause"]')
        );
        if (loginBtn && !hasPlayer) return true;
        return false;
      };

      const isPlayButtonActive = () => {
        const btn = document.querySelector('[data-testid="control-button-playpause"]');
        if (!(btn instanceof HTMLElement)) return false;
        const label = (btn.getAttribute('aria-label') || '').toLowerCase();
        return label.includes('pause') || label.includes('pausar');
      };

      const readNowPlaying = () => {
        const titleEl = document.querySelector(
          '[data-testid="context-item-info-title"] a, [data-testid="context-item-info-title"]'
        );
        const artistEl = document.querySelector(
          '[data-testid="context-item-info-subtitles"], [data-testid="context-item-info-artist"]'
        );
        const posEl = document.querySelector('[data-testid="playback-position"]');
        return {
          title: (titleEl?.textContent || '').trim().slice(0, 140),
          artist: (artistEl?.textContent || '').trim().slice(0, 100),
          position: (posEl?.textContent || '').trim(),
        };
      };

      const parsePosSeconds = (posStr) => {
        const parts = String(posStr || '')
          .split(':')
          .map((n) => Number(n));
        if (parts.some((n) => Number.isNaN(n))) return 0;
        if (parts.length === 2) return parts[0] * 60 + parts[1];
        if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
        return 0;
      };

      // Wait up to 8s for either login prompt or playable search results
      const waitEnd = Date.now() + 8500;
      let readyKind = '';
      while (Date.now() < waitEnd) {
        if (isLoggedOut()) {
          readyKind = 'logged_out';
          break;
        }
        const hasTracks = Boolean(
          document.querySelector(
            '[data-testid="tracklist-row"], [data-testid="top-result-card"], [data-testid="action-bar-row"] [data-testid="play-button"]'
          )
        );
        if (hasTracks) {
          readyKind = 'ready';
          break;
        }
        await sleep(180);
      }

      if (readyKind === 'logged_out') {
        return {
          ok: false,
          confirmed: false,
          playing: false,
          notLoggedIn: true,
          source: 'spotify',
          url: location.href,
          error: 'Você não está logado no Spotify Web. Faça login em open.spotify.com.',
        };
      }

      if (readyKind !== 'ready') {
        return {
          ok: false,
          confirmed: false,
          playing: false,
          source: 'spotify',
          url: location.href,
          error: 'O Spotify Web demorou demais para carregar os resultados.',
        };
      }

      const beforeNow = readNowPlaying();
      const beforeTitle = beforeNow.title;
      const beforeSec = parsePosSeconds(beforeNow.position);

      let clickedPlay = false;

      if (directMode) {
        const bigPlay = document.querySelector(
          '[data-testid="action-bar-row"] [data-testid="play-button"], main button[data-testid="play-button"]'
        );
        if (bigPlay instanceof HTMLElement) {
          bigPlay.click();
          clickedPlay = true;
        }
      } else {
        // Score tracklist rows to pick the exact matching song
        const rows = Array.from(document.querySelectorAll('[data-testid="tracklist-row"]'));
        let bestRow = null;
        let bestScore = -1;

        for (let i = 0; i < Math.min(rows.length, 8); i++) {
          const row = rows[i];
          const text = norm(row.textContent || '');
          let score = 0;
          for (const tk of queryTokens) {
            if (text.includes(tk)) score += 3;
          }
          // Slight preference for earlier results when tied
          score += Math.max(0, 4 - i) * 0.2;
          if (score > bestScore) {
            bestScore = score;
            bestRow = row;
          }
        }

        if (bestRow) {
          bestRow.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
          bestRow.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
          await sleep(100);
          const rowPlayBtn = bestRow.querySelector(
            'button[aria-label*="Tocar" i], button[aria-label*="Play" i], button[data-testid="play-button"]'
          );
          if (rowPlayBtn instanceof HTMLElement) {
            rowPlayBtn.click();
            clickedPlay = true;
          } else {
            bestRow.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
            clickedPlay = true;
          }
        }

        // Fallback to Top Result play button
        if (!clickedPlay) {
          const topPlay = document.querySelector(
            '[data-testid="top-result-card"] button[data-testid="play-button"], [data-testid="top-result-card"] button[aria-label*="Play" i], [data-testid="top-result-card"] button[aria-label*="Tocar" i]'
          );
          if (topPlay instanceof HTMLElement) {
            topPlay.click();
            clickedPlay = true;
          }
        }
      }

      if (!clickedPlay) {
        return {
          ok: false,
          confirmed: false,
          playing: false,
          source: 'spotify',
          url: location.href,
          error: `Não encontrei o botão de play para "${rawQuery}" no Spotify Web.`,
        };
      }

      // Confirm playback actually started (max 6.5s)
      const confirmEnd = Date.now() + 6500;
      while (Date.now() < confirmEnd) {
        if (isLoggedOut()) {
          return {
            ok: false,
            confirmed: false,
            playing: false,
            notLoggedIn: true,
            source: 'spotify',
            url: location.href,
            error: 'Você não está logado no Spotify Web. Faça login em open.spotify.com.',
          };
        }
        const now = readNowPlaying();
        const playingBtn = isPlayButtonActive();
        const sec = parsePosSeconds(now.position);
        const titleChanged = Boolean(now.title && now.title !== beforeTitle);
        const progressed = sec > beforeSec || (playingBtn && sec >= 1);

        if (playingBtn && (titleChanged || progressed || (now.title && directMode))) {
          return {
            ok: true,
            confirmed: true,
            playing: true,
            source: 'spotify',
            title: now.title || rawQuery,
            artist: now.artist,
            url: location.href,
          };
        }
        await sleep(220);
      }

      const finalNow = readNowPlaying();
      if (isPlayButtonActive() && finalNow.title) {
        return {
          ok: true,
          confirmed: true,
          playing: true,
          source: 'spotify',
          title: finalNow.title,
          artist: finalNow.artist,
          url: location.href,
        };
      }

      return {
        ok: false,
        confirmed: false,
        playing: false,
        source: 'spotify',
        url: location.href,
        error: 'O Spotify Web abriu a faixa, mas não confirmou que começou a tocar.',
      };
    },
    [query, isDirectSpotifyUrl]
  );
  endDetect();

  if (!result) {
    return {
      ok: false,
      confirmed: false,
      playing: false,
      source: 'spotify',
      tabId,
      reusedTab: reused,
      timings,
      error: 'O Spotify Web não respondeu a tempo.',
    };
  }

  if (result.ok && result.confirmed) {
    saveLastTrack({
      title: result.title || query,
      artist: result.artist || '',
      source: 'spotify',
      playing: true,
      url: result.url || searchUrl,
      updatedAt: Date.now(),
    });
  }

  return { ...result, tabId, reusedTab: reused, timings };
}

async function handleSpotifyPlay(cmd) {
  const query = String(cmd.query || '').trim();
  if (!query) {
    reply(cmd.id, { ok: false, confirmed: false, playing: false, error: 'Diga o nome da música ou artista.' });
    return;
  }
  const options = { newTab: Boolean(cmd.newTab), focus: Boolean(cmd.focus) };
  let res = await runSpotifyPlayOnce(query, options);
  // Only retry once if it wasn't a login issue
  if (!res.ok && !res.notLoggedIn) {
    const retryRes = await runSpotifyPlayOnce(query, { newTab: false, focus: options.focus });
    retryRes.timings = [...(res.timings || []), { step: 'spotify_tentativa_2', ms: 0 }, ...(retryRes.timings || [])];
    res = retryRes;
  }
  reply(cmd.id, res);
}

async function handleMusicControl(cmd) {
  const { timings, startStep } = createTimer();
  const action = String(cmd.action || 'toggle');
  await hydrateState();

  const tab = await getTabSafe(musicTabId);
  if (!tab || !tab.id) {
    const payload = {
      ok: false,
      action,
      error: 'Nenhuma aba de música aberta ainda. Peça uma música primeiro.',
      timings,
    };
    if (cmd.id) reply(cmd.id, payload);
    return payload;
  }

  const endExec = startStep(`controle_${action}`);
  const outcome = await execInTab(
    tab.id,
    async (act) => {
      const host = location.hostname.toLowerCase();
      const isSpotify = host.includes('spotify.com');
      const isYoutube = host.includes('youtube.com');

      const clickSel = (sels) => {
        for (const s of sels) {
          const el = document.querySelector(s);
          if (el instanceof HTMLElement) {
            el.click();
            return true;
          }
        }
        return false;
      };

      const readSpotifyInfo = () => {
        const titleEl = document.querySelector(
          '[data-testid="context-item-info-title"] a, [data-testid="context-item-info-title"]'
        );
        const artistEl = document.querySelector(
          '[data-testid="context-item-info-subtitles"], [data-testid="context-item-info-artist"]'
        );
        const playBtn = document.querySelector('[data-testid="control-button-playpause"]');
        const label = (playBtn?.getAttribute('aria-label') || '').toLowerCase();
        const playing = label.includes('pause') || label.includes('pausar');
        const muteBtn = document.querySelector('[data-testid="volume-bar-toggle-mute-button"]');
        const muteLabel = (muteBtn?.getAttribute('aria-label') || '').toLowerCase();
        const muted = muteLabel.includes('unmute') || muteLabel.includes('ativar som') || muteLabel.includes('reativar');
        const repBtn = document.querySelector('[data-testid="control-button-repeat"]');
        const repChecked = repBtn?.getAttribute('aria-checked') || 'false';
        const pos = document.querySelector('[data-testid="playback-position"]')?.textContent || '';
        const dur = document.querySelector('[data-testid="playback-duration"]')?.textContent || '';
        return {
          source: 'spotify',
          title: (titleEl?.textContent || '').trim().slice(0, 140),
          artist: (artistEl?.textContent || '').trim().slice(0, 100),
          playing,
          muted,
          repeat: repChecked === 'true' || repChecked === 'mixed',
          position: pos.trim(),
          duration: dur.trim(),
          url: location.href,
        };
      };

      const readYoutubeInfo = () => {
        const v = document.querySelector('video');
        const h1 =
          document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
          document.querySelector('#title h1');
        const artist =
          document.querySelector('ytd-channel-name #text a')?.textContent?.trim() || '';
        return {
          source: 'youtube',
          title: (h1?.textContent || document.title.replace(/\s*-\s*YouTube$/i, '')).trim().slice(0, 140),
          artist: artist.slice(0, 100),
          playing: v ? !v.paused && !v.ended : false,
          volume: v ? Math.round((v.volume ?? 1) * 100) : undefined,
          muted: v ? Boolean(v.muted) : false,
          repeat: v ? Boolean(v.loop) : false,
          currentTime: v ? Math.round(v.currentTime || 0) : 0,
          duration: v && Number.isFinite(v.duration) ? Math.round(v.duration) : 0,
          url: location.href,
        };
      };

      const setSpotifyVolumeDelta = (delta) => {
        const input = document.querySelector('[data-testid="volume-bar"] input[type="range"]');
        if (!(input instanceof HTMLInputElement)) return null;
        const min = Number(input.min || 0);
        const max = Number(input.max || 1);
        const cur = Number(input.value || 0);
        const step = (max - min) * delta;
        const next = Math.max(min, Math.min(max, cur + step));
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
        if (setter) setter.call(input, String(next));
        else input.value = String(next);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return Math.round(((next - min) / (max - min || 1)) * 100);
      };

      if (isSpotify) {
        const before = readSpotifyInfo();
        let ok = true;
        let volume = before.volume;
        let error = '';

        if (act === 'now_playing') {
          return { ok: true, action: act, ...before };
        } else if (act === 'pause') {
          if (before.playing) ok = clickSel(['[data-testid="control-button-playpause"]']);
        } else if (act === 'resume') {
          if (!before.playing) ok = clickSel(['[data-testid="control-button-playpause"]']);
        } else if (act === 'toggle') {
          ok = clickSel(['[data-testid="control-button-playpause"]']);
        } else if (act === 'next') {
          ok = clickSel(['[data-testid="control-button-skip-forward"]']);
        } else if (act === 'prev') {
          // Click twice if deep in track to go to previous track
          ok = clickSel(['[data-testid="control-button-skip-back"]']);
          await new Promise((r) => setTimeout(r, 120));
          clickSel(['[data-testid="control-button-skip-back"]']);
        } else if (act === 'restart') {
          ok = clickSel(['[data-testid="control-button-skip-back"]']);
        } else if (act === 'volume_up') {
          const v = setSpotifyVolumeDelta(0.15);
          if (v === null) {
            ok = false;
            error = 'Não achei o controle de volume no Spotify Web.';
          } else volume = v;
        } else if (act === 'volume_down') {
          const v = setSpotifyVolumeDelta(-0.15);
          if (v === null) {
            ok = false;
            error = 'Não achei o controle de volume no Spotify Web.';
          } else volume = v;
        } else if (act === 'mute') {
          ok = clickSel(['[data-testid="volume-bar-toggle-mute-button"]']);
        } else if (act === 'repeat') {
          ok = clickSel(['[data-testid="control-button-repeat"]']);
        } else {
          ok = false;
          error = 'Comando de música não reconhecido.';
        }

        await new Promise((r) => setTimeout(r, act === 'next' || act === 'prev' ? 500 : 180));
        const after = readSpotifyInfo();
        return {
          ok,
          action: act,
          ...after,
          volume: volume !== undefined ? volume : after.volume,
          error: ok ? undefined : error || 'Não consegui executar no Spotify Web.',
        };
      }

      if (isYoutube) {
        const video = document.querySelector('video');
        if (!video) {
          return {
            ok: false,
            action: act,
            source: 'youtube',
            error: 'Nenhum vídeo aberto na aba de música.',
          };
        }
        let ok = true;
        let error = '';
        if (act === 'now_playing') {
          return { ok: true, action: act, ...readYoutubeInfo() };
        } else if (act === 'pause') {
          video.pause();
        } else if (act === 'resume') {
          try {
            await video.play();
          } catch {
            ok = false;
            error = 'O navegador bloqueou retomar o áudio automaticamente.';
          }
        } else if (act === 'toggle') {
          if (video.paused) {
            try {
              await video.play();
            } catch {
              ok = false;
              error = 'O navegador bloqueou retomar o áudio automaticamente.';
            }
          } else {
            video.pause();
          }
        } else if (act === 'next') {
          ok = clickSel(['.ytp-next-button']);
          if (!ok) error = 'Botão de próxima faixa não encontrado no YouTube.';
        } else if (act === 'prev') {
          if (video.currentTime > 4) {
            history.back();
          } else {
            history.back();
          }
          ok = true;
        } else if (act === 'restart') {
          video.currentTime = 0;
          if (video.paused) {
            try {
              await video.play();
            } catch {}
          }
        } else if (act === 'volume_up') {
          video.muted = false;
          video.volume = Math.min(1, Number((video.volume + 0.15).toFixed(2)));
        } else if (act === 'volume_down') {
          video.volume = Math.max(0, Number((video.volume - 0.15).toFixed(2)));
        } else if (act === 'mute') {
          video.muted = !video.muted;
        } else if (act === 'repeat') {
          video.loop = !video.loop;
        } else {
          ok = false;
          error = 'Comando de música não reconhecido.';
        }

        await new Promise((r) => setTimeout(r, act === 'next' ? 500 : 120));
        return { ok, action: act, ...readYoutubeInfo(), error: ok ? undefined : error };
      }

      // Generic fallback on our dedicated music tab only
      const media = document.querySelector('video, audio');
      if (!media) {
        return { ok: false, action: act, error: 'Nenhum player ativo na aba de música.' };
      }
      if (act === 'pause') media.pause();
      else if (act === 'resume') await media.play().catch(() => {});
      else if (act === 'toggle') {
        if (media.paused) await media.play().catch(() => {});
        else media.pause();
      } else if (act === 'mute') media.muted = !media.muted;
      else if (act === 'volume_up') media.volume = Math.min(1, media.volume + 0.15);
      else if (act === 'volume_down') media.volume = Math.max(0, media.volume - 0.15);
      else if (act === 'restart') media.currentTime = 0;
      else if (act === 'repeat') media.loop = !media.loop;
      return {
        ok: true,
        action: act,
        playing: !media.paused,
        volume: Math.round((media.volume ?? 1) * 100),
        muted: Boolean(media.muted),
        repeat: Boolean(media.loop),
        title: document.title,
        url: location.href,
      };
    },
    [action]
  );
  endExec();

  const finalPayload = outcome
    ? { ...outcome, tabId: tab.id, timings }
    : { ok: false, action, tabId: tab.id, timings, error: 'A aba de música não respondeu.' };

  if (finalPayload.ok && (finalPayload.title || lastTrack)) {
    saveLastTrack({
      title: finalPayload.title || lastTrack?.title || '',
      artist: finalPayload.artist || lastTrack?.artist || '',
      source: finalPayload.source || lastTrack?.source || 'youtube',
      playing:
        typeof finalPayload.playing === 'boolean'
          ? finalPayload.playing
          : Boolean(lastTrack?.playing),
      volume: finalPayload.volume ?? lastTrack?.volume,
      muted: finalPayload.muted ?? lastTrack?.muted,
      repeat: finalPayload.repeat ?? lastTrack?.repeat,
      url: finalPayload.url || lastTrack?.url || '',
      updatedAt: Date.now(),
    });
  }

  if (cmd.id) reply(cmd.id, finalPayload);
  return finalPayload;
}

async function handleCommand(cmd) {
  if (!cmd || !cmd.type) return;

  if (cmd.type === 'open_url' && cmd.url) {
    await chrome.tabs.create({ url: cmd.url, active: Boolean(cmd.focus) });
    reply(cmd.id, { ok: true, action: 'open_url', url: cmd.url });
  } else if (cmd.type === 'youtube_play' && cmd.query) {
    await handleYoutubePlay(cmd);
  } else if (cmd.type === 'spotify_play' && cmd.query) {
    await handleSpotifyPlay(cmd);
  } else if (cmd.type === 'music_control') {
    await handleMusicControl(cmd);
  } else if (cmd.type === 'music_status') {
    await handleMusicControl({ ...cmd, action: 'now_playing' });
  } else if (cmd.type === 'media_toggle') {
    await handleMusicControl({ ...cmd, action: 'toggle' });
  } else if (cmd.type === 'list_tabs') {
    const tabs = await chrome.tabs.query({});
    reply(cmd.id, {
      ok: true,
      musicTabId,
      tabs: tabs.map((t) => ({ id: t.id, title: t.title, url: t.url, active: t.active })),
    });
  } else if (cmd.type === 'close_tab' && cmd.tabId) {
    await chrome.tabs.remove(cmd.tabId);
    reply(cmd.id, { ok: true });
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

function scheduleReconnect() {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  const delays = [1200, 2200, 3500, 5000];
  const delay = delays[Math.min(reconnectAttempts, delays.length - 1)];
  reconnectAttempts += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delay);
}

function connect() {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return;
  }
  try {
    socket = new WebSocket(WS_URL);
    socket.onopen = () => {
      reconnectAttempts = 0;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      lastPing = Date.now();
      setStatus(true);
      socket.send(
        JSON.stringify({
          type: 'hello',
          client: 'vortex-extension-mv3',
          version: VERSION,
          musicTabId,
        })
      );
      clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'ping', ts: Date.now(), version: VERSION }));
        }
      }, 4000);
    };
    socket.onclose = () => {
      clearInterval(heartbeatTimer);
      setStatus(false);
      scheduleReconnect();
    };
    socket.onerror = () => {
      clearInterval(heartbeatTimer);
      setStatus(false);
      scheduleReconnect();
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
    scheduleReconnect();
  }
}

try {
  chrome.alarms.create('vortex-keepalive', { periodInMinutes: 0.4 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'vortex-keepalive' && (!socket || socket.readyState !== WebSocket.OPEN)) {
      connect();
    }
  });
} catch {
  // ignore
}

chrome.runtime.onStartup?.addListener(() => {
  void hydrateState().then(connect);
});
chrome.runtime.onInstalled?.addListener(() => {
  void hydrateState().then(connect);
});

chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
  if (req && req.type === 'status') {
    if (!connected && (!socket || socket.readyState === WebSocket.CLOSED)) connect();
    hydrateState().then(() => {
      sendResponse({ connected, version: VERSION, lastPing, musicTabId, lastTrack });
    });
    return true;
  } else if (req && req.type === 'reconnect') {
    reconnectAttempts = 0;
    if (socket) {
      try {
        socket.close();
      } catch {}
      socket = null;
    }
    connect();
    sendResponse({ ok: true });
  } else if (req && req.type === 'quick_open_music' && req.url) {
    ensureMusicTab(req.url, { newTab: false, focus: true }).then(() => sendResponse({ ok: true }));
    return true;
  } else if (req && req.type === 'music_control') {
    handleMusicControl({ action: req.action || 'toggle' }).then((res) => sendResponse(res));
    return true;
  }
  return true;
});

void hydrateState().then(connect);
