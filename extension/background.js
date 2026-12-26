const WS_URL = 'ws://127.0.0.1:47821';
const VERSION = '1.4.0';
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

/* ===========================
 * 1. YOUTUBE (Smart Scoring)
 * =========================== */
async function waitForBestYoutubeVideoUrl(tabId, query, excludeTracks = [], timeoutMs = STEP_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = await execInTab(
      tabId,
      (rawQuery, rawExcludes) => {
        const norm = (s) =>
          String(s || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        const qNorm = norm(rawQuery);
        const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);
        const excludes = (Array.isArray(rawExcludes) ? rawExcludes : [])
          .map((x) => norm(x))
          .filter((x) => x.length >= 3);

        const parseViews = (txt) => {
          const s = norm(txt);
          const m = s.match(/([\d.,]+)\s*(bi|b|mi|m|mil|k)?\s*(de\s*)?(visualizac|views?|reproduc)/i);
          if (!m) return 0;
          const numStr = m[1].replace(/\./g, '').replace(',', '.');
          const n = parseFloat(numStr);
          if (!Number.isFinite(n)) return 0;
          const unit = (m[2] || '').toLowerCase();
          if (unit === 'bi' || unit === 'b') return n * 1e9;
          if (unit === 'mi' || unit === 'm') return n * 1e6;
          if (unit === 'mil' || unit === 'k') return n * 1e3;
          return n;
        };

        const renderers = Array.from(
          document.querySelectorAll('ytd-video-renderer, ytd-rich-item-renderer')
        );
        const candidates = [];

        for (let i = 0; i < Math.min(renderers.length, 14); i++) {
          const card = renderers[i];
          if (
            card.closest(
              'ytd-ad-slot-renderer, ytd-promoted-sparkles-web-renderer, ytd-in-feed-ad-layout-renderer'
            ) ||
            card.querySelector('ytd-badge-supported-renderer')?.textContent?.match(/Patrocinado|Sponsored|Anúncio|Ad\b/i)
          ) {
            continue;
          }
          const link = card.querySelector('a#video-title[href*="/watch?v="], a#video-title-link[href*="/watch?v="]');
          if (!link) continue;
          const href = link.getAttribute('href') || '';
          if (!href.includes('/watch?v=') || href.includes('/shorts/')) continue;

          const title = (link.getAttribute('title') || link.textContent || '').trim();
          const titleNorm = norm(title);
          if (!titleNorm || /\bshorts?\b/.test(titleNorm)) continue;

          const channelEl = card.querySelector('#channel-info #text a, ytd-channel-name #text a, ytd-channel-name a');
          const channel = (channelEl?.textContent || '').trim();
          const channelNorm = norm(channel);

          // Skip recently played tracks if possible
          const isExcluded = excludes.some(
            (ex) => titleNorm.includes(ex) || ex.includes(titleNorm) || (channelNorm && ex.includes(titleNorm.split(' ')[0]))
          );
          if (isExcluded) continue;

          const isVerified = Boolean(
            card.querySelector(
              'ytd-badge-supported-renderer .badge-style-type-verified, ytd-badge-supported-renderer .badge-style-type-verified-artist, [aria-label*="Verificad" i], [aria-label*="Verified" i], [aria-label*="Official Artist" i]'
            )
          );
          const isOfficialLabel =
            /\b(official|oficial|vevo|topic|records|music)\b/.test(channelNorm) ||
            /\b(official video|official audio|clipe oficial|video oficial|audio oficial|official music video)\b/.test(
              titleNorm
            );

          const metaSpans = Array.from(card.querySelectorAll('#metadata-line span, .inline-metadata-item'));
          let views = 0;
          for (const sp of metaSpans) {
            const v = parseViews(sp.textContent || '');
            if (v > views) views = v;
          }

          // Compute smart relevance + quality score (never blindly pick #1)
          const combined = `${titleNorm} ${channelNorm}`;
          let score = 0;
          if (titleNorm.includes(qNorm) && qNorm.length >= 4) score += 12;
          for (const tk of qTokens) {
            if (titleNorm.includes(tk)) score += 4.5;
            else if (channelNorm.includes(tk)) score += 3.5;
          }
          if (isVerified) score += 6;
          if (isOfficialLabel) score += 4.5;
          if (views > 0) score += Math.min(12, Math.log10(views + 10) * 1.45);

          // Penalize unofficial derivatives unless explicitly asked by user
          const unwantedTerms = ['cover', 'karaoke', 'nightcore', 'slowed', 'reverb', '8d audio', 'reaction', 'react', 'live', 'ao vivo', 'parodia', 'parody', 'tutorial', 'aula'];
          for (const term of unwantedTerms) {
            if (combined.includes(term) && !qNorm.includes(term)) {
              score -= 6.5;
            }
          }

          // Tiny tie-breaker only
          score += Math.max(0, 6 - i) * 0.15;

          candidates.push({
            url: new URL(href, 'https://www.youtube.com').toString(),
            title: title.slice(0, 140),
            channel: channel.slice(0, 80),
            views,
            score,
          });
        }

        if (candidates.length === 0) return null;
        candidates.sort((a, b) => b.score - a.score);
        return candidates[0];
      },
      [query, excludeTracks]
    );
    if (found && found.url) return found;
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
}

