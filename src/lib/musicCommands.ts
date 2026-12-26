import type { MusicControlAction, MusicPlatform, MusicState } from '../types/vortex';

export interface ParsedInstantMusicCommand {
  kind: 'control' | 'play_suggestion' | 'play_direct';
  controlAction?: MusicControlAction;
  query?: string;
  newTab?: boolean;
  platformOverride?: MusicPlatform;
}

export const MUSIC_PLATFORM_LABELS: Record<MusicPlatform, string> = {
  spotify: 'Spotify',
  youtube: 'YouTube',
  youtube_music: 'YouTube Music',
  deezer: 'Deezer',
  soundcloud: 'SoundCloud',
};

export function normMusicText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[!?.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractMusicSuggestionFromText(text: string): string {
  const s = String(text || '');
  if (!s) return '';

  const patterns = [
    /\*\*["“]?([^"*”\n]{3,90})["”]?\s*[—–-]\s*([^*\n]{2,60})\*\*/,
    /["“]([^"”\n]{3,80})["”]\s*(?:[-—–]|de|do|da|by)\s*([A-ZÀ-ÿa-z0-9&.' ]{2,55})/,
    /(?:sugiro|recomendo|escolhi|que tal)\s+\*\*([^*]{3,90})\*\*/i,
    /(?:sugiro|recomendo|escolhi|que tal)\s+["“]([^"”]{3,90})["”]/i,
    /\n\s*1\.\s*\*\*([^*\n]{3,90})\*\*/,
  ];

  for (const rx of patterns) {
    const m = s.match(rx);
    if (m) {
      if (m[2]) {
        return `${m[1].trim()} ${m[2].trim()}`.slice(0, 120);
      }
      return m[1].trim().slice(0, 120);
    }
  }
  return '';
}

export function wantsNewMusicTab(raw: string): boolean {
  const n = normMusicText(raw);
  return /(em outra aba|numa nova aba|em nova aba|abre outra aba|abrir outra aba|outra aba)/.test(n);
}

/**
 * Checks YouTube Music BEFORE YouTube so "YouTube Music" is never confused with "YouTube".
 */
export function detectMusicPlatformOverride(raw: string): MusicPlatform | undefined {
  const n = normMusicText(raw);
  if (/\b(youtube\s*music|yt\s*music)\b/.test(n)) return 'youtube_music';
  if (/\bspotify\b/.test(n)) return 'spotify';
  if (/\bdeezer\b/.test(n)) return 'deezer';
  if (/\bsound\s*cloud\b|\bsoundcloud\b/.test(n)) return 'soundcloud';
  if (/\b(youtube|yt)\b/.test(n)) return 'youtube';
  return undefined;
}

/**
 * Detects when a short user reply is ONLY picking one of the 5 platforms
 * (e.g. after the AI asked "Spotify, YouTube, YouTube Music, Deezer ou SoundCloud?").
 */
export function detectStandalonePlatformReply(raw: string): MusicPlatform | undefined {
  const n = normMusicText(raw)
    .replace(/^(no|na|pelo|pela|use|usa|abre|toca|pode ser|pode usar|quero|vai de|vai no|vai na)\s+/i, '')
    .trim();
  if (/^(youtube\s*music|yt\s*music)$/.test(n)) return 'youtube_music';
  if (/^(spotify|spotify web)$/.test(n)) return 'spotify';
  if (/^deezer$/.test(n)) return 'deezer';
  if (/^(soundcloud|sound cloud)$/.test(n)) return 'soundcloud';
  if (/^(youtube|yt)$/.test(n)) return 'youtube';
  return undefined;
}

/**
 * Detects when user explicitly authorizes switching to another platform after an error.
 */
export function authorizesPlatformSwitch(raw: string): boolean {
  const n = normMusicText(raw);
  if (detectMusicPlatformOverride(n)) return true;
  return /^(sim|pode|pode trocar|autorizo|troca|vai|manda|ok|blz|beleza|tenta outra|toca em outra)\b/.test(n);
}

/**
 * Detects commands that MUST run immediately without calling the LLM,
 * plus references like "essa aí" to the last suggested track.
 */
export function parseInstantMusicCommand(
  rawText: string,
  lastSuggestion?: string
): ParsedInstantMusicCommand | null {
  const n = normMusicText(rawText);
  if (!n || n.length > 90) return null;

  if (n.includes('```') || /\b(codigo|script|powershell|funcao|arquivo|bug|erro)\b/.test(n)) {
    return null;
  }

  // "Essa aí" / "Toca essa" referring to last suggestion
  if (
    lastSuggestion &&
    /^(essa ai|essa mesmo|essa mesma|toca essa|toca essa ai|coloca essa|pode tocar essa|bota essa|poe essa|quero essa|essa)$/.test(
      n
    )
  ) {
    return {
      kind: 'play_suggestion',
      query: lastSuggestion,
      newTab: wantsNewMusicTab(rawText),
      platformOverride: detectMusicPlatformOverride(rawText),
    };
  }

  // "Que música é essa?"
  if (
    /^(que musica e essa|qual musica e essa|qual musica ta tocando|qual musica esta tocando|o que ta tocando|o que esta tocando|nome dessa musica|que som e esse|qual e essa musica|que faixa e essa)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'now_playing' };
  }

  // Pause
  if (
    /^(pausa|pausar|pause|pausa a musica|pausar musica|para a musica|parar a musica|para o som|parar musica|stop music|pausa o som)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'pause' };
  }

  // Resume
  if (
    /^(continua|continuar|retoma|retomar|despausa|despausar|da play|dar play|volta a tocar|continua a musica|toca de novo|play|resume)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'resume' };
  }

  // Next
  if (
    /^(proxima|proxima musica|pula|pular|pula essa|pular musica|passa essa|avanca|avancar|skip|next|proxima faixa)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'next' };
  }

  // Previous
  if (
    /^(anterior|musica anterior|faixa anterior|volta a musica|voltar musica|volta uma|anterior musica|prev|previous)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'prev' };
  }

  // Restart
  if (
    /^(volta do comeco|voltar do comeco|do comeco|do inicio|volta pro inicio|volta para o inicio|recomeca|recomecar|comeca de novo|toca do comeco|voltar do inicio)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'restart' };
  }

  // Repeat
  if (
    /^(repete|repetir|repete essa|repetir musica|loop|em loop|coloca em loop|ativa repeat|modo repetir|deixa em loop)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'repeat' };
  }

  // Mute / Unmute
  if (
    /^(muta|mutar|mute|silencia|silenciar|tira o som|sem som|desmuta|desmutar|unmute|ativa o som|liga o som|volta o som|mutar musica)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'mute' };
  }

  // Volume up
  if (
    /^(aumenta o volume|aumentar volume|aumenta volume|sobe o volume|subir volume|mais alto|aumenta mais|aumenta o som|aumentar o som|volume mais|volume up|volume \+)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'volume_up' };
  }

  // Volume down
  if (
    /^(diminui o volume|diminuir volume|diminui volume|abaixa o volume|abaixar volume|baixa o volume|baixar volume|mais baixo|diminui mais|abaixa o som|diminui o som|volume menos|volume down|volume -)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'volume_down' };
  }

  return null;
}

