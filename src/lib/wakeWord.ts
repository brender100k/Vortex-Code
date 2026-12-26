import { transcribeAudioBlob } from './speech';

export const CONTINUOUS_LISTENING_STORAGE_KEY = 'vortex_continuous_listening';

export function loadSavedContinuousListening(): boolean {
  // Always OFF by default unless user explicitly turned it on
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(CONTINUOUS_LISTENING_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveContinuousListeningLocally(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONTINUOUS_LISTENING_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

/**
 * Checks whether a spoken transcript calls "Vortex" and extracts any trailing command.
 */
export function extractWakeWordCommand(rawTranscript: string): {
  matched: boolean;
  command: string;
} {
  const original = String(rawTranscript || '').trim();
  if (!original) return { matched: false, command: '' };

  const wakeRegex =
    /(?:^|[\s,.;:!?])(?:(?:ei|hey|ok|ol[áa]|oi|fala|al[ôo])\s+)?(v[oó]rtex|vorteks|vortx)\b[\s,.:;!?-]*/i;
  const match = wakeRegex.exec(original);
  if (!match) {
    return { matched: false, command: '' };
  }

  const afterWake = original.slice(match.index + match[0].length).trim();
  return {
    matched: true,
    command: afterWake,
  };
}

function encodeWavFromFloat32(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export interface ContinuousWakeSession {
  stop: () => void;
  setPaused: (paused: boolean) => void;
}

/**
 * Low-CPU background wake-word listener using a short PCM pre-roll ring buffer
 * and VAD energy gating so STT is only called when speech occurs.
 */
export async function startContinuousWakeListener(options: {
  groqApiKey?: string;
  geminiApiKey?: string;
  preferredProvider?: 'groq' | 'gemini';
  onWakeWord: (command: string) => void;
  onDrop: (kind: 'mic' | 'network', reason: string) => void;
  onStatusLevel?: (level: number) => void;
}): Promise<ContinuousWakeSession | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    options.onDrop('mic', 'Microfone indisponível neste dispositivo.');
    return null;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch {
    options.onDrop('mic', 'Não foi possível acessar o microfone.');
    return null;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach((t) => t.stop());
    options.onDrop('mic', 'AudioContext indisponível.');
    return null;
  }

  const ctx = new AudioCtx();
  const sampleRate = ctx.sampleRate || 48000;
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(2048, 1, 1);
  // Connect to silent gain node so ScriptProcessor fires without audible feedback
  const silentGain = ctx.createGain();
  silentGain.gain.value = 0;
  source.connect(processor);
  processor.connect(silentGain);
  silentGain.connect(ctx.destination);

  let disposed = false;
  let paused = false;
  let inFlightTranscribe = false;

  // Keep ~500ms pre-roll so the beginning of "Vortex" is never clipped
  const preRollMaxSamples = Math.round(sampleRate * 0.5);
  const preRollQueue: Float32Array[] = [];
  let preRollLen = 0;

  let recordingSpeech = false;
  let speechChunks: Float32Array[] = [];
  let speechTotalSamples = 0;
  let speechStartMs = 0;
  let lastVoiceMs = 0;
  let noiseFloor = 0.012;

  const resetCapture = () => {
    recordingSpeech = false;
    speechChunks = [];
    speechTotalSamples = 0;
  };

  const handleTrackEnded = () => {
    if (disposed) return;
    cleanup();
    options.onDrop('mic', 'Microfone desconectado — reconectando...');
  };

  const audioTrack = stream.getAudioTracks()[0];
  if (audioTrack) {
    audioTrack.addEventListener('ended', handleTrackEnded);
  }

  const handleDeviceChange = async () => {
    if (disposed) return;
    const track = stream.getAudioTracks()[0];
    if (!track || track.readyState === 'ended') {
      handleTrackEnded();
    }
  };
  navigator.mediaDevices.addEventListener?.('devicechange', handleDeviceChange);

  const flushSpeechSegment = async () => {
    if (disposed || paused || inFlightTranscribe) return;
    const chunks = speechChunks;
    const total = speechTotalSamples;
    resetCapture();

    const durationMs = (total / sampleRate) * 1000;
    if (durationMs < 260 || durationMs > 6500) return;

    const merged = new Float32Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    // Downsample ~3x if 48kHz -> 16kHz to keep WAV tiny and STT fast
    const step = sampleRate >= 44100 ? 3 : 1;
    const targetRate = Math.round(sampleRate / step);
    const out = new Float32Array(Math.floor(merged.length / step));
    for (let i = 0; i < out.length; i++) {
      out[i] = merged[i * step];
    }

    const wavBlob = encodeWavFromFloat32(out, targetRate);
    inFlightTranscribe = true;
    try {
      const res = await transcribeAudioBlob({
        blob: wavBlob,
        mimeType: 'audio/wav',
        groqApiKey: options.groqApiKey,
        geminiApiKey: options.geminiApiKey,
        preferredProvider: options.preferredProvider,
        language: 'auto',
      });
      if (disposed || paused) return;
      if (!res.ok) {
        const errLower = String(res.error || '').toLowerCase();
        if (
          !navigator.onLine ||
          errLower.includes('fetch') ||
          errLower.includes('network') ||
          errLower.includes('timeout') ||
          errLower.includes('econn') ||
          errLower.includes('http 5')
        ) {
          options.onDrop('network', 'Conexão instável — reconectando...');
        }
        return;
      }
      const wake = extractWakeWordCommand(res.text || '');
      if (wake.matched) {
        options.onWakeWord(wake.command);
      }
    } finally {
      inFlightTranscribe = false;
    }
  };

  processor.onaudioprocess = (evt) => {
    if (disposed) return;
    if (paused) {
      resetCapture();
      options.onStatusLevel?.(0);
      return;
    }
    const input = evt.inputBuffer.getChannelData(0);
    let sumSq = 0;
    for (let i = 0; i < input.length; i += 2) {
      const v = input[i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / (input.length / 2));
    const normLevel = Math.min(1, rms * 4.2);
    options.onStatusLevel?.(normLevel);

    // Slowly adapt noise floor when quiet
    if (!recordingSpeech && rms < noiseFloor * 2.2) {
      noiseFloor = noiseFloor * 0.96 + rms * 0.04;
    }
    const threshold = Math.max(0.022, noiseFloor * 2.6);
    const now = performance.now();
    const copy = new Float32Array(input);

    if (!recordingSpeech) {
      preRollQueue.push(copy);
      preRollLen += copy.length;
      while (preRollLen > preRollMaxSamples && preRollQueue.length > 0) {
        const dropped = preRollQueue.shift()!;
        preRollLen -= dropped.length;
      }

      if (rms >= threshold && !inFlightTranscribe) {
        recordingSpeech = true;
        speechStartMs = now;
        lastVoiceMs = now;
        speechChunks = [...preRollQueue, copy];
        speechTotalSamples = preRollLen + copy.length;
      }
    } else {
      speechChunks.push(copy);
      speechTotalSamples += copy.length;
      if (rms >= threshold * 0.8) {
        lastVoiceMs = now;
      }
      const silenceMs = now - lastVoiceMs;
      const totalMs = now - speechStartMs;
      if (silenceMs >= 680 || totalMs >= 5200) {
        void flushSpeechSegment();
      }
    }
  };

  function cleanup() {
    if (disposed) return;
    disposed = true;
    resetCapture();
    if (audioTrack) {
      audioTrack.removeEventListener('ended', handleTrackEnded);
    }
    navigator.mediaDevices.removeEventListener?.('devicechange', handleDeviceChange);
    try {
      processor.disconnect();
      source.disconnect();
      silentGain.disconnect();
    } catch {
      // ignore
    }
    ctx.close().catch(() => {});
    stream.getTracks().forEach((t) => t.stop());
    options.onStatusLevel?.(0);
  }

  return {
    stop: cleanup,
    setPaused: (nextPaused: boolean) => {
      paused = nextPaused;
      if (nextPaused) resetCapture();
    },
  };
}