async function startAndConfirmYoutubePlayback(tabId, fallbackTitle = '', source = 'youtube') {
  const outcome = await execInTab(
    tabId,
    async (initialTitle, srcName) => {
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
          source: srcName,
          title: initialTitle || document.title,
          url: location.href,
          error: `Não encontrei o player de mídia no ${srcName === 'youtube_music' ? 'YouTube Music' : 'YouTube'}.`,
        };
      }

      const readInfo = () => {
        if (srcName === 'youtube_music') {
          const tEl = document.querySelector('ytmusic-player-bar .title');
          const aEl = document.querySelector('ytmusic-player-bar .byline a, ytmusic-player-bar .byline');
          return {
            title: (tEl?.textContent || initialTitle || document.title.replace(/\s*-\s*YouTube Music$/i, '')).trim().slice(0, 140),
            artist: (aEl?.textContent || '').split('•')[0].trim().slice(0, 80),
          };
        }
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
            document.querySelector('#play-pause-button') ||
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
            source: srcName,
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
        source: srcName,
        title: info.title,
        artist: info.artist,
        url: location.href,
        error: video.paused
          ? 'O navegador pausou o início automático. Clique em Play na aba de música.'
          : 'A faixa abriu, mas não consegui confirmar que está tocando.',
      };
    },
    [fallbackTitle, source]
  );

  if (outcome) return outcome;
  return {
    ok: false,
    confirmed: false,
    playing: false,
    source,
    error: 'A aba de música não respondeu a tempo.',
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
    return { ok: false, confirmed: false, playing: false, source: 'youtube', timings, error: 'Não consegui abrir a aba do YouTube.' };
  }

  const endLoad = startStep('youtube_carregar');
  const loaded = await waitForTabComplete(tabId, STEP_TIMEOUT_MS);
  endLoad();
  if (!loaded) {
    return { ok: false, confirmed: false, playing: false, source: 'youtube', tabId, timings, error: 'A aba de música foi fechada antes de carregar.' };
  }

  let selectedTitle = '';
  if (!isDirectWatchUrl) {
    const endSearch = startStep('youtube_buscar_melhor');
    const bestVideo = await waitForBestYoutubeVideoUrl(tabId, query, options.excludeTracks || [], STEP_TIMEOUT_MS);
    endSearch();
    if (!bestVideo || !bestVideo.url) {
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
    selectedTitle = bestVideo.title || '';
    const endNav = startStep('youtube_abrir_video');
    await chrome.tabs.update(tabId, { url: bestVideo.url, active: Boolean(options.focus) });
    await waitForTabComplete(tabId, STEP_TIMEOUT_MS);
    endNav();
  }

  const endPlay = startStep('youtube_confirmar_play');
  const playback = await startAndConfirmYoutubePlayback(tabId, selectedTitle, 'youtube');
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
  const options = {
    newTab: Boolean(cmd.newTab),
    focus: Boolean(cmd.focus),
    excludeTracks: Array.isArray(cmd.excludeTracks) ? cmd.excludeTracks : [],
  };
  let res = await runYoutubePlayOnce(query, options);
  if (!res.ok && !res.error?.includes('pausou o início automático')) {
    const retryRes = await runYoutubePlayOnce(query, { ...options, newTab: false });
    retryRes.timings = [...(res.timings || []), { step: 'youtube_tentativa_2', ms: 0 }, ...(retryRes.timings || [])];
    res = retryRes;
  }
  reply(cmd.id, res);
}

/* ================================
 * 2. YOUTUBE MUSIC (Smart Scoring)
 * ================================ */
