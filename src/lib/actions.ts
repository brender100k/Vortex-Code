import {
  EXTENSION_VERSION,
  type MusicControlAction,
  type MusicPlatform,
  type MusicTimingStep,
  type VortexAction,
} from '../types/vortex';
import { formatMusicControlReply, MUSIC_PLATFORM_LABELS } from './musicCommands';

export interface ActionExecutionResult {
  ok: boolean;
  summary: string;
  dataUrl?: string;
  source?: MusicPlatform | 'none';
  fallbackFrom?: MusicPlatform;
  spotifyReason?: string;
  canAskSwitch?: boolean;
  requiresPremium?: boolean;
  noActiveDevice?: boolean;
  via?: 'extension' | 'spotify_api';
  title?: string;
  artist?: string;
  playing?: boolean;
  timings?: MusicTimingStep[];
  isMusicAction?: boolean;
}

// Persistent Live Screen Sharing session (when floating camera is green!)
let liveStream: MediaStream | null = null;
let liveVideo: HTMLVideoElement | null = null;

export function isLiveScreenActive(): boolean {
  return Boolean(liveStream && liveStream.active);
}

export async function startLiveScreenShare(
  onEnded?: () => void
): Promise<{ ok: boolean; error?: string }> {
  if (window.vortexDesktop?.isDesktop) {
    try {
      const check = await window.vortexDesktop.captureScreen();
      if (!check.ok) {
        return { ok: false, error: check.error || 'Permissão para capturar a tela inteira do Windows negada.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Não foi possível acessar a tela inteira do Windows.' };
    }
  }

  stopLiveScreenShare();

  try {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      return { ok: false, error: 'Compartilhamento de tela ao vivo não suportado neste navegador.' };
    }
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'monitor' } as MediaTrackConstraints,
      audio: false,
    });
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    await new Promise((r) => setTimeout(r, 120));

    stream.getVideoTracks().forEach((track) => {
      track.addEventListener('ended', () => {
        stopLiveScreenShare();
        onEnded?.();
      });
    });

    liveStream = stream;
    liveVideo = video;
    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'NotAllowedError'
        ? 'Compartilhamento ao vivo cancelado pelo senhor.'
        : 'Não foi possível iniciar a tela ao vivo.';
    return { ok: false, error: msg };
  }
}

export function stopLiveScreenShare() {
  if (liveStream) {
    liveStream.getTracks().forEach((t) => t.stop());
    liveStream = null;
  }
  if (liveVideo) {
    liveVideo.srcObject = null;
    liveVideo = null;
  }
}

export async function grabLiveScreenFrame(): Promise<{ ok: boolean; dataUrl?: string; base64?: string }> {
  if (window.vortexDesktop?.isDesktop) {
    const res = await window.vortexDesktop.captureScreen();
    if (res.ok && res.dataUrl) {
      return { ok: true, dataUrl: res.dataUrl, base64: res.dataUrl.split(',')[1] || '' };
    }
    return { ok: false };
  }

  if (!liveVideo || !liveStream || !liveStream.active) {
    return { ok: false };
  }

  try {
    const canvas = document.createElement('canvas');
    const maxWidth = 1280;
    const vw = liveVideo.videoWidth || 1280;
    const vh = liveVideo.videoHeight || 720;
    const scale = vw > maxWidth ? maxWidth / vw : 1;
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false };
    ctx.drawImage(liveVideo, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    return { ok: true, dataUrl, base64: dataUrl.split(',')[1] || '' };
  } catch {
    return { ok: false };
  }
}

export async function captureScreenImage(): Promise<{
  ok: boolean;
  dataUrl?: string;
  error?: string;
}> {
  if (isLiveScreenActive() || window.vortexDesktop?.isDesktop) {
    const frame = await grabLiveScreenFrame();
    if (frame.ok && frame.dataUrl) {
      return { ok: true, dataUrl: frame.dataUrl };
    }
  }

  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      return { ok: false, error: 'Captura de tela não suportada neste navegador.' };
    }
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    await new Promise((r) => setTimeout(r, 120));

    const canvas = document.createElement('canvas');
    const maxWidth = 1280;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      stream.getTracks().forEach((t) => t.stop());
      return { ok: false, error: 'Falha ao processar imagem.' };
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stream.getTracks().forEach((t) => t.stop());
    return { ok: true, dataUrl: canvas.toDataURL('image/jpeg', 0.85) };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'NotAllowedError'
        ? 'Captura de tela cancelada pelo senhor.'
        : 'Não foi possível capturar a tela agora.';
    return { ok: false, error: msg };
  }
}

