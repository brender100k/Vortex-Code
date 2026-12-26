export interface LiveToolCallItem {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface LiveToolResultItem {
  id: string;
  name: string;
  response: Record<string, unknown>;
}

export interface LiveStartPayload {
  apiKey?: string;
  voiceName?: string;
  language?: string;
  desktopAvailable?: boolean;
  musicContext?: {
    title?: string;
    artist?: string;
    source?: string;
    playing?: boolean;
    preferredPlatform?: string;
    activePlatform?: string;
    recentTracks?: string[];
  };
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  pastMemory?: string;
}

/**
 * Downsamples Float32 PCM audio from sourceSampleRate to 16 kHz signed 16-bit LE base64.
 */
export function resampleTo16kPcmBase64(input: Float32Array, sourceSampleRate: number): string {
  if (!input.length) return '';
  const targetRate = 16000;
  let samples: Float32Array;
  if (Math.abs(sourceSampleRate - targetRate) < 100) {
    samples = input;
  } else {
    const ratio = sourceSampleRate / targetRate;
    const outLength = Math.max(1, Math.floor(input.length / ratio));
    samples = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
      let acc = 0;
      for (let j = start; j < end; j++) acc += input[j];
      samples[i] = acc / (end - start);
    }
  }

  const pcm16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm16[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }

  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunk = 0x2000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Extracts normalized [0..1] human voice band energy (260 Hz - 3400 Hz) from FFT bins,
 * rejecting low-frequency fan/desk rumble (< 240 Hz) and high-frequency hiss (> 3600 Hz).
 */
export function computeSpeechBandEnergy(
  freqData: Uint8Array,
  sampleRate: number,
  fftSize: number
): number {
  if (!freqData.length || !sampleRate || !fftSize) return 0;
  const binHz = sampleRate / fftSize;
  const startBin = Math.max(1, Math.floor(260 / binHz));
  const endBin = Math.min(freqData.length - 1, Math.ceil(3400 / binHz));
  if (endBin <= startBin) return 0;

  let sum = 0;
  let peak = 0;
  const count = endBin - startBin + 1;
  for (let i = startBin; i <= endBin; i++) {
    const v = freqData[i];
    sum += v;
    if (v > peak) peak = v;
  }
  const avgNorm = sum / count / 115;
  const peakNorm = peak / 195;
  return Math.min(1, avgNorm * 0.72 + peakNorm * 0.28);
}

/**
 * Gapless 24 kHz PCM audio player for Gemini Live API responses with instant barge-in interrupt.
 */
export class LivePcmPlayer {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private muted = false;
  private onPlayingChange?: (playing: boolean) => void;
  private isPlaying = false;

  constructor(opts?: { muted?: boolean; onPlayingChange?: (playing: boolean) => void }) {
    this.muted = Boolean(opts?.muted);
    this.onPlayingChange = opts?.onPlayingChange;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx && this.ctx.state !== 'closed') {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx({ sampleRate: 24000 });
    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : 1;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.55;
    gain.connect(analyser);
    analyser.connect(ctx.destination);
    this.ctx = ctx;
    this.gain = gain;
    this.analyser = analyser;
    this.freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    this.nextStartTime = 0;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.gain && this.ctx && this.ctx.state !== 'closed') {
      this.gain.gain.setValueAtTime(muted ? 0 : 1, this.ctx.currentTime);
    }
  }

  public enqueuePcmBase64(base64: string, mimeType = 'audio/pcm;rate=24000') {
    if (!base64) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.gain) return;

    const rateMatch = mimeType.match(/rate=(\d+)/i);
    const sampleRate = rateMatch ? Math.max(8000, Math.min(48000, Number(rateMatch[1]))) : 24000;

    let binary: string;
    try {
      binary = atob(base64);
    } catch {
      return;
    }
    const byteLen = binary.length - (binary.length % 2);
    if (byteLen <= 0) return;
    const bytes = new Uint8Array(byteLen);
    for (let i = 0; i < byteLen; i++) bytes[i] = binary.charCodeAt(i);

    const view = new DataView(bytes.buffer);
    const sampleCount = byteLen / 2;
    const floatSamples = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      floatSamples[i] = view.getInt16(i * 2, true) / 32768;
    }

    const buffer = ctx.createBuffer(1, sampleCount, sampleRate);
    buffer.copyToChannel(floatSamples, 0);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.gain);

    const now = ctx.currentTime;
    if (this.nextStartTime < now) {
      this.nextStartTime = now + 0.015;
    }
    const startAt = this.nextStartTime;
    this.nextStartTime = startAt + buffer.duration;

    this.activeSources.add(src);
    if (!this.isPlaying) {
      this.isPlaying = true;
      this.onPlayingChange?.(true);
    }

    src.onended = () => {
      this.activeSources.delete(src);
      if (this.activeSources.size === 0 && this.isPlaying) {
        this.isPlaying = false;
        this.onPlayingChange?.(false);
      }
    };

    try {
      src.start(startAt);
    } catch {
      this.activeSources.delete(src);
    }
  }

  public getAudioLevel(): number {
    if (!this.analyser || !this.freqBuffer || this.activeSources.size === 0 || this.muted) {
      return 0;
    }
    this.analyser.getByteFrequencyData(this.freqBuffer);
    // Focus on 200Hz..3600Hz speech band at 24kHz sample rate (Nyquist = 12kHz)
    const startBin = Math.max(1, Math.floor((this.freqBuffer.length * 200) / 12000));
    const endBin = Math.min(this.freqBuffer.length - 1, Math.ceil((this.freqBuffer.length * 3600) / 12000));
    let sum = 0;
    let peak = 0;
    const count = Math.max(1, endBin - startBin + 1);
    for (let i = startBin; i <= endBin; i++) {
      const v = this.freqBuffer[i];
      sum += v;
      if (v > peak) peak = v;
    }
    const avgNorm = sum / count / 115;
    const peakNorm = peak / 210;
    return Math.min(1, avgNorm * 0.65 + peakNorm * 0.45);
  }

  public hasActiveAudio(): boolean {
    return this.activeSources.size > 0;
  }

  public interrupt() {
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
    if (this.ctx && this.ctx.state !== 'closed') {
      this.nextStartTime = this.ctx.currentTime;
    } else {
      this.nextStartTime = 0;
    }
    if (this.isPlaying) {
      this.isPlaying = false;
      this.onPlayingChange?.(false);
    }
  }

  public close() {
    this.interrupt();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.gain = null;
      this.analyser = null;
      this.freqBuffer = null;
    }
  }
}