async function runYoutubeMusicPlayOnce(query, options = {}) {
  const { timings, startStep } = createTimer();
  const isDirectUrl = /^https?:\/\/music\.youtube\.com\/(watch|playlist|browse)/i.test(query);
  const startUrl = isDirectUrl ? query : `https://music.youtube.com/search?q=${encodeURIComponent(query)}`;

  const endTab = startStep('ytm_aba');
  const { tabId, reused } = await ensureMusicTab(startUrl, {
    newTab: options.newTab,
    focus: options.focus,
  });
  endTab();

  if (!tabId) {
    return { ok: false, confirmed: false, playing: false, source: 'youtube_music', timings, error: 'Não consegui abrir o YouTube Music.' };
  }

  const endLoad = startStep('ytm_carregar');
  const loaded = await waitForTabComplete(tabId, STEP_TIMEOUT_MS);
  endLoad();
  if (!loaded) {
    return { ok: false, confirmed: false, playing: false, source: 'youtube_music', tabId, timings, error: 'A aba do YouTube Music foi fechada antes de carregar.' };
  }

  let selectedTitle = '';
  if (!isDirectUrl) {
    const endPick = startStep('ytm_escolher_melhor');
    const picked = await execInTab(
      tabId,
      async (rawQuery, rawExcludes) => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const norm = (s) =>
          String(s || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        const qNorm = norm(rawQuery);
        const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);
        const excludes = (Array.isArray(rawExcludes) ? rawExcludes : [])
          .map((x) => norm(x))
          .filter((x) => x.length >= 3);

        const waitEnd = Date.now() + 8500;
        let items = [];
        while (Date.now() < waitEnd) {
          items = Array.from(document.querySelectorAll('ytmusic-responsive-list-item-renderer, ytmusic-card-shelf-renderer'));
          if (items.length > 0) break;
          await sleep(200);
        }
        if (items.length === 0) {
          return { ok: false, error: 'Não encontrei resultados no YouTube Music.' };
        }

        const listRows = Array.from(document.querySelectorAll('ytmusic-responsive-list-item-renderer'));
        const candidates = [];
        for (let i = 0; i < Math.min(listRows.length, 12); i++) {
          const row = listRows[i];
          const titleEl = row.querySelector('.title-column yt-formatted-string, .title a');
          const subEl = row.querySelector('.secondary-flex-columns');
          const title = (titleEl?.textContent || '').trim();
          const subtitle = (subEl?.textContent || '').trim();
          const titleNorm = norm(title);
          const subNorm = norm(subtitle);
          if (!titleNorm) continue;
          if (excludes.some((ex) => titleNorm.includes(ex) || ex.includes(titleNorm))) continue;

          let score = 0;
          if (titleNorm.includes(qNorm) && qNorm.length >= 4) score += 10;
          for (const tk of qTokens) {
            if (titleNorm.includes(tk)) score += 4.5;
            else if (subNorm.includes(tk)) score += 3.5;
          }
          if (/\b(song|musica|música)\b/.test(subNorm)) score += 4;
          if (/\b(cover|karaoke|nightcore|slowed)\b/.test(`${titleNorm} ${subNorm}`) && !qNorm.includes('cover')) {
            score -= 6;
          }
          score += Math.max(0, 5 - i) * 0.15;

          candidates.push({ row, title, score });
        }

        candidates.sort((a, b) => b.score - a.score);
        const best = candidates[0];
        if (best?.row) {
          const playBtn = best.row.querySelector('ytmusic-play-button-renderer, #play-button');
          const watchLink = best.row.querySelector('a[href*="watch?v="]');
          if (watchLink instanceof HTMLElement) {
            watchLink.click();
            return { ok: true, title: best.title };
          }
          if (playBtn instanceof HTMLElement) {
            playBtn.click();
            return { ok: true, title: best.title };
          }
        }

        const topPlay = document.querySelector('ytmusic-card-shelf-renderer ytmusic-play-button-renderer, ytmusic-responsive-list-item-renderer ytmusic-play-button-renderer');
        if (topPlay instanceof HTMLElement) {
          topPlay.click();
          return { ok: true, title: rawQuery };
        }
        return { ok: false, error: 'Não encontrei botão de play no YouTube Music.' };
      },
      [query, options.excludeTracks || []]
    );
    endPick();

    if (!picked || !picked.ok) {
      return {
        ok: false,
        confirmed: false,
        playing: false,
        source: 'youtube_music',
        tabId,
        reusedTab: reused,
        timings,
        error: picked?.error || `Não consegui iniciar "${query}" no YouTube Music.`,
      };
    }
    selectedTitle = picked.title || query;
    await new Promise((r) => setTimeout(r, 900));
  }

  const endPlay = startStep('ytm_confirmar_play');
  const playback = await startAndConfirmYoutubePlayback(tabId, selectedTitle, 'youtube_music');
  endPlay();

  if (playback.ok && playback.confirmed) {
    saveLastTrack({
      title: playback.title || selectedTitle || query,
      artist: playback.artist || '',
      source: 'youtube_music',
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

async function handleYoutubeMusicPlay(cmd) {
  const query = String(cmd.query || '').trim();
  if (!query) {
    reply(cmd.id, { ok: false, confirmed: false, playing: false, source: 'youtube_music', error: 'Diga o nome da música ou artista.' });
    return;
  }
  const options = {
    newTab: Boolean(cmd.newTab),
    focus: Boolean(cmd.focus),
    excludeTracks: Array.isArray(cmd.excludeTracks) ? cmd.excludeTracks : [],
  };
  let res = await runYoutubeMusicPlayOnce(query, options);
  if (!res.ok && !res.error?.includes('pausou o início automático')) {
    const retryRes = await runYoutubeMusicPlayOnce(query, { ...options, newTab: false });
    retryRes.timings = [...(res.timings || []), { step: 'ytm_tentativa_2', ms: 0 }, ...(retryRes.timings || [])];
    res = retryRes;
  }
  reply(cmd.id, res);
}

/* ===============================
 * 3. SPOTIFY WEB (Smart Scoring)
 * =============================== */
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
    return { ok: false, confirmed: false, playing: false, source: 'spotify', timings, error: 'Não consegui abrir a aba do Spotify Web.' };
  }

  const endLoad = startStep('spotify_carregar');
  const loaded = await waitForTabComplete(tabId, STEP_TIMEOUT_MS);
  endLoad();
  if (!loaded) {
    return { ok: false, confirmed: false, playing: false, source: 'spotify', tabId, timings, error: 'A aba do Spotify Web foi fechada antes de carregar.' };
  }

  const endDetect = startStep('spotify_buscar_e_tocar');
  const result = await execInTab(
    tabId,
    async (rawQuery, directMode, rawExcludes) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const norm = (s) =>
        String(s || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const qNorm = norm(rawQuery);
      const queryTokens = qNorm.split(' ').filter((t) => t.length >= 2);
      const excludes = (Array.isArray(rawExcludes) ? rawExcludes : [])
        .map((x) => norm(x))
        .filter((x) => x.length >= 3);

      const isLoggedOut = () => {
        const loginBtn = document.querySelector('[data-testid="login-button"], a[href*="/login"]');
        const hasPlayer = Boolean(
          document.querySelector('[data-testid="now-playing-widget"], [data-testid="control-button-playpause"]')
        );
        return Boolean(loginBtn && !hasPlayer);
      };

      const isPlayButtonActive = () => {
        const btn = document.querySelector('[data-testid="control-button-playpause"]');
        if (!(btn instanceof HTMLElement)) return false;
        const label = (btn.getAttribute('aria-label') || '').toLowerCase();
        return label.includes('pause') || label.includes('pausar');
      };

      const readNowPlaying = () => {
        const titleEl = document.querySelector('[data-testid="context-item-info-title"] a, [data-testid="context-item-info-title"]');
        const artistEl = document.querySelector('[data-testid="context-item-info-subtitles"], [data-testid="context-item-info-artist"]');
        const posEl = document.querySelector('[data-testid="playback-position"]');
        return {
          title: (titleEl?.textContent || '').trim().slice(0, 140),
          artist: (artistEl?.textContent || '').trim().slice(0, 100),
          position: (posEl?.textContent || '').trim(),
        };
      };

      const parsePosSeconds = (posStr) => {
        const parts = String(posStr || '').split(':').map((n) => Number(n));
        if (parts.some((n) => Number.isNaN(n))) return 0;
        if (parts.length === 2) return parts[0] * 60 + parts[1];
        if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
        return 0;
      };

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
        const rows = Array.from(document.querySelectorAll('[data-testid="tracklist-row"]'));
        const candidates = [];

        for (let i = 0; i < Math.min(rows.length, 10); i++) {
          const row = rows[i];
          const trackLink = row.querySelector('a[href*="/track/"]');
          const titleText = norm(trackLink?.textContent || '');
          const rowText = norm(row.textContent || '');
          if (excludes.some((ex) => rowText.includes(ex) || (titleText && ex.includes(titleText)))) {
            continue;
          }

          let score = 0;
          if (titleText && titleText.includes(qNorm) && qNorm.length >= 4) score += 10;
          for (const tk of queryTokens) {
            if (titleText.includes(tk)) score += 4.5;
            else if (rowText.includes(tk)) score += 3;
          }
          if (/\b(karaoke|tribute|cover|made famous|8-bit|lullaby)\b/.test(rowText) && !qNorm.includes('cover')) {
            score -= 8;
          }
          score += Math.max(0, 5 - i) * 0.18;
          candidates.push({ row, score });
        }

        candidates.sort((a, b) => b.score - a.score);
        const bestRow = candidates[0]?.row || rows[0];

        if (bestRow) {
          bestRow.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
          bestRow.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
          await sleep(110);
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
        error: 'O Spotify Web abriu a faixa, mas o clique não iniciou a reprodução.',
      };
    },
    [query, isDirectSpotifyUrl, options.excludeTracks || []]
  );
  endDetect();

  if (!result) {
    return { ok: false, confirmed: false, playing: false, source: 'spotify', tabId, reusedTab: reused, timings, error: 'O Spotify Web não respondeu a tempo.' };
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
    reply(cmd.id, { ok: false, confirmed: false, playing: false, source: 'spotify', error: 'Diga o nome da música ou artista.' });
    return;
  }
  const options = {
    newTab: Boolean(cmd.newTab),
    focus: Boolean(cmd.focus),
    excludeTracks: Array.isArray(cmd.excludeTracks) ? cmd.excludeTracks : [],
  };
  let res = await runSpotifyPlayOnce(query, options);
  if (!res.ok && !res.notLoggedIn) {
    const retryRes = await runSpotifyPlayOnce(query, { ...options, newTab: false });
    retryRes.timings = [...(res.timings || []), { step: 'spotify_tentativa_2', ms: 0 }, ...(retryRes.timings || [])];
    res = retryRes;
  }
  reply(cmd.id, res);
}

/* ===========================
 * 4. DEEZER (Smart Scoring)
 * =========================== */
async function runDeezerPlayOnce(query, options = {}) {
  const { timings, startStep } = createTimer();
  const isDirectUrl = /^https?:\/\/(www\.)?deezer\.com\/(track|album|playlist)/i.test(query);
  const startUrl = isDirectUrl
    ? query
    : `https://www.deezer.com/search/${encodeURIComponent(query)}/track`;

  const endTab = startStep('deezer_aba');
  const { tabId, reused } = await ensureMusicTab(startUrl, {
    newTab: options.newTab,
    focus: options.focus,
  });
  endTab();

  if (!tabId) {
    return { ok: false, confirmed: false, playing: false, source: 'deezer', timings, error: 'Não consegui abrir a aba do Deezer.' };
  }

  const endLoad = startStep('deezer_carregar');
  const loaded = await waitForTabComplete(tabId, STEP_TIMEOUT_MS);
  endLoad();
  if (!loaded) {
    return { ok: false, confirmed: false, playing: false, source: 'deezer', tabId, timings, error: 'A aba do Deezer foi fechada antes de carregar.' };
  }

  const endExec = startStep('deezer_buscar_e_tocar');
  const result = await execInTab(
    tabId,
    async (rawQuery, rawExcludes) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const norm = (s) =>
        String(s || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const qNorm = norm(rawQuery);
      const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);
      const excludes = (Array.isArray(rawExcludes) ? rawExcludes : [])
        .map((x) => norm(x))
        .filter((x) => x.length >= 3);

      const waitEnd = Date.now() + 8500;
      let rows = [];
      while (Date.now() < waitEnd) {
        rows = Array.from(
          document.querySelectorAll('[data-testid="track"], [data-testid="TrackListRow"], [role="row"]')
        ).filter((r) => r.querySelector('a[href*="/track/"], button[aria-label*="Play" i], button[aria-label*="Tocar" i], button[data-testid*="play" i]'));
        if (rows.length > 0) break;
        await sleep(220);
      }

      if (rows.length === 0) {
        const hasLoginWall = Boolean(document.querySelector('a[href*="/login"], button[data-testid="login_button"]'));
        return {
          ok: false,
          confirmed: false,
          playing: false,
          notLoggedIn: hasLoginWall,
          source: 'deezer',
          url: location.href,
          error: hasLoginWall
            ? 'O Deezer exigiu login no navegador para reproduzir esta faixa.'
            : `Não encontrei faixas reproduzíveis para "${rawQuery}" no Deezer.`,
        };
      }

      const candidates = [];
      for (let i = 0; i < Math.min(rows.length, 10); i++) {
        const row = rows[i];
        const text = norm(row.textContent || '');
        if (!text) continue;
        if (excludes.some((ex) => text.includes(ex))) continue;
        let score = 0;
        if (text.includes(qNorm) && qNorm.length >= 4) score += 10;
        for (const tk of qTokens) {
          if (text.includes(tk)) score += 3.5;
        }
        if (/\b(karaoke|cover|tribute)\b/.test(text) && !qNorm.includes('cover')) score -= 6;
        score += Math.max(0, 5 - i) * 0.15;
        candidates.push({ row, score });
      }
      candidates.sort((a, b) => b.score - a.score);
      const bestRow = candidates[0]?.row || rows[0];

      const playBtn = bestRow.querySelector(
        'button[data-testid*="play" i], button[aria-label*="Play" i], button[aria-label*="Tocar" i], button[aria-label*="Ouvir" i]'
      );
      if (!(playBtn instanceof HTMLElement)) {
        return {
          ok: false,
          confirmed: false,
          playing: false,
          source: 'deezer',
          url: location.href,
          error: 'Encontrei a faixa no Deezer, mas o botão de play não respondeu.',
        };
      }
      playBtn.click();

      const confirmEnd = Date.now() + 6500;
      while (Date.now() < confirmEnd) {
        const pauseBtn = document.querySelector(
          '#page_player button[aria-label*="Pause" i], #page_player button[aria-label*="Pausar" i], [data-testid="player"] button[aria-label*="Pause" i], [data-testid="player"] button[aria-label*="Pausar" i]'
        );
        const audioEl = document.querySelector('audio');
        const audioPlaying = Boolean(audioEl && !audioEl.paused && audioEl.currentTime > 0.1);
        if (pauseBtn || audioPlaying) {
          const titleEl =
            document.querySelector('[data-testid="item_title"] a, .player-track-title a, .track-link') ||
            bestRow.querySelector('a[href*="/track/"]');
          const artistEl = document.querySelector('[data-testid="item_subtitle"] a, .player-track-artist a');
          return {
            ok: true,
            confirmed: true,
            playing: true,
            source: 'deezer',
            title: (titleEl?.textContent || rawQuery).trim().slice(0, 140),
            artist: (artistEl?.textContent || '').trim().slice(0, 90),
            url: location.href,
          };
        }
        await sleep(220);
      }

      return {
        ok: false,
        confirmed: false,
        playing: false,
        source: 'deezer',
        url: location.href,
        error: 'Não consegui confirmar que a música começou a tocar no Deezer (pode exigir login ou interação manual).',
      };
    },
    [query, options.excludeTracks || []]
  );
  endExec();

  if (!result) {
    return { ok: false, confirmed: false, playing: false, source: 'deezer', tabId, reusedTab: reused, timings, error: 'O Deezer não respondeu a tempo.' };
  }
  if (result.ok && result.confirmed) {
    saveLastTrack({
      title: result.title || query,
      artist: result.artist || '',
      source: 'deezer',
      playing: true,
      url: result.url || startUrl,
      updatedAt: Date.now(),
    });
  }
  return { ...result, tabId, reusedTab: reused, timings };
}

