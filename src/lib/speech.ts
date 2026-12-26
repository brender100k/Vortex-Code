import type { VoiceProviderId } from '../types/vortex';
import { detectTextLanguage, getSavedLanguage, getSpeechLocale } from './i18n';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function createSpeechRecognizer(handlers: {
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (msg: string) => void;
  onEnd?: () => void;
  continuous?: boolean;
  language?: string;
}): SpeechRecognitionLike | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  const rec = new Ctor();
  rec.lang = handlers.language || getSpeechLocale(getSavedLanguage());
  rec.continuous = handlers.continuous ?? true;
  rec.interimResults = true;

  rec.onresult = (event: SpeechRecognitionEventLike) => {
    let combined = '';
    let lastChunkFinal = false;
    const total = event.results.length;
    for (let i = 0; i < total; i++) {
      const res = event.results[i];
      if (res && res[0]) {
        combined += (combined ? ' ' : '') + res[0].transcript.trim();
        if (i === total - 1 && res.isFinal) {
          lastChunkFinal = true;
        }
      }
    }
    const clean = combined.replace(/\s+/g, ' ').trim();
    if (clean) {
      handlers.onTranscript(clean, lastChunkFinal);
    }
  };

  rec.onerror = (event) => {
    const code = event?.error || 'erro';
    if (code === 'no-speech' || code === 'aborted') return;
    const messages: Record<string, string> = {
      'not-allowed': 'Permissão de microfone negada no navegador.',
      'audio-capture': 'Nenhum microfone detectado neste dispositivo.',
      network: 'Erro de rede no reconhecimento de voz.',
    };
    handlers.onError?.(messages[code] || `Erro de voz: ${code}`);
  };

  rec.onend = () => {
    handlers.onEnd?.();
  };

  return rec;
}

export interface RecordedAudioSession {
  stop: () => Promise<{ blob: Blob; mimeType: string } | null>;
  cancel: () => void;
  stream: MediaStream;
}

export function isDesktopElectron(): boolean {
  return typeof window !== 'undefined' && Boolean(window.vortexDesktop?.isDesktop);
}

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const t of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(t)) return t;
    } catch {
      // ignore
    }
  }
  return '';
}

export async function startAudioRecording(options?: {
  onError?: (msg: string) => void;
  onAudioLevel?: (level: number) => void;
  onTrackEnded?: (reason: string) => void;
}): Promise<RecordedAudioSession | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    options?.onError?.('Microfone indisponível neste dispositivo.');
    return null;
  }
  if (typeof MediaRecorder === 'undefined') {
    options?.onError?.('Gravação de áudio não suportada neste ambiente.');
    return null;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
  } catch {
    options?.onError?.('Permissão de microfone negada no Windows ou no app.');
    return null;
  }

  const mimeType = pickSupportedAudioMimeType();
  const chunks: Blob[] = [];
  let recorder: MediaRecorder;
  try {
    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  } catch {
    stream.getTracks().forEach((t) => t.stop());
    options?.onError?.('Não foi possível iniciar a gravação do microfone.');
    return null;
  }

  const effectiveMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];

  recorder.ondataavailable = (evt) => {
    if (evt.data && evt.data.size > 0) chunks.push(evt.data);
  };

  let cancelled = false;
  let stopped = false;
  let levelTimer: number | null = null;
  let levelCtx: AudioContext | null = null;

  if (options?.onAudioLevel) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        levelCtx = new AudioCtx();
        const src = levelCtx.createMediaStreamSource(stream);
        const analyser = levelCtx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        levelTimer = window.setInterval(() => {
          if (stopped || cancelled) return;
          analyser.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sumSq += v * v;
          }
          const rms = Math.sqrt(sumSq / data.length);
          const normalized = Math.min(1, Math.max(0, rms * 3.8));
          options.onAudioLevel?.(normalized);
        }, 55);
      }
    } catch {
      // ignore analyser fallback
    }
  }

  const audioTrack = stream.getAudioTracks()[0] || null;
  const handleTrackDrop = () => {
    if (stopped || cancelled) return;
    stopped = true;
    stopTracks();
    options?.onTrackEnded?.('Microfone desconectado.');
  };
  const handleDeviceChange = () => {
    if (stopped || cancelled) return;
    if (!audioTrack || audioTrack.readyState === 'ended') {
      handleTrackDrop();
    }
  };
  if (audioTrack) {
    audioTrack.addEventListener('ended', handleTrackDrop);
  }
  if (typeof navigator !== 'undefined' && navigator.mediaDevices?.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
  }

  const stopTracks = () => {
    if (audioTrack) {
      audioTrack.removeEventListener('ended', handleTrackDrop);
    }
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.removeEventListener) {
      navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
    }
    if (levelTimer !== null) {
      window.clearInterval(levelTimer);
      levelTimer = null;
    }
    if (levelCtx) {
      levelCtx.close().catch(() => {});
      levelCtx = null;
    }
    options?.onAudioLevel?.(0);
    stream.getTracks().forEach((t) => t.stop());
  };

  recorder.start(250);

  return {
    stream,
    stop: () =>
      new Promise((resolve) => {
        if (stopped || cancelled) {
          stopTracks();
          resolve(null);
          return;
        }
        stopped = true;
        recorder.onstop = () => {
          stopTracks();
          if (cancelled || chunks.length === 0) {
            resolve(null);
            return;
          }
          resolve({ blob: new Blob(chunks, { type: effectiveMime }), mimeType: effectiveMime });
        };
        try {
          recorder.stop();
        } catch {
          stopTracks();
          resolve(null);
        }
      }),
    cancel: () => {
      cancelled = true;
      stopped = true;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      stopTracks();
    },
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx !== -1 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler o áudio gravado.'));
    reader.readAsDataURL(blob);
  });
}