/**
 * Returns true when the user asks something relative to the current track or wants another track
 * ("outra", "outra música", "uma mais lenta", "uma mais animada", "outra do mesmo artista")
 */
export function isRelativeMusicRequest(rawText: string): boolean {
  const n = normMusicText(rawText);
  if (
    /^(outra|outra musica|outra faixa|toca outra|manda outra|bota outra|poe outra|coloca outra|mais uma|another|another one|otra|otra cancion|une autre|autre)$/.test(
      n
    )
  ) {
    return true;
  }
  return /(mais lenta|mais calma|mais tranquila|mais suave|mais animada|mais agitada|mais rapida|mais forte|mesmo artista|mesma banda|desse artista|dessa banda|desse cantor|dessa cantora|trocar de musica|troca de musica|muda de musica|mudar de musica|outra musica|outra faixa|toca outra|manda outra)/.test(
    n
  );
}

export function isExplicitPlayMusicIntent(rawText: string): boolean {
  const n = normMusicText(rawText);
  if (!n || n.length > 160) return false;
  if (isRelativeMusicRequest(n)) return true;
  return /^(toca|tocar|coloca|colocar|bota|botar|poe|por|play|reproduz|reproduzir|quero ouvir|quero escutar|bota pra tocar|poe pra tocar|toca uma|coloca uma)\b/.test(
    n
  );
}