async function handleDeezerPlay(cmd) {
  const query = String(cmd.query || '').trim();
  if (!query) {
    reply(cmd.id, { ok: false, confirmed: false, playing: false, source: 'deezer', error: 'Diga o nome da música ou artista.' });
    return;
  }
  const res = await runDeezerPlayOnce(query, {
    newTab: Boolean(cmd.newTab),
    focus: Boolean(cmd.focus),
    excludeTracks: Array.isArray(cmd.excludeTracks) ? cmd.excludeTracks : [],
  });
  reply(cmd.id, res);
}

/* ===============================
 * 5. SOUNDCLOUD (Smart Scoring)
 * =============================== */
async function runSoundCloudPlayOnce(query, options = {}) {
  const { timings, startStep } = createTimer();
  const isDirectUrl = /^https?:\/\/(www\.)?soundcloud\.com\/[^/]+\/[^/]+/i.test(query);
  const startUrl = isDirectUrl
    ? query
    : `https://soundcloud.com/search/sounds?q=${encodeURIComponent(query)}`;

  const endTab = startStep('soundcloud_aba');
  const { tabId, reused } = await ensureMusicTab(startUrl, {
    newTab: options.newTab,
    focus: options.focus,
  });
  endTab();

  if (!tabId) {
    return { ok: false, confirmed: false, playing: false, source: 'soundcloud', timings, error: 'Não consegui abrir a aba do SoundCloud.' };
  }

  const endLoad = startStep('soundcloud_carregar');
  const loaded = await waitForTabComplete(tabId, STEP_TIMEOUT_MS);
  endLoad();
  if (!loaded) {
    return { ok: false, confirmed: false, playing: false, source: 'soundcloud', tabId, timings, error: 'A aba do SoundCloud foi fechada antes de carregar.' };
  }

  const endExec = startStep('soundcloud_buscar_e_tocar');
  const result = await execInTab(
    tabId,
    async (rawQuery, rawExcludes) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const norm = (s) =>
        String(s || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const qNorm = norm(rawQuery);
      const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);
      const excludes = (Array.isArray(rawExcludes) ? rawExcludes : [])
        .map((x) => norm(x))
        .filter((x) => x.length >= 3);

      const parsePlays = (txt) => {
        const s = norm(txt);
        const m = s.match(/([\d.,]+)\s*(m|k|mil)?/);
        if (!m) return 0;
        const n = parseFloat(m[1].replace(/\./g, '').replace(',', '.'));
        if (!Number.isFinite(n)) return 0;
        if (m[2] === 'm') return n * 1e6;
        if (m[2] === 'k' || m[2] === 'mil') return n * 1e3;
        return n;
      };

      const waitEnd = Date.now() + 8500;
      let items = [];
      while (Date.now() < waitEnd) {
        items = Array.from(document.querySelectorAll('.searchList__item, .soundList__item'));
        if (items.length > 0) break;
        await sleep(220);
      }

      if (items.length === 0) {
        return {
          ok: false,
          confirmed: false,
          playing: false,
          source: 'soundcloud',
          url: location.href,
          error: `Não encontrei "${rawQuery}" no SoundCloud.`,
        };
      }

      const candidates = [];
      for (let i = 0; i < Math.min(items.length, 10); i++) {
        const item = items[i];
        if (item.querySelector('.promotedBadge, .ad, [class*="promoted" i]')) continue;
        const titleEl = item.querySelector('.soundTitle__title');
        const userEl = item.querySelector('.soundTitle__username');
        const title = (titleEl?.textContent || '').trim();
        const artist = (userEl?.textContent || '').trim();
        const titleNorm = norm(title);
        const artistNorm = norm(artist);
        if (!titleNorm) continue;
        if (excludes.some((ex) => titleNorm.includes(ex) || ex.includes(titleNorm))) continue;

        const playsText = item.querySelector('.sc-ministats-plays span:last-child, .sc-ministats-plays')?.textContent || '';
        const plays = parsePlays(playsText);

        let score = 0;
        if (titleNorm.includes(qNorm) && qNorm.length >= 4) score += 10;
        for (const tk of qTokens) {
          if (titleNorm.includes(tk)) score += 4.5;
          else if (artistNorm.includes(tk)) score += 3.5;
        }
        if (item.querySelector('.sc-verified-badge, .soundTitle__verifiedBadge')) score += 5;
        if (plays > 0) score += Math.min(10, Math.log10(plays + 10) * 1.4);
        if (/\b(cover|karaoke|nightcore|slowed)\b/.test(titleNorm) && !qNorm.includes('cover')) score -= 6;
        score += Math.max(0, 5 - i) * 0.15;

        candidates.push({ item, title, artist, score });
      }

      candidates.sort((a, b) => b.score - a.score);
      const best = candidates[0] || { item: items[0], title: rawQuery, artist: '' };
      const playBtn = best.item.querySelector('.sc-button-play, .playButton');
      if (!(playBtn instanceof HTMLElement)) {
        return {
          ok: false,
          confirmed: false,
          playing: false,
          source: 'soundcloud',
          url: location.href,
          error: 'Não encontrei o botão de play no SoundCloud.',
        };
      }
      playBtn.click();

      const confirmEnd = Date.now() + 6500;
      while (Date.now() < confirmEnd) {
        const barBtn = document.querySelector('.playControl');
        const isPlayingBtn = Boolean(
          barBtn && (barBtn.classList.contains('playing') || (barBtn.getAttribute('aria-label') || '').toLowerCase().includes('pause'))
        );
        const passedEl = document.querySelector('.playbackTimeline__timePassed span:last-child');
        const pos = (passedEl?.textContent || '').trim();
        if (isPlayingBtn && pos && pos !== '0:00') {
          const barTitle = document.querySelector('.playbackSoundBadge__titleLink')?.textContent?.trim();
          const barArtist = document.querySelector('.playbackSoundBadge__lightLink')?.textContent?.trim();
          return {
            ok: true,
            confirmed: true,
            playing: true,
            source: 'soundcloud',
            title: (barTitle || best.title || rawQuery).slice(0, 140),
            artist: (barArtist || best.artist || '').slice(0, 90),
            url: location.href,
          };
        }
        await sleep(220);
      }

      return {
        ok: false,
        confirmed: false,
        playing: false,
        source: 'soundcloud',
        url: location.href,
        error: 'O SoundCloud abriu a faixa, mas não consegui confirmar que está tocando.',
      };
    },
    [query, options.excludeTracks || []]
  );
  endExec();

  if (!result) {
    return { ok: false, confirmed: false, playing: false, source: 'soundcloud', tabId, reusedTab: reused, timings, error: 'O SoundCloud não respondeu a tempo.' };
  }
  if (result.ok && result.confirmed) {
    saveLastTrack({
      title: result.title || query,
      artist: result.artist || '',
      source: 'soundcloud',
      playing: true,
      url: result.url || startUrl,
      updatedAt: Date.now(),
    });
  }
  return { ...result, tabId, reusedTab: reused, timings };
}