export interface LiveCallHandlers {
  onReady?: (model: string) => void;
  onUnavailable?: (reason: string) => void;
  onAudio?: (data: string, mimeType: string) => void;
  onInputTranscript?: (text: string, finished: boolean) => void;
  onOutputTranscript?: (text: string, finished: boolean) => void;
  onInterrupted?: () => void;
  onGenerationComplete?: () => void;
  onTurnComplete?: () => void;
  onToolCall?: (calls: LiveToolCallItem[]) => void;
  onDisconnected?: (reason: string) => void;
}

export class LiveCallClient {
  private ws: WebSocket | null = null;
  private destroyed = false;
  private ready = false;

  public connect(startPayload: LiveStartPayload, handlers: LiveCallHandlers) {
    if (this.destroyed || typeof window === 'undefined') return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/live`;

    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    const connectTimeout = window.setTimeout(() => {
      if (!this.ready && !this.destroyed) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        handlers.onUnavailable?.('Tempo limite ao conectar com a voz em tempo real.');
      }
    }, 8000);

    ws.onopen = () => {
      if (this.destroyed || this.ws !== ws) return;
      ws.send(
        JSON.stringify({
          type: 'start',
          ...startPayload,
        })
      );
    };

    ws.onmessage = (evt) => {
      if (this.destroyed || this.ws !== ws) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(msg.type || '');
      if (type === 'ready') {
        window.clearTimeout(connectTimeout);
        this.ready = true;
        handlers.onReady?.(String(msg.model || 'gemini-4-live'));
      } else if (type === 'live_unavailable') {
        window.clearTimeout(connectTimeout);
        this.ready = false;
        handlers.onUnavailable?.(String(msg.reason || 'Gemini Live API indisponível nesta chave.'));
      } else if (type === 'audio' && typeof msg.data === 'string') {
        handlers.onAudio?.(msg.data, String(msg.mimeType || 'audio/pcm;rate=24000'));
      } else if (type === 'input_transcript' && typeof msg.text === 'string') {
        handlers.onInputTranscript?.(msg.text, Boolean(msg.finished));
      } else if (type === 'output_transcript' && typeof msg.text === 'string') {
        handlers.onOutputTranscript?.(msg.text, Boolean(msg.finished));
      } else if (type === 'interrupted') {
        handlers.onInterrupted?.();
      } else if (type === 'generation_complete') {
        handlers.onGenerationComplete?.();
      } else if (type === 'turn_complete') {
        handlers.onTurnComplete?.();
      } else if (type === 'tool_call' && Array.isArray(msg.calls)) {
        handlers.onToolCall?.(msg.calls as LiveToolCallItem[]);
      } else if (type === 'disconnected') {
        window.clearTimeout(connectTimeout);
        const wasReady = this.ready;
        this.ready = false;
        if (wasReady) {
          handlers.onDisconnected?.(String(msg.reason || 'Conexão de voz encerrada.'));
        } else {
          handlers.onUnavailable?.(String(msg.reason || 'Falha ao iniciar Gemini Live API.'));
        }
      }
    };

    ws.onerror = () => {
      window.clearTimeout(connectTimeout);
      if (this.destroyed || this.ws !== ws) return;
      if (!this.ready) {
        handlers.onUnavailable?.('Erro de rede ao conectar com a voz em tempo real.');
      }
    };

    ws.onclose = () => {
      window.clearTimeout(connectTimeout);
      if (this.destroyed || this.ws !== ws) return;
      const wasReady = this.ready;
      this.ready = false;
      this.ws = null;
      if (wasReady) {
        handlers.onDisconnected?.('Conexão de voz em tempo real caiu.');
      } else {
        handlers.onUnavailable?.('Não foi possível abrir a sessão da Gemini Live API.');
      }
    };
  }

  public isReady(): boolean {
    return this.ready && Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  public sendPcmBase64(data: string) {
    if (!this.isReady() || !data) return;
    try {
      this.ws?.send(JSON.stringify({ type: 'audio', data }));
    } catch {
      // ignore
    }
  }

  public sendVideoFrame(data: string, mimeType = 'image/jpeg') {
    if (!this.isReady() || !data) return;
    try {
      this.ws?.send(JSON.stringify({ type: 'video', data, mimeType }));
    } catch {
      // ignore
    }
  }

  public sendEndOfTurn() {
    if (!this.isReady()) return;
    try {
      this.ws?.send(JSON.stringify({ type: 'end_of_turn' }));
    } catch {
      // ignore
    }
  }

  public sendToolResult(responses: LiveToolResultItem[]) {
    if (!this.isReady() || responses.length === 0) return;
    try {
      this.ws?.send(JSON.stringify({ type: 'tool_result', responses }));
    } catch {
      // ignore
    }
  }

  public destroy() {
    this.destroyed = true;
    this.ready = false;
    if (this.ws) {
      const sock = this.ws;
      this.ws = null;
      try {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(JSON.stringify({ type: 'close' }));
        }
        sock.close();
      } catch {
        // ignore
      }
    }
  }
}
