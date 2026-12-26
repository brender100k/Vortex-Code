import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import {
  createSpeechRecognizer,
  isDesktopElectron,
  startAudioRecording,
  stopSpeaking,
  transcribeAudioBlob,
  unlockAudioOutput,
  type RecordedAudioSession,
} from '../lib/speech';
import {
  computeSpeechBandEnergy,
  LiveCallClient,
  LivePcmPlayer,
  resampleTo16kPcmBase64,
  type LiveToolCallItem,
} from '../lib/liveVoice';
import type { VoiceProviderId } from '../types/vortex';
import { getSpeechLocale, getTranslations, type AppLanguage } from '../lib/i18n';
import { VortexCallSphere } from './VortexCallSphere';

interface VoiceCallModalProps {
  open: boolean;
  onClose: () => void;
  language?: AppLanguage;
  activeProvider?: string;
  voiceProvider: VoiceProviderId;
  voiceName: string;
  modelName: string;
  sphereColor?: string;
  isAiSpeaking: boolean;
  aiAudioLevel: number;
  isThinking: boolean;
  liveStatus?: string;
  lastAiReply?: string;
  voiceError?: string;
  liveScreenActive: boolean;
  groqApiKey?: string;
  geminiApiKey?: string;
  hasGeminiKey?: boolean;
  preferredSttProvider?: 'groq' | 'gemini';
  musicContext?: {
    title?: string;
    artist?: string;
    source?: string;
    playing?: boolean;
    preferredPlatform?: string;
    activePlatform?: string;
    recentTracks?: string[];
  };
  recentMessages?: Array<{ role: 'user' | 'assistant'; content: string }>;
  onSendVoiceMessage: (transcript: string) => Promise<void>;
  onStopAiAudio: () => void;
  onExecuteLiveToolCall?: (call: LiveToolCallItem) => Promise<Record<string, unknown>>;
  onLiveTurnComplete?: (userText: string, assistantText: string) => Promise<void>;
  onGrabLiveScreenFrame?: () => Promise<string | null>;
}

const MAX_LIVE_RECONNECTS = 2;
const END_OF_SPEECH_MS = 650;
const ONSET_DEBOUNCE_MS = 105;
const BARGE_IN_DEBOUNCE_MS = 135;