export function isSimpleActionPrompt(rawText: string): boolean {
  const n = normMusicText(rawText);
  return (
    isRelativeMusicRequest(n) ||
    /^(abre|abrir|toca|tocar|coloca|colocar|bota|botar|poe|por|bloqueia|bloquear|fecha|fechar)\b/.test(
      n
    )
  );
}

export function formatMusicControlReply(
  action: MusicControlAction,
  res: {
    ok: boolean;
    playing?: boolean;
    title?: string;
    artist?: string;
    source?: string;
    volume?: number;
    muted?: boolean;
    repeat?: boolean;
    error?: string;
  },
  fallbackState?: MusicState | null
): string {
  if (!res.ok) {
    return res.error || 'Não consegui controlar a música agora.';
  }

  const title = res.title || fallbackState?.title || '';
  const artist = res.artist || fallbackState?.artist || '';
  const trackLabel = title
    ? artist && !title.toLowerCase().includes(artist.toLowerCase())
      ? `**${title}** — ${artist}`
      : `**${title}**`
    : '';
  const srcKey = (
    res.source && res.source !== 'none' ? res.source : fallbackState?.source
  ) as MusicPlatform | undefined;
  const srcLabel = srcKey && srcKey in MUSIC_PLATFORM_LABELS ? MUSIC_PLATFORM_LABELS[srcKey] : '';

  switch (action) {
    case 'pause':
      return trackLabel ? `Pausado: ${trackLabel}.` : 'Música pausada.';
    case 'resume':
      return res.playing
        ? trackLabel
          ? `Tocando: ${trackLabel}${srcLabel ? ` (${srcLabel})` : ''}.`
          : 'Voltou a tocar.'
        : 'Tentei retomar, mas o player não confirmou que está tocando.';
    case 'toggle':
      return res.playing
        ? trackLabel
          ? `Tocando: ${trackLabel}.`
          : 'Tocando.'
        : trackLabel
          ? `Pausado: ${trackLabel}.`
          : 'Música pausada.';
    case 'next':
      return trackLabel
        ? `Próxima faixa${res.playing ? ' — tocando' : ''}: ${trackLabel}.`
        : 'Pulei para a próxima faixa.';
    case 'prev':
      return trackLabel
        ? `Faixa anterior${res.playing ? ' — tocando' : ''}: ${trackLabel}.`
        : 'Voltei para a faixa anterior.';
    case 'restart':
      return trackLabel ? `Voltou do começo: ${trackLabel}.` : 'Voltou do começo.';
    case 'repeat':
      return res.repeat ? 'Repetir ativado.' : 'Repetir desativado.';
    case 'mute':
      return res.muted ? 'Som mutado.' : 'Som ativado.';
    case 'volume_up':
      return typeof res.volume === 'number'
        ? `Volume aumentado para ${res.volume}%.`
        : 'Volume aumentado.';
    case 'volume_down':
      return typeof res.volume === 'number'
        ? `Volume diminuído para ${res.volume}%.`
        : 'Volume diminuído.';
    case 'now_playing':
      if (!trackLabel) return 'Nenhuma música ativa na aba dedicada agora.';
      return `${res.playing ? 'Tocando' : 'Pausado'}${srcLabel ? ` no ${srcLabel}` : ''}: ${trackLabel}.`;
    default:
      return 'Feito.';
  }
}

export function formatTimingsSummary(timings?: Array<{ step: string; ms: number }>): string[] {
  if (!Array.isArray(timings) || timings.length === 0) return [];
  return timings.map((t) => `${t.step}: ${t.ms}ms`);
}