export async function transcribeAudioBlob(options: {
  blob: Blob;
  mimeType: string;
  groqApiKey?: string;
  geminiApiKey?: string;
  preferredProvider?: 'groq' | 'gemini';
  language?: string;
}): Promise<{ ok: boolean; text?: string; provider?: string; model?: string; error?: string }> {
  try {
    const audioBase64 = await blobToBase64(options.blob);
    const res = await fetch('/api/stt/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioBase64,
        mimeType: options.mimeType,
        groqApiKey: options.groqApiKey || '',
        geminiApiKey: options.geminiApiKey || '',
        preferredProvider: options.preferredProvider || '',
        language: options.language || 'auto',
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      text?: string;
      provider?: string;
      model?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || `Falha na transcrição (HTTP ${res.status}).` };
    }
    return {
      ok: true,
      text: data.text || '',
      provider: data.provider,
      model: data.model,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro ao enviar áudio para transcrição.' };
  }
}

/**
 * Strips markdown, code blocks, URLs, emojis, and spoken punctuation/symbols
 * so TTS engines read ONLY natural spoken Portuguese words.
 */
export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/<vortex_action\b[\s\S]*?(?:<\/vortex_action>|<\|(?:end|eot_id|im_end|start|assistant|begin_of_text)\|>|<\/s>|$)/gi, ' ')
    .replace(/<\/vortex_action>/gi, ' ')
    .replace(/<vortex_file\b[\s\S]*?(?:<\/vortex_file>|$)/gi, ' ')
    .replace(/<\/vortex_file>/gi, ' ')
    .replace(/<\|(?:end|eot_id|im_end|start|assistant|begin_of_text)\|>/gi, ' ')
    .replace(/<\/s>/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' Enviei o código no chat, senhor. ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1 ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1 ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/www\.\S+/gi, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s*&\s*/g, ' e ')
    .replace(/[*_#~>|\\/@$^+=]+/g, ' ')
    .replace(/[•·▪▸►→←↑↓✓✔✕✖✗]+/g, ' ')
    .replace(/[(){}[\]<>""''“”‘’«»]/g, ' ')
    .replace(/(^|\s)[-–—]+(\s|$)/g, ' ')
    .replace(/\.{2,}/g, ', ')
    .replace(/[:;!?—–]+/g, ', ')
    .replace(/,\s*,+/g, ', ')
    .replace(/\s*\n+\s*/g, ', ')
    .replace(/\.+/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/^[,\s]+|[,\s]+$/g, '')
    .slice(0, 1200);
}

let activeAudioEl: HTMLAudioElement | null = null;
let activeBlobUrl: string | null = null;
let levelRafId: number | null = null;
let activeAudioCtx: AudioContext | null = null;
let synthPulseTimer: number | null = null;
let activeAbortController: AbortController | null = null;
let speechToken = 0;

/**
 * Unlocks audio output on user gesture (clicking "Ligar" or "Ouvir")
 * so async TTS playback after API responses is never blocked by autoplay rules.
 */
export function unlockAudioOutput() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(0);
      osc.stop(0.01);
      ctx.resume().catch(() => {});
      window.setTimeout(() => ctx.close().catch(() => {}), 80);
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  } catch {
    // ignore
  }
}