export const VoiceCallModal: React.FC<VoiceCallModalProps> = ({
  open,
  onClose,
  language = 'pt',
  activeProvider = 'free_gemini',
  voiceProvider,
  voiceName,
  modelName,
  sphereColor,
  isAiSpeaking,
  aiAudioLevel,
  isThinking,
  liveStatus,
  lastAiReply,
  voiceError,
  liveScreenActive,
  groqApiKey,
  geminiApiKey,
  hasGeminiKey,
  preferredSttProvider,
  musicContext,
  recentMessages,
  onSendVoiceMessage,
  onStopAiAudio,
  onExecuteLiveToolCall,
  onLiveTurnComplete,
  onGrabLiveScreenFrame,
}) => {
  const t = getTranslations(language);
  const [manualMicMuted, setManualMicMuted] = useState(false);
  const [autoMicMuted, setAutoMicMuted] = useState(false);
  const [aiMuted, setAiMuted] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastError, setLastError] = useState('');

  // Gemini Live API state
  const [callMode, setCallMode] = useState<'connecting' | 'live' | 'turn'>('connecting');
  const [liveModelActive, setLiveModelActive] = useState('');
  const [liveThinking, setLiveThinking] = useState(false);
  const [liveAiSpeaking, setLiveAiSpeaking] = useState(false);
  const [liveToolPendingCount, setLiveToolPendingCount] = useState(0);
  const [liveAudioLevel, setLiveAudioLevel] = useState(0);
  const [liveAiReply, setLiveAiReply] = useState('');
  const [isReconnecting, setIsReconnecting] = useState(false);

  const micMuted = manualMicMuted || autoMicMuted;

  // Stable refs so audio loop & WebSocket callbacks never tear down on parent re-renders
  const onCloseRef = useRef(onClose);
  const onSendVoiceMessageRef = useRef(onSendVoiceMessage);
  const onStopAiAudioRef = useRef(onStopAiAudio);
  const onExecuteLiveToolCallRef = useRef(onExecuteLiveToolCall);
  const onLiveTurnCompleteRef = useRef(onLiveTurnComplete);
  const onGrabLiveScreenFrameRef = useRef(onGrabLiveScreenFrame);
  const liveScreenActiveRef = useRef(Boolean(liveScreenActive));
  const groqKeyRef = useRef(groqApiKey || '');
  const geminiKeyRef = useRef(geminiApiKey || '');
  const hasGeminiKeyRef = useRef(Boolean(hasGeminiKey));
  const preferredSttRef = useRef(preferredSttProvider);
  const activeProviderRef = useRef(activeProvider);
  const voiceNameRef = useRef(voiceName);
  const languageRef = useRef(language);
  const musicContextRef = useRef(musicContext);
  const recentMessagesRef = useRef(recentMessages || []);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    onSendVoiceMessageRef.current = onSendVoiceMessage;
  }, [onSendVoiceMessage]);
  useEffect(() => {
    onStopAiAudioRef.current = onStopAiAudio;
  }, [onStopAiAudio]);
  useEffect(() => {
    onExecuteLiveToolCallRef.current = onExecuteLiveToolCall;
  }, [onExecuteLiveToolCall]);
  useEffect(() => {
    onLiveTurnCompleteRef.current = onLiveTurnComplete;
  }, [onLiveTurnComplete]);
  useEffect(() => {
    onGrabLiveScreenFrameRef.current = onGrabLiveScreenFrame;
  }, [onGrabLiveScreenFrame]);
  useEffect(() => {
    liveScreenActiveRef.current = Boolean(liveScreenActive);
  }, [liveScreenActive]);
  useEffect(() => {
    groqKeyRef.current = groqApiKey || '';
    geminiKeyRef.current = geminiApiKey || '';
    hasGeminiKeyRef.current = Boolean(hasGeminiKey);
    preferredSttRef.current = preferredSttProvider;
    activeProviderRef.current = activeProvider;
    voiceNameRef.current = voiceName;
    languageRef.current = language;
    musicContextRef.current = musicContext;
    recentMessagesRef.current = recentMessages || [];
  }, [
    activeProvider,
    geminiApiKey,
    groqApiKey,
    hasGeminiKey,
    language,
    musicContext,
    preferredSttProvider,
    recentMessages,
    voiceName,
  ]);

  const callModeRef = useRef<'connecting' | 'live' | 'turn'>('connecting');
  const recognizerRef = useRef<ReturnType<typeof createSpeechRecognizer>>(null);
  const mediaSessionRef = useRef<RecordedAudioSession | null>(null);
  const liveClientRef = useRef<LiveCallClient | null>(null);
  const livePlayerRef = useRef<LivePcmPlayer | null>(null);
  const liveReconnectCountRef = useRef(0);
  const liveUserAccRef = useRef('');
  const liveAiAccRef = useRef('');
  const liveHistoryRuntimeRef = useRef<Array<{ role: 'user' | 'assistant'; content: string }>>([]);

  // Adaptive VAD & Barge-in refs
  const speechDetectedRef = useRef(false);
  const speechGateOpenRef = useRef(false);
  const onsetStartMsRef = useRef(0);
  const bargeInStartMsRef = useRef(0);
  const lastVoiceMsRef = useRef(0);
  const noiseFloorRef = useRef(0.025);
  const pcmPreRollRef = useRef<string[]>([]);
  const liveEndOfTurnSentRef = useRef(false);

  const silenceTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const autoUnmuteTimerRef = useRef<number | null>(null);
  const transcriptRef = useRef('');
  const inFlightRef = useRef(false);
  const busyRef = useRef(false);
  const aiSpeakingRef = useRef(false);
  const aiBusyForMicRef = useRef(false);
  const manualMicMutedRef = useRef(false);
  const autoMicMutedRef = useRef(false);
  const micMutedRef = useRef(false);
  const aiMutedRef = useRef(false);
  const openRef = useRef(false);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const syncMicHardwareTrack = useCallback((muted: boolean) => {
    const stream = streamRef.current;
    if (!stream) return;
    for (const tr of stream.getAudioTracks()) {
      if (tr.enabled === muted) {
        tr.enabled = !muted;
      }
    }
  }, []);

  const engageAutoMicMute = useCallback(() => {
    if (autoUnmuteTimerRef.current !== null) {
      window.clearTimeout(autoUnmuteTimerRef.current);
      autoUnmuteTimerRef.current = null;
    }
    autoMicMutedRef.current = true;
    micMutedRef.current = true;
    setAutoMicMuted(true);
    syncMicHardwareTrack(true);
    speechDetectedRef.current = false;
    speechGateOpenRef.current = false;
    onsetStartMsRef.current = 0;
    bargeInStartMsRef.current = 0;
    pcmPreRollRef.current = [];
    setIsUserSpeaking(false);
  }, [syncMicHardwareTrack]);

  useEffect(() => {
    callModeRef.current = callMode;
  }, [callMode]);

  useEffect(() => {
    manualMicMutedRef.current = manualMicMuted;
    micMutedRef.current = manualMicMuted || autoMicMuted;
    syncMicHardwareTrack(micMutedRef.current);
  }, [autoMicMuted, manualMicMuted, syncMicHardwareTrack]);

  useEffect(() => {
    autoMicMutedRef.current = autoMicMuted;
    micMutedRef.current = manualMicMuted || autoMicMuted;
    syncMicHardwareTrack(micMutedRef.current);
  }, [autoMicMuted, manualMicMuted, syncMicHardwareTrack]);

  useEffect(() => {
    aiMutedRef.current = aiMuted;
    livePlayerRef.current?.setMuted(aiMuted);
  }, [aiMuted]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const aiBusyForMic =
    callMode === 'live'
      ? liveAiSpeaking || liveThinking || liveToolPendingCount > 0
      : callMode === 'turn'
        ? isAiSpeaking || isThinking || isTranscribing
        : false;

  useEffect(() => {
    const speakingNow = callMode === 'live' ? liveAiSpeaking : isAiSpeaking;
    aiSpeakingRef.current = speakingNow;
    aiBusyForMicRef.current = aiBusyForMic;
    busyRef.current =
      (callMode === 'live'
        ? liveThinking || liveToolPendingCount > 0
        : isThinking || isTranscribing) ||
      speakingNow ||
      inFlightRef.current;
  }, [
    aiBusyForMic,
    callMode,
    isAiSpeaking,
    isThinking,
    isTranscribing,
    liveAiSpeaking,
    liveThinking,
    liveToolPendingCount,
  ]);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (autoUnmuteTimerRef.current !== null) {
      window.clearTimeout(autoUnmuteTimerRef.current);
      autoUnmuteTimerRef.current = null;
    }
  }, []);

  const stopMicAnalyser = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    pcmPreRollRef.current = [];
    setMicLevel(0);
  }, []);

  const stopRecognition = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (mediaSessionRef.current) {
      const session = mediaSessionRef.current;
      mediaSessionRef.current = null;
      session.cancel();
    }
    speechDetectedRef.current = false;
    onsetStartMsRef.current = 0;
    if (recognizerRef.current) {
      const rec = recognizerRef.current;
      recognizerRef.current = null;
      rec.onend = null;
      rec.onresult = null;
      rec.onerror = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
    setIsUserSpeaking(false);
  }, []);

  const startSmartListeningRef = useRef<(forceAfterBargeIn?: boolean) => void>(() => {});

  const flushAndSend = useCallback(
    async (keepMutedAfter = false) => {
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }

      if (callModeRef.current === 'live') {
        if (liveClientRef.current?.isReady()) {
          for (const frame of pcmPreRollRef.current) {
            liveClientRef.current.sendPcmBase64(frame);
          }
          pcmPreRollRef.current = [];
          liveClientRef.current.sendEndOfTurn();
          liveEndOfTurnSentRef.current = true;
          setLiveThinking(true);
          engageAutoMicMute();
        }
        return;
      }

      if (isDesktopElectron()) {
        const session = mediaSessionRef.current;
        if (!session || inFlightRef.current || !openRef.current) return;
        mediaSessionRef.current = null;
        speechDetectedRef.current = false;
        onsetStartMsRef.current = 0;
        setIsUserSpeaking(false);
        setIsTranscribing(true);
        inFlightRef.current = true;
        busyRef.current = true;
        setLastError('');
        try {
          const recorded = await session.stop();
          if (!recorded || recorded.blob.size < 450 || !openRef.current) {
            return;
          }
          const stt = await transcribeAudioBlob({
            blob: recorded.blob,
            mimeType: recorded.mimeType,
            groqApiKey: groqKeyRef.current,
            geminiApiKey: geminiKeyRef.current,
            preferredProvider: preferredSttRef.current,
            language: 'auto',
          });
          if (!openRef.current) return;
          if (!stt.ok) {
            setLastError(stt.error || 'Erro ao transcrever fala.');
            return;
          }
          const text = (stt.text || '').trim();
          if (!text) return;
          setLiveTranscript(text);
          await onSendVoiceMessageRef.current(text);
          setLiveTranscript('');
        } catch (err) {
          setLastError(err instanceof Error ? err.message : 'Erro ao enviar fala.');
        } finally {
          setIsTranscribing(false);
          inFlightRef.current = false;
          busyRef.current = false;
          if (openRef.current && !micMutedRef.current && !keepMutedAfter) {
            if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
            restartTimerRef.current = window.setTimeout(() => {
              if (openRef.current && !micMutedRef.current && !busyRef.current) {
                startSmartListeningRef.current();
              }
            }, 160);
          }
        }
        return;
      }

      const text = transcriptRef.current.trim();
      transcriptRef.current = '';
      setLiveTranscript('');
      setIsUserSpeaking(false);
      if (!text || inFlightRef.current || !openRef.current) return;

      inFlightRef.current = true;
      busyRef.current = true;
      setLastError('');
      stopRecognition();

      try {
        await onSendVoiceMessageRef.current(text);
      } catch (err) {
        setLastError(err instanceof Error ? err.message : 'Erro ao enviar fala.');
      } finally {
        inFlightRef.current = false;
        busyRef.current = false;
        if (openRef.current && !micMutedRef.current && !keepMutedAfter) {
          if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
          restartTimerRef.current = window.setTimeout(() => {
            if (openRef.current && !micMutedRef.current && !busyRef.current) {
              startSmartListeningRef.current();
            }
          }, 160);
        }
      }
    },
    [engageAutoMicMute, stopRecognition]
  );

  const flushAndSendRef = useRef(flushAndSend);
  useEffect(() => {
    flushAndSendRef.current = flushAndSend;
  }, [flushAndSend]);

  const startSmartListening = useCallback(
    (forceAfterBargeIn = false) => {
      if (callModeRef.current !== 'turn') return;
      if (
        !openRef.current ||
        micMutedRef.current ||
        (!forceAfterBargeIn && busyRef.current) ||
        inFlightRef.current ||
        recognizerRef.current ||
        mediaSessionRef.current
      ) {
        return;
      }

      if (isDesktopElectron()) {
        if (!groqKeyRef.current && !geminiKeyRef.current && !hasGeminiKeyRef.current) {
          setLastError(
            'Adicione uma chave Groq ou Google AI Studio em Configurações para transcrever sua voz no desktop.'
          );
          return;
        }
        speechDetectedRef.current = forceAfterBargeIn;
        if (forceAfterBargeIn) {
          lastVoiceMsRef.current = performance.now();
          setIsUserSpeaking(true);
        }
        void (async () => {
          const session = await startAudioRecording({
            onError: (msg) => setLastError(msg),
          });
          if (!session) return;
          if (
            !openRef.current ||
            micMutedRef.current ||
            callModeRef.current !== 'turn' ||
            inFlightRef.current
          ) {
            session.cancel();
            return;
          }
          mediaSessionRef.current = session;
        })();
        return;
      }

      const rec = createSpeechRecognizer({
        continuous: true,
        language: getSpeechLocale(languageRef.current),
        onTranscript: (text, isFinal) => {
          if (!openRef.current || inFlightRef.current || callModeRef.current !== 'turn') return;
          transcriptRef.current = text;
          setLiveTranscript(text);
          if (text.length > 0 && !micMutedRef.current) {
            setIsUserSpeaking(true);
            if (silenceTimerRef.current !== null) {
              window.clearTimeout(silenceTimerRef.current);
            }
            const delayMs = isFinal ? 340 : 620;
            silenceTimerRef.current = window.setTimeout(() => {
              void flushAndSendRef.current();
            }, delayMs);
          }
        },
        onError: (msg) => {
          setLastError(msg);
        },
        onEnd: () => {
          recognizerRef.current = null;
          if (
            transcriptRef.current.trim() &&
            !inFlightRef.current &&
            openRef.current &&
            callModeRef.current === 'turn'
          ) {
            void flushAndSendRef.current();
            return;
          }
          if (
            openRef.current &&
            !micMutedRef.current &&
            !busyRef.current &&
            !inFlightRef.current &&
            callModeRef.current === 'turn'
          ) {
            if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
            restartTimerRef.current = window.setTimeout(() => startSmartListeningRef.current(), 160);
          }
        },
      });

      if (!rec) {
        setLastError('Reconhecimento de voz não suportado. Use Chrome, Edge ou Opera GX.');
        return;
      }

      recognizerRef.current = rec;
      try {
        rec.start();
      } catch {
        recognizerRef.current = null;
      }
    },
    []
  );

  useEffect(() => {
    startSmartListeningRef.current = startSmartListening;
  }, [startSmartListening]);

  // Interrupt AI playback immediately when user speaks over AI or taps sphere
  const triggerBargeIn = useCallback(() => {
    bargeInStartMsRef.current = 0;
    if (autoUnmuteTimerRef.current !== null) {
      window.clearTimeout(autoUnmuteTimerRef.current);
      autoUnmuteTimerRef.current = null;
    }
    autoMicMutedRef.current = false;
    micMutedRef.current = manualMicMutedRef.current;
    setAutoMicMuted(false);
    syncMicHardwareTrack(manualMicMutedRef.current);

    if (callModeRef.current === 'live') {
      livePlayerRef.current?.interrupt();
      setLiveAiSpeaking(false);
      setLiveAudioLevel(0);
      setLiveThinking(false);
      setLiveToolPendingCount(0);
      aiSpeakingRef.current = false;
      busyRef.current = false;
      return;
    }

    stopSpeaking();
    onStopAiAudioRef.current();
    aiSpeakingRef.current = false;
    busyRef.current = false;
    if (openRef.current && !micMutedRef.current && !inFlightRef.current) {
      startSmartListeningRef.current(true);
    }
  }, [syncMicHardwareTrack]);

  const connectGeminiLiveRef = useRef<(isRetry?: boolean) => void>(() => {});

  const switchToTurnFallback = useCallback((reason?: string) => {
    if (liveClientRef.current) {
      liveClientRef.current.destroy();
      liveClientRef.current = null;
    }
    livePlayerRef.current?.interrupt();
    setLiveAiSpeaking(false);
    setLiveThinking(false);
    setLiveToolPendingCount(0);
    setLiveAudioLevel(0);
    setIsReconnecting(false);
    callModeRef.current = 'turn';
    setCallMode('turn');
    if (reason) {
      setLastError(reason);
    }
    // If user had already spoken in Live mode before it dropped without an answer, forward as text turn!
    const pendingUserText = liveUserAccRef.current.trim();
    liveUserAccRef.current = '';
    if (pendingUserText && openRef.current && !inFlightRef.current) {
      engageAutoMicMute();
      setLiveTranscript(pendingUserText);
      void onSendVoiceMessageRef.current(pendingUserText).finally(() => setLiveTranscript(''));
      return;
    }
    if (openRef.current && !micMutedRef.current && !busyRef.current && !inFlightRef.current) {
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = window.setTimeout(() => startSmartListeningRef.current(), 120);
    }
  }, [engageAutoMicMute]);

  const connectGeminiLive = useCallback(
    (isRetry = false) => {
      if (!openRef.current) return;
      if (liveClientRef.current) {
        liveClientRef.current.destroy();
        liveClientRef.current = null;
      }

      if (!livePlayerRef.current) {
        livePlayerRef.current = new LivePcmPlayer({
          muted: aiMutedRef.current,
          onPlayingChange: (playing) => {
            setLiveAiSpeaking(playing);
            if (playing) setLiveThinking(false);
            if (!playing) setLiveAudioLevel(0);
          },
        });
      }
      livePlayerRef.current.unlock();

      const client = new LiveCallClient();
      liveClientRef.current = client;

      const historySnapshot =
        liveHistoryRuntimeRef.current.length > 0
          ? liveHistoryRuntimeRef.current.slice(-20)
          : recentMessagesRef.current
              .filter((m) => m.content && !m.content.includes('```'))
              .slice(-20)
              .map((m) => ({
                role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
                content: m.content,
              }));

      client.connect(
        {
          apiKey: geminiKeyRef.current || undefined,
          voiceName: voiceNameRef.current || 'Charon',
          language: languageRef.current,
          desktopAvailable: isDesktopElectron(),
          musicContext: musicContextRef.current,
          history: historySnapshot,
        },
        {
          onReady: (model) => {
            if (!openRef.current || liveClientRef.current !== client) return;
            liveReconnectCountRef.current = 0;
            setIsReconnecting(false);
            setLiveModelActive(model);
            callModeRef.current = 'live';
            setCallMode('live');
            if (!isRetry) setLastError('');
          },
          onUnavailable: (reason) => {
            if (!openRef.current || liveClientRef.current !== client) return;
            switchToTurnFallback(
              reason && !/não configurada|indisponível/i.test(reason) ? `${reason}` : ''
            );
          },
          onAudio: (data, mimeType) => {
            if (!openRef.current || liveClientRef.current !== client) return;
            engageAutoMicMute();
            setLiveThinking(false);
            livePlayerRef.current?.enqueuePcmBase64(data, mimeType);
          },
          onInputTranscript: (text) => {
            if (!openRef.current) return;
            liveUserAccRef.current = `${liveUserAccRef.current} ${text}`.replace(/\s+/g, ' ').trim();
            setLiveTranscript(liveUserAccRef.current);
          },
          onOutputTranscript: (text) => {
            if (!openRef.current) return;
            engageAutoMicMute();
            liveAiAccRef.current = `${liveAiAccRef.current} ${text}`.replace(/\s+/g, ' ').trim();
            setLiveAiReply(liveAiAccRef.current);
            setLiveThinking(false);
          },
          onInterrupted: () => {
            livePlayerRef.current?.interrupt();
            setLiveAiSpeaking(false);
            setLiveAudioLevel(0);
            setLiveThinking(false);
          },
          onGenerationComplete: () => {
            setLiveThinking(false);
          },
          onTurnComplete: () => {
            setLiveThinking(false);
            liveEndOfTurnSentRef.current = false;
            const uText = liveUserAccRef.current.trim();
            const aText = liveAiAccRef.current.trim();
            liveUserAccRef.current = '';
            liveAiAccRef.current = '';
            setLiveTranscript('');
            if (uText) {
              liveHistoryRuntimeRef.current.push({ role: 'user', content: uText });
            }
            if (aText) {
              liveHistoryRuntimeRef.current.push({ role: 'assistant', content: aText });
              setLiveAiReply(aText);
            }
            if (liveHistoryRuntimeRef.current.length > 16) {
              liveHistoryRuntimeRef.current = liveHistoryRuntimeRef.current.slice(-16);
            }
            if (uText || aText) {
              void onLiveTurnCompleteRef.current?.(uText, aText);
            }
          },
          onToolCall: (calls) => {
            if (!openRef.current || !onExecuteLiveToolCallRef.current) return;
            engageAutoMicMute();
            setLiveToolPendingCount((c) => c + 1);
            setLiveThinking(true);
            void Promise.all(
              calls.map(async (call) => {
                try {
                  const rawResult = await onExecuteLiveToolCallRef.current!(call);
                  const resultCopy = { ...rawResult };
                  const capturedB64 =
                    typeof resultCopy.imageBase64 === 'string' ? resultCopy.imageBase64 : '';
                  if (capturedB64 && openRef.current && liveClientRef.current === client && client.isReady()) {
                    client.sendVideoFrame(capturedB64, 'image/jpeg');
                  }
                  delete resultCopy.imageBase64;
                  return { id: call.id, name: call.name, response: resultCopy };
                } catch (err) {
                  return {
                    id: call.id,
                    name: call.name,
                    response: { ok: false, error: err instanceof Error ? err.message : 'Erro ao executar ação.' },
                  };
                }
              })
            )
              .then((responses) => {
                if (openRef.current && liveClientRef.current === client) {
                  client.sendToolResult(responses);
                }
              })
              .finally(() => {
                setLiveToolPendingCount((c) => Math.max(0, c - 1));
              });
          },
          onDisconnected: (reason) => {
            if (!openRef.current || liveClientRef.current !== client) return;
            livePlayerRef.current?.interrupt();
            setLiveAiSpeaking(false);
            setLiveThinking(false);
            setLiveToolPendingCount(0);
            if (liveReconnectCountRef.current < MAX_LIVE_RECONNECTS) {
              liveReconnectCountRef.current += 1;
              const attempt = liveReconnectCountRef.current;
              setIsReconnecting(true);
              setLastError(`${reason} (${attempt}/${MAX_LIVE_RECONNECTS})`);
              reconnectTimerRef.current = window.setTimeout(() => {
                if (openRef.current) {
                  connectGeminiLiveRef.current(true);
                }
              }, attempt === 1 ? 800 : 1800);
            } else {
              switchToTurnFallback(
                `${reason || 'Conexão Live caiu.'} Alternando para modo voz + texto.`
              );
            }
          },
        }
      );
    },
    [engageAutoMicMute, switchToTurnFallback]
  );

  useEffect(() => {
    connectGeminiLiveRef.current = connectGeminiLive;
  }, [connectGeminiLive]);

  // Lifecycle tied strictly to [open] — initializes mic noise-filtered VAD, Live Audio/PCM & Live API
  useEffect(() => {
    if (!open) {
      openRef.current = false;
      inFlightRef.current = false;
      busyRef.current = false;
      transcriptRef.current = '';
      liveUserAccRef.current = '';
      liveAiAccRef.current = '';
      liveHistoryRuntimeRef.current = [];
      liveReconnectCountRef.current = 0;
      clearTimers();
      stopSpeaking();
      stopRecognition();
      stopMicAnalyser();
      liveClientRef.current?.destroy();
      liveClientRef.current = null;
      livePlayerRef.current?.close();
      livePlayerRef.current = null;
      setLiveTranscript('');
      setLiveAiReply('');
      setLastError('');
      manualMicMutedRef.current = false;
      autoMicMutedRef.current = false;
      micMutedRef.current = false;
      setManualMicMuted(false);
      setAutoMicMuted(false);
      setAiMuted(false);
      setLiveThinking(false);
      setLiveAiSpeaking(false);
      setLiveToolPendingCount(0);
      setIsReconnecting(false);
      setCallMode('connecting');
      return;
    }

    openRef.current = true;
    unlockAudioOutput();
    liveHistoryRuntimeRef.current = recentMessagesRef.current
      .filter((m) => m.content && !m.content.includes('```'))
      .slice(-20)
      .map((m) => ({
        role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: m.content,
      }));

    // Attempt Gemini Live API whenever active provider is Gemini (and desktop has key or web proxy is available)
    const canTryLive =
      activeProviderRef.current === 'free_gemini' &&
      (!isDesktopElectron() || Boolean(geminiKeyRef.current || hasGeminiKeyRef.current));

    if (canTryLive) {
      callModeRef.current = 'connecting';
      setCallMode('connecting');
      connectGeminiLiveRef.current(false);
    } else {
      callModeRef.current = 'turn';
      setCallMode('turn');
      startSmartListeningRef.current();
    }

    let cancelled = false;
    (async () => {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              channelCount: 1,
            },
          });
          if (cancelled || !openRef.current) {
            stream.getTracks().forEach((tr) => tr.stop());
            return;
          }
          streamRef.current = stream;
          syncMicHardwareTrack(micMutedRef.current);
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          ctx.resume().catch(() => {});
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          analyser.smoothingTimeConstant = 0.55;
          source.connect(analyser);

          // Real-time 16 kHz PCM capture node for Gemini Live API (with silent sink to avoid feedback)
          const processor = ctx.createScriptProcessor(2048, 1, 1);
          const silentGain = ctx.createGain();
          silentGain.gain.value = 0;
          source.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(ctx.destination);
          processorRef.current = processor;

          processor.onaudioprocess = (ev) => {
            if (cancelled || !openRef.current || micMutedRef.current) return;
            if (callModeRef.current !== 'live' || !liveClientRef.current?.isReady()) return;

            const inputData = ev.inputBuffer.getChannelData(0);
            const pcmB64 = resampleTo16kPcmBase64(inputData, ctx.sampleRate);
            if (!pcmB64) return;

            // Keep ~180ms pre-roll ring buffer (at 2048 @ 48kHz ~ 42ms/chunk -> 5 chunks)
            pcmPreRollRef.current.push(pcmB64);
            if (pcmPreRollRef.current.length > 5) {
              pcmPreRollRef.current.shift();
            }

            if (speechGateOpenRef.current) {
              liveClientRef.current.sendPcmBase64(pcmB64);
            }
          };

          const freqData = new Uint8Array(analyser.frequencyBinCount);

          const loop = () => {
            if (cancelled || !openRef.current) return;
            const now = performance.now();

            // Update Live PCM playback meter
            if (callModeRef.current === 'live' && livePlayerRef.current) {
              const lvl = livePlayerRef.current.getAudioLevel();
              setLiveAudioLevel(lvl);
            }

            if (!micMutedRef.current) {
              analyser.getByteFrequencyData(freqData);
              const speechEnergy = computeSpeechBandEnergy(freqData, ctx.sampleRate, analyser.fftSize);
              setMicLevel(speechEnergy);

              // Adaptive ambient noise floor during silence
              if (!speechDetectedRef.current && !aiSpeakingRef.current) {
                noiseFloorRef.current = Math.max(
                  0.014,
                  Math.min(0.11, noiseFloorRef.current * 0.95 + speechEnergy * 0.05)
                );
              }

              const startThresh = Math.max(0.068, noiseFloorRef.current * 2.35);
              const keepThresh = Math.max(0.048, noiseFloorRef.current * 1.85);
              const bargeInThresh = Math.max(0.115, noiseFloorRef.current * 3.0);

              if (aiSpeakingRef.current) {
                // Barge-in detector while AI is speaking
                if (speechEnergy > bargeInThresh) {
                  if (bargeInStartMsRef.current === 0) {
                    bargeInStartMsRef.current = now;
                  } else if (now - bargeInStartMsRef.current >= BARGE_IN_DEBOUNCE_MS) {
                    speechDetectedRef.current = true;
                    speechGateOpenRef.current = true;
                    lastVoiceMsRef.current = now;
                    liveEndOfTurnSentRef.current = false;
                    setIsUserSpeaking(true);
                    triggerBargeIn();
                  }
                } else {
                  bargeInStartMsRef.current = 0;
                }
              } else if (!inFlightRef.current) {
                bargeInStartMsRef.current = 0;
                const activeThresh = speechDetectedRef.current ? keepThresh : startThresh;

                if (speechEnergy > activeThresh) {
                  if (!speechDetectedRef.current) {
                    if (onsetStartMsRef.current === 0) {
                      onsetStartMsRef.current = now;
                    } else if (now - onsetStartMsRef.current >= ONSET_DEBOUNCE_MS) {
                      speechDetectedRef.current = true;
                      speechGateOpenRef.current = true;
                      liveEndOfTurnSentRef.current = false;
                      lastVoiceMsRef.current = now;
                      setIsUserSpeaking(true);
                      // Flush pre-roll to Live API immediately so first syllable is preserved
                      if (callModeRef.current === 'live' && liveClientRef.current?.isReady()) {
                        for (const frame of pcmPreRollRef.current) {
                          liveClientRef.current.sendPcmBase64(frame);
                        }
                        pcmPreRollRef.current = [];
                      }
                    }
                  } else {
                    lastVoiceMsRef.current = now;
                  }
                } else {
                  onsetStartMsRef.current = 0;
                  if (speechDetectedRef.current && now - lastVoiceMsRef.current >= END_OF_SPEECH_MS) {
                    speechDetectedRef.current = false;
                    speechGateOpenRef.current = false;
                    setIsUserSpeaking(false);

                    if (callModeRef.current === 'live') {
                      if (!liveEndOfTurnSentRef.current && liveClientRef.current?.isReady()) {
                        liveEndOfTurnSentRef.current = true;
                        setLiveThinking(true);
                        engageAutoMicMute();
                        if (liveScreenActiveRef.current && onGrabLiveScreenFrameRef.current) {
                          void onGrabLiveScreenFrameRef.current().then((b64) => {
                            if (b64 && openRef.current && liveClientRef.current?.isReady()) {
                              liveClientRef.current.sendVideoFrame(b64, 'image/jpeg');
                            }
                            if (openRef.current && liveClientRef.current?.isReady()) {
                              liveClientRef.current.sendEndOfTurn();
                            }
                          });
                        } else {
                          liveClientRef.current.sendEndOfTurn();
                        }
                      }
                    } else if (isDesktopElectron() && mediaSessionRef.current) {
                      engageAutoMicMute();
                      void flushAndSendRef.current();
                    }
                  }
                }
              }
            } else {
              setMicLevel(0);
              onsetStartMsRef.current = 0;
              bargeInStartMsRef.current = 0;
            }
            rafRef.current = requestAnimationFrame(loop);
          };
          rafRef.current = requestAnimationFrame(loop);
        }
      } catch {
        setLastError('Permita o acesso ao microfone para falar na ligação.');
      }
    })();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      cancelled = true;
      openRef.current = false;
      window.removeEventListener('keydown', onKey);
      clearTimers();
      stopRecognition();
      stopMicAnalyser();
      liveClientRef.current?.destroy();
      liveClientRef.current = null;
      livePlayerRef.current?.close();
      livePlayerRef.current = null;
    };
  }, [clearTimers, engageAutoMicMute, open, stopMicAnalyser, stopRecognition, syncMicHardwareTrack, triggerBargeIn]);

  // Auto-mute mic while AI is speaking or executing requested task; auto-release cleanly once finished
  useEffect(() => {
    if (!open) {
      if (autoUnmuteTimerRef.current !== null) {
        window.clearTimeout(autoUnmuteTimerRef.current);
        autoUnmuteTimerRef.current = null;
      }
      autoMicMutedRef.current = false;
      setAutoMicMuted(false);
      return;
    }

    if (aiBusyForMic) {
      engageAutoMicMute();
      return;
    }

    if (autoMicMutedRef.current) {
      if (autoUnmuteTimerRef.current !== null) {
        window.clearTimeout(autoUnmuteTimerRef.current);
      }
      autoUnmuteTimerRef.current = window.setTimeout(() => {
        autoUnmuteTimerRef.current = null;
        if (!openRef.current || aiBusyForMicRef.current) return;
        autoMicMutedRef.current = false;
        micMutedRef.current = manualMicMutedRef.current;
        setAutoMicMuted(false);
        syncMicHardwareTrack(manualMicMutedRef.current);
        if (
          callModeRef.current === 'turn' &&
          !manualMicMutedRef.current &&
          !busyRef.current &&
          !inFlightRef.current
        ) {
          startSmartListeningRef.current();
        }
      }, 240);
      return () => {
        if (autoUnmuteTimerRef.current !== null) {
          window.clearTimeout(autoUnmuteTimerRef.current);
          autoUnmuteTimerRef.current = null;
        }
      };
    }
  }, [aiBusyForMic, engageAutoMicMute, open, syncMicHardwareTrack]);

  // Safety guard: never leave mic auto-muted if Live API turn drops silently
  useEffect(() => {
    if (!open || callMode !== 'live' || !liveThinking || liveAiSpeaking || liveToolPendingCount > 0) {
      return;
    }
    const guardTimer = window.setTimeout(() => {
      if (openRef.current && callModeRef.current === 'live') {
        liveEndOfTurnSentRef.current = false;
        setLiveThinking(false);
      }
    }, 11000);
    return () => window.clearTimeout(guardTimer);
  }, [callMode, liveAiSpeaking, liveThinking, liveToolPendingCount, open]);

  // Turn-mode lifecycle: pause idle recognizer while AI speaks/thinks or mic muted; resume immediately after
  useEffect(() => {
    if (!open || callMode !== 'turn') return;
    if (isThinking || isAiSpeaking || isTranscribing || micMuted) {
      if (!inFlightRef.current) {
        stopRecognition();
      }
    } else if (!inFlightRef.current) {
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = window.setTimeout(() => {
        if (
          openRef.current &&
          !micMutedRef.current &&
          !busyRef.current &&
          !inFlightRef.current &&
          callModeRef.current === 'turn'
        ) {
          startSmartListeningRef.current();
        }
      }, 150);
      return () => {
        if (restartTimerRef.current !== null) {
          window.clearTimeout(restartTimerRef.current);
          restartTimerRef.current = null;
        }
      };
    }
  }, [callMode, isAiSpeaking, isThinking, isTranscribing, micMuted, open, stopRecognition]);

  // Stop AI voice when user hits "Mutar IA"
  useEffect(() => {
    if (!open) return;
    if (aiMuted) {
      stopSpeaking();
      livePlayerRef.current?.interrupt();
      setLiveAiSpeaking(false);
      onStopAiAudioRef.current();
    }
  }, [aiMuted, open]);

  // Muting the microphone sends whatever has already been spoken instead of throwing it away
  const handleToggleMicMute = useCallback(() => {
    unlockAudioOutput();
    if (manualMicMutedRef.current) {
      manualMicMutedRef.current = false;
      micMutedRef.current = autoMicMutedRef.current;
      setManualMicMuted(false);
      syncMicHardwareTrack(micMutedRef.current);
      if (callModeRef.current === 'turn' && !micMutedRef.current && !busyRef.current && !inFlightRef.current) {
        startSmartListeningRef.current();
      }
      return;
    }

    if (autoMicMutedRef.current) {
      // User explicitly tapped mic button while AI was speaking/busy -> interrupt & unlock mic now
      triggerBargeIn();
      return;
    }

    const hasSpokenLive =
      callModeRef.current === 'live' &&
      (speechDetectedRef.current ||
        speechGateOpenRef.current ||
        liveUserAccRef.current.trim().length > 0);
    const hasSpokenTurn =
      callModeRef.current === 'turn' &&
      (speechDetectedRef.current || transcriptRef.current.trim().length > 0);

    manualMicMutedRef.current = true;
    micMutedRef.current = true;
    setManualMicMuted(true);
    syncMicHardwareTrack(true);

    if (hasSpokenLive) {
      void flushAndSendRef.current(true);
    } else if (hasSpokenTurn) {
      void flushAndSendRef.current(true);
    } else {
      speechDetectedRef.current = false;
      speechGateOpenRef.current = false;
      setIsUserSpeaking(false);
    }
  }, [syncMicHardwareTrack, triggerBargeIn]);

  if (!open) return null;

  const effectiveIsSpeaking = callMode === 'live' ? liveAiSpeaking : isAiSpeaking;
  const effectiveIsThinking =
    callMode === 'live'
      ? (liveThinking || liveToolPendingCount > 0) && !liveAiSpeaking
      : isThinking || isTranscribing;
  const effectiveAiLevel = callMode === 'live' ? liveAudioLevel : aiAudioLevel;
  const activeEnergy = effectiveIsSpeaking
    ? effectiveAiLevel
    : isUserSpeaking || micLevel > 0.06
      ? micLevel
      : 0;

  const displayedReply = (callMode === 'live' ? liveAiReply : lastAiReply) || '';
  const combinedError = lastError || voiceError || '';

  // Explicit 3-state call readout: Ouvindo / Pensando / Falando
  const primaryPhase: 'listening' | 'thinking' | 'speaking' = effectiveIsSpeaking
    ? 'speaking'
    : effectiveIsThinking
      ? 'thinking'
      : 'listening';

  const statusText = isReconnecting
    ? t.statusReconnecting
    : manualMicMuted
      ? t.statusMicMuted
      : isTranscribing
        ? t.statusTranscribing
        : effectiveIsThinking
          ? liveStatus || t.statusThinkingFast
          : effectiveIsSpeaking
            ? aiMuted
              ? t.statusAiMutedSpeaking
              : t.statusAiSpeaking
            : isUserSpeaking
              ? t.statusListeningUser
              : t.statusReadySpeak;

  const sphereLabel = effectiveIsSpeaking
    ? t.sphereInterrupt
    : isUserSpeaking
      ? t.sphereSendNow
      : effectiveIsThinking
        ? t.sphereWait
        : t.sphereListening;

  const modeBadge =
    callMode === 'live'
      ? t.callLiveTag
      : callMode === 'connecting'
        ? t.statusThinkingFast
        : t.callFallbackTag;

  const voiceLabel =
    callMode === 'live'
      ? `${liveModelActive || 'Gemini Live'}${voiceName ? ` · ${voiceName}` : ''}`
      : voiceProvider === 'browser'
        ? t.voiceBrowser
        : `${
            voiceProvider === 'gemini_voice'
              ? 'Gemini Vozes'
              : voiceProvider === 'cartesia'
                ? 'Cartesia'
                : 'ElevenLabs'
          }${voiceName ? ` · ${voiceName}` : ''}`;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#070709] px-6 py-8 text-[#F2F3F5]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex w-full max-w-3xl items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold tracking-tight text-white">
            {t.callTitle}
          </h2>
          <p className="mt-0.5 truncate text-xs text-[#8C94A0]">
            {modelName} · {voiceLabel} · {modeBadge}
            {liveScreenActive ? ` · ${t.seeingScreen}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onCloseRef.current()}
          className="rounded-lg border border-[#2A2D35] bg-[#16171A] px-3.5 py-2 text-xs font-medium text-[#D0D5DD] transition-colors hover:bg-[#22252C] hover:text-white whitespace-nowrap shrink-0"
        >
          {t.backToChat}
        </button>
      </div>

      {/* Original Blood-Red Vortex Particle Sphere (Canvas 2D) */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 w-full max-w-2xl">
        <VortexCallSphere
          energy={activeEnergy}
          color={sphereColor}
          isAiSpeaking={effectiveIsSpeaking && !aiMuted}
          isUserSpeaking={isUserSpeaking}
          isThinking={effectiveIsThinking}
          micMuted={micMuted}
          label={sphereLabel}
          ariaLabel={t.sphereAria}
          onClick={() => {
            unlockAudioOutput();
            if (effectiveIsSpeaking) {
              triggerBargeIn();
            } else if (
              speechDetectedRef.current ||
              transcriptRef.current.trim() ||
              liveUserAccRef.current.trim()
            ) {
              void flushAndSendRef.current(false);
            }
          }}
        />

        {/* Explicit 3-State Phase Indicator: Ouvindo · Pensando · Falando */}
        <div
          className="mt-7 flex items-center gap-1 rounded-lg border border-[#23262E] bg-[#111216] p-1 text-xs font-medium"
          aria-live="polite"
        >
          <span
            className={`flex items-center gap-1.5 rounded-md px-3 py-1 transition-colors ${
              primaryPhase === 'listening' && !micMuted
                ? 'bg-[#E53935]/20 text-white border border-[#E53935]/50'
                : 'text-[#737B87]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                primaryPhase === 'listening' && !micMuted ? 'bg-[#EF4444]' : 'bg-[#3B404B]'
              }`}
            />
            {t.callStateListening}
          </span>
          <span
            className={`flex items-center gap-1.5 rounded-md px-3 py-1 transition-colors ${
              primaryPhase === 'thinking' || isReconnecting
                ? 'bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/40'
                : 'text-[#737B87]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                primaryPhase === 'thinking' || isReconnecting ? 'bg-[#F59E0B]' : 'bg-[#3B404B]'
              }`}
            />
            {isReconnecting ? t.callStateReconnecting : t.callStateThinking}
          </span>
          <span
            className={`flex items-center gap-1.5 rounded-md px-3 py-1 transition-colors ${
              primaryPhase === 'speaking'
                ? 'bg-[#E53935]/25 text-[#FCA5A5] border border-[#E53935]/60'
                : 'text-[#737B87]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                primaryPhase === 'speaking' ? 'bg-[#F87171]' : 'bg-[#3B404B]'
              }`}
            />
            {t.callStateSpeaking}
          </span>
        </div>

        {/* Waveform bars reflecting live voice tone */}
        <div className="mt-4 flex h-7 items-center justify-center gap-1.5" aria-hidden="true">
          {[0.55, 0.85, 1.0, 0.72, 0.95, 0.65, 0.88, 0.58, 0.76].map((factor, idx) => (
            <span
              key={idx}
              className="w-1.5 rounded-full bg-[#E53935] transition-transform duration-75"
              style={{
                height: '26px',
                transform: `scaleY(${Math.max(0.18, Math.min(1, activeEnergy * factor * 1.45)).toFixed(2)})`,
                opacity: activeEnergy > 0.04 ? 0.95 : 0.35,
              }}
            />
          ))}
        </div>

        <p className="mt-3 text-sm font-medium text-[#DCE0E8]">{statusText}</p>

        {liveTranscript && (
          <p className="mt-2 max-w-lg text-center text-sm text-[#A4ACB8]">“{liveTranscript}”</p>
        )}

        {displayedReply && (!liveTranscript || Boolean(combinedError)) && (
          <div className="mt-3 w-full max-w-xl rounded-lg border border-[#23262F] bg-[#111318] px-4 py-2.5 text-center">
            {combinedError && (
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                {t.callTextReplyLabel}
              </p>
            )}
            <p className="text-sm leading-relaxed text-[#E2E6ED]">
              {displayedReply.replace(/```[\s\S]*?```/g, '[código no chat]').slice(0, 320)}
            </p>
          </div>
        )}

        {combinedError && (
          <div className="mt-3 max-w-md rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-3.5 py-2 text-center text-xs text-[#FCA5A5]">
            {combinedError}
          </div>
        )}
      </div>

      {/* Call Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleToggleMicMute}
          className={`flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            micMuted
              ? 'border-[#E53935]/60 bg-[#E53935]/20 text-[#FCA5A5]'
              : 'border-[#2E323A] bg-[#16171A] text-[#E4E7EC] hover:bg-[#22252C]'
          }`}
        >
          {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span>{micMuted ? t.micMuted : t.muteMic}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !aiMuted;
            setAiMuted(next);
            window.dispatchEvent(new CustomEvent('vortex-ai-mute', { detail: next }));
          }}
          className={`flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            aiMuted
              ? 'border-[#E53935]/60 bg-[#E53935]/20 text-[#FCA5A5]'
              : 'border-[#2E323A] bg-[#16171A] text-[#E4E7EC] hover:bg-[#22252C]'
          }`}
        >
          {aiMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span>{aiMuted ? t.aiMuted : t.muteAi}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            livePlayerRef.current?.interrupt();
            onCloseRef.current();
          }}
          className="flex items-center gap-2 rounded-full bg-[#DC2626] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#B91C1C] whitespace-nowrap shrink-0"
        >
          <PhoneOff className="h-4 w-4" />
          <span>{t.endCall}</span>
        </button>
      </div>
    </div>
  );
};
