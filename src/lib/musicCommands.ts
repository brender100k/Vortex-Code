import type { MusicControlAction, MusicState } from '../types/vortex';

export interface ParsedInstantMusicCommand {
  kind: 'control' | 'play_suggestion' | 'play_direct';
  controlAction?: MusicControlAction;
  query?: string;
  newTab?: boolean;
  platformOverride?: 'spotify' | 'youtube';
}

function normText(raw: string): string {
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

  // Look for quoted or bolded song/artist suggestions (e.g. **"Evidências" - Chitãozinho e Xororó**)
  const patterns = [
    /\*\*["“]?([^"*”\n]{3,90})["”]?\s*[—–-]\s*([^*\n]{2,60})\*\*/,
    /["“]([^"”\n]{3,80})["”]\s*(?:[-—–]|de|do|da|by)\s*([A-ZÀ-ÿa-z0-9&.' ]{2,55})/,
    /(?:sugiro|recomendo|que tal)\s+\*\*([^*]{3,90})\*\*/i,
    /(?:sugiro|recomendo|que tal)\s+["“]([^"”]{3,90})["”]/i,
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
  const n = normText(raw);
  return /(em outra aba|numa nova aba|em nova aba|abre outra aba|abrir outra aba|outra aba)/.test(n);
}

export function detectMusicPlatformOverride(raw: string): 'spotify' | 'youtube' | undefined {
  const n = normText(raw);
  if (/\byoutube\b/.test(n)) return 'youtube';
  if (/\bspotify\b/.test(n)) return 'spotify';
  return undefined;
}

/**
 * Detects commands that MUST run immediately without calling the LLM (#32),
 * plus references like "essa aí" to the last suggested track (#23).
 */
export function parseInstantMusicCommand(
  rawText: string,
  lastSuggestion?: string
): ParsedInstantMusicCommand | null {
  const n = normText(rawText);
  if (!n || n.length > 90) return null;

  // Never hijack multi-sentence coding/technical prompts
  if (n.includes('```') || /\b(codigo|script|powershell|funcao|arquivo|bug|erro)\b/.test(n)) {
    return null;
  }

  // "Essa aí" / "Toca essa" referring to last suggestion (#23)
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

  // "Que música é essa?" (#21)
  if (
    /^(que musica e essa|qual musica e essa|qual musica ta tocando|qual musica esta tocando|o que ta tocando|o que esta tocando|nome dessa musica|que som e esse|qual e essa musica|que faixa e essa)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'now_playing' };
  }

  // Pause (#8)
  if (
    /^(pausa|pausar|pause|pausa a musica|pausar musica|para a musica|parar a musica|para o som|parar musica|stop music|pausa o som)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'pause' };
  }

  // Resume (#9)
  if (
    /^(continua|continuar|retoma|retomar|despausa|despausar|da play|dar play|volta a tocar|continua a musica|toca de novo|play|resume)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'resume' };
  }

  // Next (#10)
  if (
    /^(proxima|proxima musica|pula|pular|pula essa|pular musica|passa essa|avanca|avancar|skip|next|proxima faixa)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'next' };
  }

  // Previous (#11)
  if (
    /^(anterior|musica anterior|faixa anterior|volta a musica|voltar musica|volta uma|anterior musica|prev|previous)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'prev' };
  }

  // Restart (#20)
  if (
    /^(volta do comeco|voltar do comeco|do comeco|do inicio|volta pro inicio|volta para o inicio|recomeca|recomecar|comeca de novo|toca do comeco|voltar do inicio)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'restart' };
  }

  // Repeat (#19)
  if (
    /^(repete|repetir|repete essa|repetir musica|loop|em loop|coloca em loop|ativa repeat|modo repetir|deixa em loop)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'repeat' };
  }

  // Mute / Unmute (#18)
  if (
    /^(muta|mutar|mute|silencia|silenciar|tira o som|sem som|desmuta|desmutar|unmute|ativa o som|liga o som|volta o som|mutar musica)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'mute' };
  }

  // Volume up (#16)
  if (
    /^(aumenta o volume|aumentar volume|aumenta volume|sobe o volume|subir volume|mais alto|aumenta mais|aumenta o som|aumentar o som|volume mais|volume up|volume \+)$/.test(
      n
    )
  ) {
    return { kind: 'control', controlAction: 'volume_up' };
  }

  // Volume down (#17)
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
 * Returns true when the user asks something relative to the current track
 * ("uma mais lenta", "uma mais animada", "outra do mesmo artista", "trocar de música")
 * so we inject the remembered MusicState and pick Flash Lite for a single fast call.
 */
export function isRelativeMusicRequest(rawText: string): boolean {
  const n = normText(rawText);
  return /(mais lenta|mais calma|mais tranquila|mais suave|mais animada|mais agitada|mais rapida|mais forte|mesmo artista|mesma banda|desse artista|dessa banda|desse cantor|dessa cantora|trocar de musica|troca de musica|muda de musica|mudar de musica|outra musica|outra faixa|toca outra)/.test(
    n
  );
}

export function isSimpleActionPrompt(rawText: string): boolean {
  const n = normText(rawText);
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
  const trackLabel = title ? (artist && !title.toLowerCase().includes(artist.toLowerCase()) ? `**${title}** — ${artist}` : `**${title}**`) : '';
  const srcLabel = res.source === 'spotify' ? 'Spotify Web' : res.source === 'youtube' ? 'YouTube' : '';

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