export async function executeVortexAction(
  action: VortexAction,
  options?: { excludeTracks?: string[]; preferredPlatform?: MusicPlatform | 'ask'; activePlatform?: MusicPlatform | null }
): Promise<ActionExecutionResult> {
  const desktop = window.vortexDesktop;

  const openUrl = async (url: string) => {
    const safeUrl = /^(https?|spotify):\/\//i.test(url) || url.startsWith('spotify:') ? url : `https://${url}`;
    if (desktop?.isDesktop) {
      await desktop.openExternal(safeUrl);
      return;
    }
    const a = document.createElement('a');
    a.href = safeUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  if (action.type === 'open_app') {
    if (desktop?.isDesktop && desktop.openApp) {
      const res = await desktop.openApp(action.payload);
      return res.ok
        ? { ok: true, summary: `Abri o aplicativo "${action.payload}", senhor.` }
        : { ok: false, summary: res.error || `Não consegui abrir "${action.payload}".` };
    }
    return {
      ok: false,
      summary: `Ação desktop indisponível no navegador. Abra o Vortex Code instalado no Windows (.exe) para abrir "${action.payload}", senhor.`,
    };
  }

  if (action.type === 'lock_screen') {
    if (desktop?.isDesktop && desktop.systemPower) {
      const res = await desktop.systemPower('lock');
      return res.ok
        ? { ok: true, summary: 'Tela do Windows bloqueada, senhor.' }
        : { ok: false, summary: res.error || 'Não consegui bloquear a tela.' };
    }
    return {
      ok: false,
      summary: 'Bloquear a tela funciona somente no aplicativo desktop Vortex Code para Windows (.exe), senhor.',
    };
  }

  if (action.type === 'shutdown' || action.type === 'restart') {
    const label = action.type === 'shutdown' ? 'Desligar o computador' : 'Reiniciar o computador';
    if (desktop?.isDesktop && desktop.systemPower) {
      const res = await desktop.systemPower(action.type);
      return res.ok
        ? { ok: true, summary: `${label} iniciado, senhor.` }
        : { ok: false, summary: res.error || `Não consegui ${label.toLowerCase()}.` };
    }
    return {
      ok: false,
      summary: `${label} funciona somente no aplicativo desktop Vortex Code para Windows (.exe), senhor.`,
    };
  }

  if (action.type === 'close_app') {
    if (desktop?.isDesktop && desktop.closeApp) {
      const res = await desktop.closeApp(action.payload);
      return res.ok
        ? { ok: true, summary: `Fechei "${action.payload}", senhor.` }
        : { ok: false, summary: res.error || `Não consegui fechar "${action.payload}".` };
    }
    return {
      ok: false,
      summary: `Fechar aplicativos funciona somente no aplicativo desktop Vortex Code para Windows (.exe), senhor.`,
    };
  }

  if (action.type === 'open_url') {
    await openUrl(action.payload);
    return { ok: true, summary: `Abri ${action.payload} conforme solicitado, senhor.` };
  }

  if (action.type === 'music_control') {
    if (desktop?.isDesktop && desktop.musicControl) {
      const ctrlAction = String(action.payload || 'toggle').trim() as MusicControlAction;
      const res = await desktop.musicControl(ctrlAction);
      return {
        ok: res.ok,
        source: res.source || 'none',
        title: res.title,
        artist: res.artist,
        playing: res.playing,
        timings: res.timings,
        isMusicAction: true,
        summary: formatMusicControlReply(ctrlAction, res),
      };
    }
    return {
      ok: false,
      source: 'none',
      isMusicAction: true,
      summary: `Controles de música funcionam no Vortex Code desktop com a extensão v${EXTENSION_VERSION}.`,
    };
  }

  const buildPlatformSearchUrl = (platform: MusicPlatform, query: string): string => {
    if (/^https?:\/\//i.test(query)) return query;
    const enc = encodeURIComponent(query);
    if (platform === 'spotify') return `https://open.spotify.com/search/${enc}`;
    if (platform === 'youtube_music') return `https://music.youtube.com/search?q=${enc}`;
    if (platform === 'deezer') return `https://www.deezer.com/search/${enc}`;
    if (platform === 'soundcloud') return `https://soundcloud.com/search?q=${enc}`;
    return `https://www.youtube.com/results?search_query=${enc}`;
  };

  const playOnPlatform = async (
    platform: MusicPlatform,
    query: string
  ): Promise<ActionExecutionResult> => {
    const labelPlat = MUSIC_PLATFORM_LABELS[platform] || platform;
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) {
      return {
        ok: false,
        source: 'none',
        isMusicAction: true,
        summary: 'Diga o nome da música ou artista, senhor.',
      };
    }

    if (desktop?.isDesktop && desktop.playMusic) {
      const res = await desktop.playMusic({
        platform,
        query: cleanQuery,
        excludeTracks: options?.excludeTracks,
      });
      if (res.ok && res.confirmed) {
        const title = res.title || cleanQuery;
        const viaNote = res.via === 'spotify_api' ? ' (via API oficial)' : '';
        return {
          ok: true,
          source: platform,
          via: res.via,
          title,
          artist: res.artist,
          playing: true,
          timings: res.timings,
          isMusicAction: true,
          summary: `Tocando **${title}**${res.artist ? ` — ${res.artist}` : ''} no ${labelPlat}${viaNote}.`,
        };
      }
      return {
        ok: false,
        source: 'none',
        playing: false,
        canAskSwitch: Boolean(res.canAskSwitch ?? true),
        requiresPremium: Boolean(res.requiresPremium),
        noActiveDevice: Boolean(res.noActiveDevice),
        timings: res.timings,
        isMusicAction: true,
        summary:
          res.error ||
          `Não consegui confirmar "${cleanQuery}" no ${labelPlat}. Confira se a extensão v${EXTENSION_VERSION} está conectada.`,
      };
    }

    await openUrl(buildPlatformSearchUrl(platform, cleanQuery));
    return {
      ok: false,
      source: 'none',
      isMusicAction: true,
      summary: `Abri "${cleanQuery}" no ${labelPlat}. Para dar play e confirmar, use o app desktop com a extensão v${EXTENSION_VERSION}.`,
    };
  };

  if (action.type === 'play_music') {
    let query = String(action.payload || '').trim();
    let parsedPlat: MusicPlatform | null = null;
    try {
      const parsed = JSON.parse(query) as { query?: string; platform?: string };
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.query === 'string') query = parsed.query.trim();
        const rp = String(parsed.platform || '').trim();
        if (
          rp === 'spotify' ||
          rp === 'youtube' ||
          rp === 'youtube_music' ||
          rp === 'deezer' ||
          rp === 'soundcloud'
        ) {
          parsedPlat = rp;
        }
      }
    } catch {
      // plain query string
    }
    const targetPlat =
      parsedPlat ||
      (options?.activePlatform ?? null) ||
      (options?.preferredPlatform && options.preferredPlatform !== 'ask'
        ? options.preferredPlatform
        : null);
    if (!targetPlat) {
      return {
        ok: false,
        source: 'none',
        isMusicAction: true,
        summary:
          'Em qual plataforma deseja ouvir: Spotify, YouTube, YouTube Music, Deezer ou SoundCloud?',
      };
    }
    return playOnPlatform(targetPlat, query);
  }

  if (action.type === 'youtube_play') {
    return playOnPlatform('youtube', action.payload);
  }
  if (action.type === 'spotify_play') {
    return playOnPlatform('spotify', action.payload);
  }
  if (action.type === 'youtube_music_play') {
    return playOnPlatform('youtube_music', action.payload);
  }
  if (action.type === 'deezer_play') {
    return playOnPlatform('deezer', action.payload);
  }
  if (action.type === 'soundcloud_play') {
    return playOnPlatform('soundcloud', action.payload);
  }

  if (action.type === 'run_command' || action.type === 'powershell') {
    if (desktop?.isDesktop) {
      const res = await desktop.runPowerShell(action.payload);
      if (!res.ok) {
        return { ok: false, summary: `PowerShell retornou erro: ${res.error || res.output || 'falha.'}` };
      }
      return {
        ok: true,
        summary: res.output
          ? `Comando executado no PowerShell, senhor.\n\n\`\`\`text\n${res.output.slice(0, 3000)}\n\`\`\``
          : 'Comando executado no PowerShell sem saída de texto, senhor.',
      };
    }

    return {
      ok: false,
      summary: 'Comandos PowerShell rodam somente no aplicativo desktop Vortex Code para Windows (.exe), senhor.',
    };
  }

  if (action.type === 'system_power') {
    const rawMode = String(action.payload || '').toLowerCase();
    const mode: 'shutdown' | 'restart' | 'sleep' | 'lock' =
      rawMode.includes('lock') || rawMode.includes('bloq')
        ? 'lock'
        : rawMode.includes('restart') || rawMode.includes('reinici')
          ? 'restart'
          : rawMode.includes('sleep') || rawMode.includes('suspend') || rawMode.includes('dorm')
            ? 'sleep'
            : 'shutdown';
    const labelMap: Record<typeof mode, string> = {
      lock: 'bloquear a tela',
      restart: 'reiniciar o PC',
      sleep: 'suspender o PC',
      shutdown: 'desligar o PC',
    };
    if (desktop?.isDesktop) {
      const res = await desktop.systemPower(mode);
      return res.ok
        ? { ok: true, summary: `Comando para ${labelMap[mode]} executado, senhor.` }
        : { ok: false, summary: res.error || `Falha ao ${labelMap[mode]}.` };
    }
    return {
      ok: true,
      summary: `Autorizado, senhor. No aplicativo Windows (.exe), vou ${labelMap[mode]} automaticamente.`,
    };
  }

  if (action.type === 'browser_control') {
    if (desktop?.isDesktop) {
      let parsed: Record<string, unknown> = { type: 'media_toggle' };
      try {
        parsed = JSON.parse(action.payload) as Record<string, unknown>;
      } catch {
        parsed = { type: 'open_url', url: action.payload };
      }
      const res = await desktop.sendBrowserCommand(parsed);
      return {
        ok: res.ok,
        summary: res.ok
          ? 'Comando enviado para a extensão do navegador, senhor.'
          : res.message || 'Extensão não conectada ao Vortex Code desktop.',
      };
    }
    return {
      ok: true,
      summary: `Instale ou recarregue a extensão v${EXTENSION_VERSION} no Opera GX, Chrome, Edge ou Brave e abra o Vortex Code desktop.`,
    };
  }

  if (action.type === 'screenshot') {
    const cap = await captureScreenImage();
    return cap.ok
      ? { ok: true, summary: 'Tela capturada com sucesso, senhor.', dataUrl: cap.dataUrl }
      : { ok: false, summary: cap.error || 'Falha ao capturar tela.' };
  }

  if (action.type === 'screen_control') {
    if (desktop?.isDesktop && desktop.screenControl) {
      let params: {
        op: 'click' | 'double_click' | 'right_click' | 'move' | 'type' | 'key' | 'hotkey' | 'scroll';
        x?: number;
        y?: number;
        coordSpace?: 'norm1000' | 'px';
        text?: string;
        key?: string;
        pressEnter?: boolean;
        direction?: 'up' | 'down';
        amount?: number;
        target?: string;
      } = { op: 'click' };
      try {
        const parsed = JSON.parse(String(action.payload || '{}')) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          params = {
            op: (String(parsed.op || 'click') as typeof params.op),
            ...(typeof parsed.x === 'number' ? { x: parsed.x } : {}),
            ...(typeof parsed.y === 'number' ? { y: parsed.y } : {}),
            ...(typeof parsed.text === 'string' ? { text: parsed.text } : {}),
            ...(typeof parsed.key === 'string' ? { key: parsed.key } : {}),
            ...(typeof parsed.pressEnter === 'boolean' ? { pressEnter: parsed.pressEnter } : {}),
            ...(parsed.direction === 'up' || parsed.direction === 'down' ? { direction: parsed.direction } : {}),
            ...(typeof parsed.amount === 'number' ? { amount: parsed.amount } : {}),
            ...(typeof parsed.target === 'string' ? { target: parsed.target } : {}),
          };
        }
      } catch {
        // ignore invalid payload json
      }
      const res = await desktop.screenControl(params);
      return {
        ok: res.ok,
        summary: res.ok
          ? res.summary || `Ação na tela executada (${action.title}).`
          : res.error || 'Não consegui clicar ou digitar nessa posição da tela.',
        dataUrl: res.dataUrl,
      };
    }
    return {
      ok: false,
      summary: 'Clicar e digitar na tela funciona apenas no aplicativo desktop Vortex Code para Windows (.exe), senhor.',
    };
  }

  return { ok: false, summary: 'Tipo de ação desconhecido.' };
}