async function handleSoundCloudPlay(cmd) {
  const query = String(cmd.query || '').trim();
  if (!query) {
    reply(cmd.id, { ok: false, confirmed: false, playing: false, source: 'soundcloud', error: 'Diga o nome da música ou artista.' });
    return;
  }
  const res = await runSoundCloudPlayOnce(query, {
    newTab: Boolean(cmd.newTab),
    focus: Boolean(cmd.focus),
    excludeTracks: Array.isArray(cmd.excludeTracks) ? cmd.excludeTracks : [],
  });
  reply(cmd.id, res);
}

/* ======================================
 * 6. UNIFIED 5-PLATFORM MEDIA CONTROL
 * ====================================== */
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
      const isYoutubeMusic = host === 'music.youtube.com';
      const isYoutube = !isYoutubeMusic && host.includes('youtube.com');
      const isDeezer = host.includes('deezer.com');
      const isSoundCloud = host.includes('soundcloud.com');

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
        const titleEl = document.querySelector('[data-testid="context-item-info-title"] a, [data-testid="context-item-info-title"]');
        const artistEl = document.querySelector('[data-testid="context-item-info-subtitles"], [data-testid="context-item-info-artist"]');
        const playBtn = document.querySelector('[data-testid="control-button-playpause"]');
        const label = (playBtn?.getAttribute('aria-label') || '').toLowerCase();
        const playing = label.includes('pause') || label.includes('pausar');
        const muteBtn = document.querySelector('[data-testid="volume-bar-toggle-mute-button"]');
        const muteLabel = (muteBtn?.getAttribute('aria-label') || '').toLowerCase();
        const muted = muteLabel.includes('unmute') || muteLabel.includes('ativar som') || muteLabel.includes('reativar');
        const repBtn = document.querySelector('[data-testid="control-button-repeat"]');
        const repChecked = repBtn?.getAttribute('aria-checked') || 'false';
        return {
          source: 'spotify',
          title: (titleEl?.textContent || '').trim().slice(0, 140),
          artist: (artistEl?.textContent || '').trim().slice(0, 100),
          playing,
          muted,
          repeat: repChecked === 'true' || repChecked === 'mixed',
          url: location.href,
        };
      };

      const readYoutubeInfo = () => {
        const v = document.querySelector('video');
        if (isYoutubeMusic) {
          const tEl = document.querySelector('ytmusic-player-bar .title');
          const aEl = document.querySelector('ytmusic-player-bar .byline');
          return {
            source: 'youtube_music',
            title: (tEl?.textContent || document.title.replace(/\s*-\s*YouTube Music$/i, '')).trim().slice(0, 140),
            artist: (aEl?.textContent || '').split('•')[0].trim().slice(0, 100),
            playing: v ? !v.paused && !v.ended : false,
            volume: v ? Math.round((v.volume ?? 1) * 100) : undefined,
            muted: v ? Boolean(v.muted) : false,
            repeat: v ? Boolean(v.loop) : false,
            url: location.href,
          };
        }
        const h1 = document.querySelector('h1.ytd-watch-metadata yt-formatted-string') || document.querySelector('#title h1');
        const artist = document.querySelector('ytd-channel-name #text a')?.textContent?.trim() || '';
        return {
          source: 'youtube',
          title: (h1?.textContent || document.title.replace(/\s*-\s*YouTube$/i, '')).trim().slice(0, 140),
          artist: artist.slice(0, 100),
          playing: v ? !v.paused && !v.ended : false,
          volume: v ? Math.round((v.volume ?? 1) * 100) : undefined,
          muted: v ? Boolean(v.muted) : false,
          repeat: v ? Boolean(v.loop) : false,
          url: location.href,
        };
      };

      const setSpotifyVolumeDelta = (delta) => {
        const input = document.querySelector('[data-testid="volume-bar"] input[type="range"]');
        if (!(input instanceof HTMLInputElement)) return null;
        const min = Number(input.min || 0);
        const max = Number(input.max || 1);
        const cur = Number(input.value || 0);
        const next = Math.max(min, Math.min(max, cur + (max - min) * delta));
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

        if (act === 'now_playing') return { ok: true, action: act, ...before };
        else if (act === 'pause') {
          if (before.playing) ok = clickSel(['[data-testid="control-button-playpause"]']);
        } else if (act === 'resume') {
          if (!before.playing) ok = clickSel(['[data-testid="control-button-playpause"]']);
        } else if (act === 'toggle') ok = clickSel(['[data-testid="control-button-playpause"]']);
        else if (act === 'next') ok = clickSel(['[data-testid="control-button-skip-forward"]']);
        else if (act === 'prev') {
          ok = clickSel(['[data-testid="control-button-skip-back"]']);
          await new Promise((r) => setTimeout(r, 120));
          clickSel(['[data-testid="control-button-skip-back"]']);
        } else if (act === 'restart') ok = clickSel(['[data-testid="control-button-skip-back"]']);
        else if (act === 'volume_up') {
          const v = setSpotifyVolumeDelta(0.15);
          if (v === null) { ok = false; error = 'Não achei o controle de volume no Spotify Web.'; } else volume = v;
        } else if (act === 'volume_down') {
          const v = setSpotifyVolumeDelta(-0.15);
          if (v === null) { ok = false; error = 'Não achei o controle de volume no Spotify Web.'; } else volume = v;
        } else if (act === 'mute') ok = clickSel(['[data-testid="volume-bar-toggle-mute-button"]']);
        else if (act === 'repeat') ok = clickSel(['[data-testid="control-button-repeat"]']);
        else { ok = false; error = 'Comando de música não reconhecido.'; }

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

      if (isYoutube || isYoutubeMusic) {
        const video = document.querySelector('video');
        if (!video) {
          return { ok: false, action: act, source: isYoutubeMusic ? 'youtube_music' : 'youtube', error: 'Nenhum player aberto na aba de música.' };
        }
        let ok = true;
        let error = '';
        if (act === 'now_playing') return { ok: true, action: act, ...readYoutubeInfo() };
        else if (act === 'pause') video.pause();
        else if (act === 'resume') {
          try { await video.play(); } catch { ok = false; error = 'O navegador bloqueou retomar o áudio automaticamente.'; }
        } else if (act === 'toggle') {
          if (video.paused) {
            try { await video.play(); } catch { ok = false; error = 'O navegador bloqueou retomar o áudio automaticamente.'; }
          } else video.pause();
        } else if (act === 'next') {
          ok = clickSel(isYoutubeMusic ? ['ytmusic-player-bar .next-button', '[aria-label*="Próxima" i]', '[aria-label*="Next" i]'] : ['.ytp-next-button']);
          if (!ok) error = 'Botão de próxima faixa não encontrado.';
        } else if (act === 'prev') {
          if (isYoutubeMusic) {
            ok = clickSel(['ytmusic-player-bar .previous-button', '[aria-label*="Anterior" i]', '[aria-label*="Previous" i]']);
          } else {
            history.back();
            ok = true;
          }
        } else if (act === 'restart') {
          video.currentTime = 0;
          if (video.paused) try { await video.play(); } catch {}
        } else if (act === 'volume_up') {
          video.muted = false;
          video.volume = Math.min(1, Number((video.volume + 0.15).toFixed(2)));
        } else if (act === 'volume_down') {
          video.volume = Math.max(0, Number((video.volume - 0.15).toFixed(2)));
        } else if (act === 'mute') video.muted = !video.muted;
        else if (act === 'repeat') video.loop = !video.loop;
        else { ok = false; error = 'Comando de música não reconhecido.'; }

        await new Promise((r) => setTimeout(r, act === 'next' ? 500 : 120));
        return { ok, action: act, ...readYoutubeInfo(), error: ok ? undefined : error };
      }

      if (isSoundCloud) {
        let ok = true;
        let error = '';
        const readSC = () => {
          const btn = document.querySelector('.playControl');
          const playing = Boolean(btn && btn.classList.contains('playing'));
          const title = document.querySelector('.playbackSoundBadge__titleLink')?.textContent?.trim() || document.title;
          const artist = document.querySelector('.playbackSoundBadge__lightLink')?.textContent?.trim() || '';
          return { source: 'soundcloud', title: title.slice(0, 140), artist: artist.slice(0, 90), playing, url: location.href };
        };
        const before = readSC();
        if (act === 'now_playing') return { ok: true, action: act, ...before };
        else if (act === 'pause') { if (before.playing) ok = clickSel(['.playControl']); }
        else if (act === 'resume') { if (!before.playing) ok = clickSel(['.playControl']); }
        else if (act === 'toggle') ok = clickSel(['.playControl']);
        else if (act === 'next') ok = clickSel(['.skipControl__next']);
        else if (act === 'prev' || act === 'restart') ok = clickSel(['.skipControl__previous']);
        else if (act === 'mute') ok = clickSel(['.volume__button']);
        else if (act === 'repeat') ok = clickSel(['.repeatControl']);
        else { ok = false; error = 'Comando não suportado diretamente no player do SoundCloud.'; }
        await new Promise((r) => setTimeout(r, 200));
        return { ok, action: act, ...readSC(), error: ok ? undefined : error };
      }

      if (isDeezer) {
        let ok = true;
        let error = '';
        const readDz = () => {
          const pauseBtn = document.querySelector('#page_player button[aria-label*="Pause" i], #page_player button[aria-label*="Pausar" i], [data-testid="player"] button[aria-label*="Pause" i]');
          const title = document.querySelector('[data-testid="item_title"] a, .player-track-title a')?.textContent?.trim() || document.title;
          const artist = document.querySelector('[data-testid="item_subtitle"] a, .player-track-artist a')?.textContent?.trim() || '';
          return { source: 'deezer', title: title.slice(0, 140), artist: artist.slice(0, 90), playing: Boolean(pauseBtn), url: location.href };
        };
        const before = readDz();
        if (act === 'now_playing') return { ok: true, action: act, ...before };
        else if (act === 'pause') {
          if (before.playing) ok = clickSel(['#page_player button[aria-label*="Pause" i]', '#page_player button[aria-label*="Pausar" i]', '[data-testid="player"] button[aria-label*="Pause" i]']);
        } else if (act === 'resume') {
          if (!before.playing) ok = clickSel(['#page_player button[aria-label*="Play" i]', '#page_player button[aria-label*="Ouvir" i]', '#page_player button[aria-label*="Tocar" i]', '[data-testid="player"] button[aria-label*="Play" i]']);
        } else if (act === 'toggle') {
          ok = clickSel(['#page_player button[aria-label*="Pause" i]', '#page_player button[aria-label*="Play" i]', '#page_player button[aria-label*="Pausar" i]', '#page_player button[aria-label*="Ouvir" i]']);
        } else if (act === 'next') {
          ok = clickSel(['#page_player button[aria-label*="Next" i]', '#page_player button[aria-label*="Próxima" i]', '[data-testid="next_track_button"]']);
        } else if (act === 'prev' || act === 'restart') {
          ok = clickSel(['#page_player button[aria-label*="Previous" i]', '#page_player button[aria-label*="Anterior" i]', '[data-testid="previous_track_button"]']);
        } else {
          ok = false;
          error = 'Comando não suportado diretamente no player do Deezer.';
        }
        await new Promise((r) => setTimeout(r, 220));
        return { ok, action: act, ...readDz(), error: ok ? undefined : error || 'Não consegui controlar o Deezer.' };
      }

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
  } else if (cmd.type === 'youtube_music_play' && cmd.query) {
    await handleYoutubeMusicPlay(cmd);
  } else if (cmd.type === 'spotify_play' && cmd.query) {
    await handleSpotifyPlay(cmd);
  } else if (cmd.type === 'deezer_play' && cmd.query) {
    await handleDeezerPlay(cmd);
  } else if (cmd.type === 'soundcloud_play' && cmd.query) {
    await handleSoundCloudPlay(cmd);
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