export function stopSpeaking() {
  speechToken += 1;
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // ignore
    }
    activeAbortController = null;
  }
  if (levelRafId !== null) {
    cancelAnimationFrame(levelRafId);
    levelRafId = null;
  }
  if (synthPulseTimer !== null) {
    window.clearInterval(synthPulseTimer);
    synthPulseTimer = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (activeBlobUrl) {
    try {
      URL.revokeObjectURL(activeBlobUrl);
    } catch {
      // ignore
    }
    activeBlobUrl = null;
  }
  if (activeAudioCtx) {
    activeAudioCtx.close().catch(() => {});
    activeAudioCtx = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/wav' });
}

export function speakWithBrowser(
  text: string,
  onAudioLevel?: (level: number) => void,
  token?: number,
  preferredLang?: string
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve(false);
      return;
    }
    const clean = cleanTextForSpeech(text);
    if (!clean) {
      resolve(false);
      return;
    }
    if (token !== undefined && token !== speechToken) {
      resolve(true);
      return;
    }

    const detectedLang = preferredLang || detectTextLanguage(clean, getSavedLanguage());
    const shortLang = detectedLang.slice(0, 2).toLowerCase();

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = detectedLang;
    utter.rate = 1.06;
    const voices = window.speechSynthesis.getVoices();
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === detectedLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(shortLang));
    if (matchedVoice) utter.voice = matchedVoice;

    if (onAudioLevel) {
      let step = 0;
      synthPulseTimer = window.setInterval(() => {
        if (token !== undefined && token !== speechToken) return;
        step += 0.45;
        const level = 0.25 + Math.abs(Math.sin(step)) * 0.45 + Math.abs(Math.cos(step * 1.7)) * 0.25;
        onAudioLevel(Math.min(1, level));
      }, 65);
    }

    let finished = false;
    const done = (ok: boolean) => {
      if (finished) return;
      finished = true;
      if (synthPulseTimer !== null) {
        window.clearInterval(synthPulseTimer);
        synthPulseTimer = null;
      }
      onAudioLevel?.(0);
      resolve(ok);
    };
    utter.onend = () => done(true);
    utter.onerror = () => done(false);
    try {
      window.speechSynthesis.speak(utter);
    } catch {
      done(false);
    }
  });
}

export async function speakText(options: {
  text: string;
  provider: VoiceProviderId;
  apiKey?: string;
  voiceId?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: string) => void;
  onVoiceFallbackToText?: (reason: string) => void;
  onAudioLevel?: (level: number) => void;
  language?: string;
}): Promise<{ spoken: boolean; error?: string }> {
  stopSpeaking();
  const myToken = speechToken;
  const {
    text,
    provider,
    apiKey,
    voiceId,
    onStart,
    onEnd,
    onError,
    onVoiceFallbackToText,
    onAudioLevel,
    language,
  } = options;

  const clean = cleanTextForSpeech(text);
  if (!clean) {
    onEnd?.();
    return { spoken: false };
  }

  const effectiveLang = language || detectTextLanguage(clean, getSavedLanguage());

  onStart?.();

  if (provider === 'browser') {
    const ok = await speakWithBrowser(clean, onAudioLevel, myToken, effectiveLang);
    if (!ok && myToken === speechToken) {
      const msg = 'Voz local indisponível; resposta exibida em texto.';
      onVoiceFallbackToText?.(msg);
      onEnd?.();
      return { spoken: false, error: msg };
    }
    if (myToken === speechToken) onEnd?.();
    return { spoken: ok };
  }

  const controller = new AbortController();
  activeAbortController = controller;
  const timeoutId = window.setTimeout(() => controller.abort(), 14000);

  try {
    const res = await fetch('/api/tts/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        provider,
        apiKey: apiKey || '',
        voiceId: voiceId || '',
        text: clean,
        language: effectiveLang,
      }),
    });
    window.clearTimeout(timeoutId);

    if (myToken !== speechToken) return { spoken: false };

    const data = (await res.json()) as {
      ok?: boolean;
      mimeType?: string;
      audioBase64?: string;
      error?: string;
    };

    if (!res.ok || !data.ok || !data.audioBase64) {
      const errMsg = data.error || 'Falha na voz da API; respondendo em texto.';
      onError?.(errMsg);
      const browserOk = await speakWithBrowser(clean, onAudioLevel, myToken, effectiveLang);
      if (!browserOk && myToken === speechToken) {
        onVoiceFallbackToText?.(errMsg);
      }
      if (myToken === speechToken) onEnd?.();
      return { spoken: browserOk, error: errMsg };
    }

    const blob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
    const blobUrl = URL.createObjectURL(blob);
    activeBlobUrl = blobUrl;

    const playedOk = await new Promise<boolean>((resolve) => {
      if (myToken !== speechToken) {
        resolve(true);
        return;
      }

      const audio = new Audio(blobUrl);
      audio.preload = 'auto';
      audio.volume = 1;
      activeAudioEl = audio;

      let settled = false;
      const cleanup = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (levelRafId !== null) {
          cancelAnimationFrame(levelRafId);
          levelRafId = null;
        }
        if (synthPulseTimer !== null) {
          window.clearInterval(synthPulseTimer);
          synthPulseTimer = null;
        }
        if (activeAudioCtx) {
          activeAudioCtx.close().catch(() => {});
          activeAudioCtx = null;
        }
        onAudioLevel?.(0);
        if (activeAudioEl === audio) activeAudioEl = null;
        if (activeBlobUrl === blobUrl) {
          URL.revokeObjectURL(blobUrl);
          activeBlobUrl = null;
        }
        resolve(ok);
      };

      audio.onended = () => cleanup(true);
      audio.onerror = () => cleanup(false);

      const startVisualPulse = () => {
        if (!onAudioLevel || synthPulseTimer !== null) return;
        let step = 0;
        synthPulseTimer = window.setInterval(() => {
          if (myToken !== speechToken) return;
          step += 0.42;
          const level = 0.28 + Math.abs(Math.sin(step)) * 0.42 + Math.abs(Math.cos(step * 1.5)) * 0.22;
          onAudioLevel(Math.min(1, level));
        }, 65);
      };

      audio
        .play()
        .then(() => {
          if (!onAudioLevel || myToken !== speechToken) return;
          try {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) {
              startVisualPulse();
              return;
            }
            const ctx = new AudioCtx();
            ctx
              .resume()
              .then(() => {
                if (myToken !== speechToken || ctx.state !== 'running' || activeAudioEl !== audio) {
                  ctx.close().catch(() => {});
                  startVisualPulse();
                  return;
                }
                try {
                  activeAudioCtx = ctx;
                  const src = ctx.createMediaElementSource(audio);
                  const analyser = ctx.createAnalyser();
                  analyser.fftSize = 256;
                  src.connect(analyser);
                  analyser.connect(ctx.destination);
                  const buffer = new Uint8Array(analyser.frequencyBinCount);
                  let prevSyllable = 0;
                  const tick = () => {
                    if (activeAudioEl !== audio || myToken !== speechToken) return;
                    analyser.getByteFrequencyData(buffer);
                    // Focus on vocal speech band (~250Hz - 3.6kHz) for crisp syllable pulses
                    const startBin = Math.min(buffer.length - 1, 2);
                    const endBin = Math.min(buffer.length, Math.max(startBin + 4, Math.floor(buffer.length * 0.42)));
                    let sum = 0;
                    let peak = 0;
                    for (let i = startBin; i < endBin; i++) {
                      const val = buffer[i];
                      sum += val;
                      if (val > peak) peak = val;
                    }
                    const bandAvg = sum / Math.max(1, endBin - startBin) / 145;
                    const bandPeak = peak / 235;
                    const rawSyllable = Math.min(1, bandAvg * 0.62 + bandPeak * 0.48);
                    const envRate = rawSyllable > prevSyllable ? 0.58 : 0.24;
                    prevSyllable += (rawSyllable - prevSyllable) * envRate;
                    onAudioLevel(Math.min(1, prevSyllable));
                    levelRafId = requestAnimationFrame(tick);
                  };
                  levelRafId = requestAnimationFrame(tick);
                } catch {
                  ctx.close().catch(() => {});
                  startVisualPulse();
                }
              })
              .catch(() => {
                ctx.close().catch(() => {});
                startVisualPulse();
              });
          } catch {
            startVisualPulse();
          }
        })
        .catch(() => {
          cleanup(false);
        });
    });

    if (!playedOk && myToken === speechToken) {
      const browserOk = await speakWithBrowser(clean, onAudioLevel, myToken, effectiveLang);
      if (!browserOk) {
        const msg = 'Não foi possível reproduzir o áudio; exibindo resposta em texto.';
        onVoiceFallbackToText?.(msg);
        if (myToken === speechToken) onEnd?.();
        return { spoken: false, error: msg };
      }
    }

    if (myToken === speechToken) onEnd?.();
    return { spoken: true };
  } catch (err) {
    window.clearTimeout(timeoutId);
    if (myToken !== speechToken) return { spoken: false };
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'A voz externa demorou demais; respondendo em texto.'
        : err instanceof Error
          ? err.message
          : 'Erro ao reproduzir áudio.';
    onError?.(msg);
    const browserOk = await speakWithBrowser(clean, onAudioLevel, myToken, effectiveLang);
    if (!browserOk && myToken === speechToken) {
      onVoiceFallbackToText?.(msg);
    }
    if (myToken === speechToken) onEnd?.();
    return { spoken: browserOk, error: msg };
  } finally {
    if (activeAbortController === controller) activeAbortController = null;
  }
}
