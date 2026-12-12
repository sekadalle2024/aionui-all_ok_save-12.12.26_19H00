import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Database, Mic, MicOff, PanelLeftClose, Radio, Send, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { ragApi } from '../api';
import LogoShootingStar from './LogoShootingStar';

export type VoiceOrbState = 'idle' | 'listening' | 'thinking' | 'speaking';
export type VoiceTransportMode = 'gemini_live' | 'standard';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface GeminiLiveWsMessage {
  type: 'ready' | 'audio' | 'inputTranscript' | 'outputTranscript' | 'interrupted' | 'interactionStatus' | 'toolStatus' | 'error' | 'closed';
  audio?: string;
  mimeType?: string;
  text?: string;
  status?: string;
  toolName?: string;
  message?: string;
}

export interface AgentVoiceSlideProps {
  open: boolean;
  onToggleOpen: (open: boolean) => void;
  agentTitle: string;
  isBusy: boolean;
  lastAgentReply?: string;
  onSubmitVoicePrompt: (text: string) => Promise<string | void>;
}

const BAR_WEIGHTS = [0.28, 0.42, 0.65, 0.82, 0.54, 0.91, 0.72, 0.98, 0.62, 0.85, 0.94, 0.76, 1.0, 0.84, 0.92, 0.68, 0.96, 0.79, 0.88, 0.56, 0.81, 0.64, 0.45, 0.3];

function float32ToPcm16Base64(samples: Float32Array): string {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export const AgentVoiceSlide: React.FC<AgentVoiceSlideProps> = ({ open, onToggleOpen, agentTitle, isBusy, lastAgentReply, onSubmitVoicePrompt }) => {
  const [transportMode, setTransportMode] = useState<VoiceTransportMode>('gemini_live');
  const [orbState, setOrbState] = useState<VoiceOrbState>('idle');
  const [mutedSpeech, setMutedSpeech] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [liveOutputTranscript, setLiveOutputTranscript] = useState('');
  const [ragLookupActive, setRagLookupActive] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [waveTick, setWaveTick] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [voiceHint, setVoiceHint] = useState<string>('Mode Gemini Live prêt — appuyez sur le micro pour parler');

  // Refs to prevent stale closures inside Web Audio / WebSocket callbacks
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeAudioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const rafRef = useRef<number | null>(null);
  const transcriptRef = useRef('');
  const mutedRef = useRef(mutedSpeech);

  useEffect(() => {
    mutedRef.current = mutedSpeech;
  }, [mutedSpeech]);

  const effectiveState: VoiceOrbState = isBusy ? 'thinking' : orbState;

  useEffect(() => {
    if (effectiveState === 'idle' && !liveConnected) return undefined;
    const interval = window.setInterval(() => {
      setWaveTick((t) => (t + 1) % 360);
    }, 75);
    return () => window.clearInterval(interval);
  }, [effectiveState, liveConnected]);

  const stopQueuedLiveAudio = useCallback(() => {
    activeAudioSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    });
    activeAudioSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const stopAudioMonitor = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (outputAudioCtxRef.current) {
      stopQueuedLiveAudio();
      void outputAudioCtxRef.current.close().catch(() => undefined);
      outputAudioCtxRef.current = null;
    }
    setMicLevel(0);
  }, [stopQueuedLiveAudio]);

  const closeGeminiLiveSession = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore WS close errors
      }
      wsRef.current = null;
    }
    stopAudioMonitor();
    setLiveConnected(false);
    setRagLookupActive(false);
    setOrbState('idle');
  }, [stopAudioMonitor]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      closeGeminiLiveSession();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [closeGeminiLiveSession]);

  const playPcm24kChunk = useCallback((base64Audio: string) => {
    if (mutedRef.current || !base64Audio) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!outputAudioCtxRef.current || outputAudioCtxRef.current.state === 'closed') {
      outputAudioCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      nextStartTimeRef.current = 0;
    }
    const outCtx = outputAudioCtxRef.current;
    if (outCtx.state === 'suspended') {
      void outCtx.resume().catch(() => undefined);
    }

    const floatSamples = pcm16Base64ToFloat32(base64Audio);
    if (floatSamples.length === 0) return;

    const audioBuffer = outCtx.createBuffer(1, floatSamples.length, 24000);
    audioBuffer.getChannelData(0).set(floatSamples);

    const source = outCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outCtx.destination);

    const startTime = Math.max(outCtx.currentTime, nextStartTimeRef.current);
    nextStartTimeRef.current = startTime + audioBuffer.duration;
    activeAudioSourcesRef.current.add(source);
    setOrbState('speaking');

    source.onended = () => {
      activeAudioSourcesRef.current.delete(source);
      if (activeAudioSourcesRef.current.size === 0) {
        setOrbState((prev) => (prev === 'speaking' ? 'listening' : prev));
      }
    };
    source.start(startTime);
  }, []);

  const speakResponse = useCallback(
    (text: string) => {
      if (mutedSpeech || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setOrbState('idle');
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'fr-FR';
        utterance.rate = 1.02;
        utterance.onstart = () => setOrbState('speaking');
        utterance.onend = () => setOrbState('idle');
        utterance.onerror = () => setOrbState('idle');
        setOrbState('speaking');
        window.speechSynthesis.speak(utterance);
      } catch {
        setOrbState('idle');
      }
    },
    [mutedSpeech]
  );

  const sendTranscriptToAgent = useCallback(
    async (prompt: string) => {
      const clean = prompt.trim();
      if (!clean) {
        setOrbState('idle');
        return;
      }
      setOrbState('thinking');
      setVoiceHint('Analyse et réponse en cours…');
      try {
        const reply = await onSubmitVoicePrompt(clean);
        if (typeof reply === 'string' && reply.trim()) {
          setLiveOutputTranscript(reply);
          setVoiceHint('Réponse vocale prête');
          speakResponse(reply);
        } else {
          setOrbState('idle');
          setVoiceHint('Appuyez sur le micro pour continuer');
        }
      } catch {
        setOrbState('idle');
        setVoiceHint('Impossible de joindre l’agent pour le moment');
      }
    },
    [onSubmitVoicePrompt, speakResponse]
  );

  const startStandardListening = useCallback(async () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const updateLevel = () => {
            analyser.getByteFrequencyData(data);
            const avg = data.reduce((s, v) => s + v, 0) / Math.max(1, data.length);
            setMicLevel(Math.min(1, avg / 95));
            rafRef.current = requestAnimationFrame(updateLevel);
          };
          updateLevel();
        }
      } catch {
        // Microphone blocked in iframe or unavailable
      }
    }

    if (!RecognitionCtor) {
      setOrbState('listening');
      setVoiceHint('Reconnaissance vocale navigateur indisponible — saisissez votre phrase ci-dessous');
      return;
    }

    try {
      const rec = new RecognitionCtor();
      rec.lang = 'fr-FR';
      rec.continuous = false;
      rec.interimResults = true;
      transcriptRef.current = '';
      setLiveTranscript('');
      setOrbState('listening');
      setVoiceHint('Écoute vocale standard active… parlez maintenant');

      rec.onresult = (ev) => {
        let finalText = '';
        let interimText = '';
        for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
          const chunk = ev.results[i][0]?.transcript || '';
          if (ev.results[i].isFinal) finalText += chunk;
          else interimText += chunk;
        }
        const combined = (finalText || interimText).trim();
        transcriptRef.current = combined;
        setLiveTranscript(combined);
        if (finalText.trim()) {
          try {
            rec.stop();
          } catch {
            // Ignore stop error
          }
        }
      };

      rec.onerror = () => {
        stopAudioMonitor();
        setOrbState('idle');
        setVoiceHint('Micro bloqué ou non détecté — utilisez la zone texte ci-dessous');
      };

      rec.onend = () => {
        stopAudioMonitor();
        const remaining = transcriptRef.current.trim();
        if (remaining) {
          transcriptRef.current = '';
          void sendTranscriptToAgent(remaining);
        } else {
          setOrbState((prev) => (prev === 'listening' ? 'idle' : prev));
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      stopAudioMonitor();
      setOrbState('idle');
      setVoiceHint('Impossible de démarrer la reconnaissance vocale');
    }
  }, [sendTranscriptToAgent, stopAudioMonitor]);

  const startGeminiLiveSession = useCallback(async () => {
    closeGeminiLiveSession();
    setLiveTranscript('');
    setLiveOutputTranscript('');
    setOrbState('thinking');
    setVoiceHint('Connexion à Gemini Live API & Serveur MCP…');

    try {
      const wsUrl = ragApi.getGeminiLiveWsUrl();
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      let micStarted = false;

      const startMicStreaming = async () => {
        if (micStarted || !navigator.mediaDevices?.getUserMedia) return;
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          mediaStreamRef.current = stream;
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (!AudioCtx) return;

          const inputCtx = new AudioCtx({ sampleRate: 16000 });
          audioCtxRef.current = inputCtx;
          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          source.connect(processor);
          processor.connect(inputCtx.destination);

          processor.onaudioprocess = (ev) => {
            const socket = wsRef.current;
            if (!socket || socket.readyState !== WebSocket.OPEN) return;
            const inputData = ev.inputBuffer.getChannelData(0);
            let sumSq = 0;
            for (let i = 0; i < inputData.length; i += 1) {
              sumSq += inputData[i] * inputData[i];
            }
            const rms = Math.sqrt(sumSq / Math.max(1, inputData.length));
            setMicLevel(Math.min(1, rms * 6));
            const base64 = float32ToPcm16Base64(inputData);
            socket.send(JSON.stringify({ type: 'audio', audio: base64 }));
          };
          micStarted = true;
        } catch {
          setVoiceHint('Session Gemini Live connectée (micro bloqué — écrivez votre message ci-dessous)');
        }
      };

      ws.onmessage = (event) => {
        let msg: GeminiLiveWsMessage;
        try {
          msg = JSON.parse(String(event.data || '{}')) as GeminiLiveWsMessage;
        } catch {
          return;
        }

        if (msg.type === 'ready') {
          setLiveConnected(true);
          setOrbState('listening');
          setVoiceHint('Gemini Live actif — parlez naturellement ou posez une question');
          void startMicStreaming();
          return;
        }

        if (msg.type === 'audio' && msg.audio) {
          playPcm24kChunk(msg.audio);
          return;
        }

        if (msg.type === 'inputTranscript' && msg.text) {
          setLiveTranscript((prev) => `${prev} ${msg.text || ''}`.trim());
          return;
        }

        if (msg.type === 'outputTranscript' && msg.text) {
          setLiveOutputTranscript((prev) => `${prev} ${msg.text || ''}`.trim());
          return;
        }

        if (msg.type === 'interrupted') {
          stopQueuedLiveAudio();
          setOrbState('listening');
          return;
        }

        if (msg.type === 'interactionStatus') {
          if (msg.status === 'in_progress') {
            setOrbState((prev) => (prev === 'speaking' ? 'speaking' : 'thinking'));
          } else if (activeAudioSourcesRef.current.size === 0) {
            setOrbState('listening');
          }
          return;
        }

        if (msg.type === 'toolStatus') {
          if (msg.status === 'running') {
            setRagLookupActive(true);
            setVoiceHint('Consultation de la documentation E-Audit (MCP RAG)…');
          } else {
            setRagLookupActive(false);
            setVoiceHint('Gemini Live actif — parlez naturellement');
          }
          return;
        }

        if (msg.type === 'error') {
          closeGeminiLiveSession();
          setTransportMode('standard');
          setVoiceHint(msg.message ? `${msg.message} — bascule en mode vocal standard` : 'Gemini Live indisponible — bascule en mode vocal standard');
          return;
        }

        if (msg.type === 'closed') {
          closeGeminiLiveSession();
          setVoiceHint('Session Gemini Live terminée');
        }
      };

      ws.onerror = () => {
        closeGeminiLiveSession();
        setTransportMode('standard');
        setVoiceHint('WebSocket Gemini Live indisponible — mode vocal standard prêt');
      };

      ws.onclose = () => {
        setLiveConnected(false);
        stopAudioMonitor();
        setOrbState((prev) => (prev === 'idle' ? 'idle' : 'idle'));
      };
    } catch {
      closeGeminiLiveSession();
      setTransportMode('standard');
      setVoiceHint('Impossible d’ouvrir Gemini Live — utilisez le mode standard');
    }
  }, [closeGeminiLiveSession, playPcm24kChunk, stopAudioMonitor, stopQueuedLiveAudio]);

  const stopListening = useCallback(
    (submitPending = false) => {
      if (liveConnected || wsRef.current) {
        closeGeminiLiveSession();
        setVoiceHint('Session Gemini Live arrêtée');
        return;
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
      stopAudioMonitor();
      const pending = transcriptRef.current.trim();
      transcriptRef.current = '';
      if (submitPending && pending) {
        void sendTranscriptToAgent(pending);
      } else {
        setOrbState('idle');
        setVoiceHint('Appuyez sur le micro pour parler');
      }
    },
    [closeGeminiLiveSession, liveConnected, sendTranscriptToAgent, stopAudioMonitor]
  );

  const startListening = useCallback(async () => {
    if (transportMode === 'gemini_live') {
      await startGeminiLiveSession();
    } else {
      await startStandardListening();
    }
  }, [startGeminiLiveSession, startStandardListening, transportMode]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualInput.trim();
    if (!clean || isBusy) return;
    setManualInput('');
    setLiveTranscript(clean);
    if (liveConnected && wsRef.current?.readyState === WebSocket.OPEN) {
      setLiveOutputTranscript('');
      setOrbState('thinking');
      wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
      return;
    }
    await sendTranscriptToAgent(clean);
  };

  if (!open) {
    return (
      <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
        <div className='flex flex-col items-center gap-3'>
          <button type='button' onClick={() => onToggleOpen(true)} title='Déplier Discussion vocale' className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'>
            <ChevronRight className='w-3.5 h-3.5' />
          </button>
          <Radio className='w-4 h-4 text-[var(--cp-accent-bg)]' />
          <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap' style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
            Discussion vocale
          </span>
        </div>
        <button type='button' onClick={() => onToggleOpen(true)} title='Ouvrir le mode vocal' className='w-7 h-7 rounded-lg cp-accent-btn flex items-center justify-center cursor-pointer'>
          <Mic className='w-3.5 h-3.5' />
        </button>
      </aside>
    );
  }

  const isWaveActive = effectiveState === 'listening' || effectiveState === 'speaking' || effectiveState === 'thinking';
  const amplitudeBoost = effectiveState === 'listening' ? Math.max(0.45, micLevel * 1.4) : effectiveState === 'speaking' ? 0.92 : effectiveState === 'thinking' ? 0.55 : 0.16;
  const displayReply = liveOutputTranscript || lastAgentReply || '';

  return (
    <aside className='w-[330px] sm:w-[370px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
      {/* Header */}
      <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
        <div className='flex items-center gap-2 min-w-0'>
          <Radio className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
          <div className='min-w-0'>
            <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Discussion vocale</div>
            <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>{agentTitle}</div>
          </div>
        </div>
        <div className='flex items-center gap-1 shrink-0'>
          <button
            type='button'
            onClick={() => {
              if (liveConnected) closeGeminiLiveSession();
              setTransportMode((prev) => (prev === 'gemini_live' ? 'standard' : 'gemini_live'));
              setVoiceHint(transportMode === 'gemini_live' ? 'Mode vocal standard sélectionné' : 'Mode Gemini Live prêt — appuyez sur le micro');
            }}
            title={transportMode === 'gemini_live' ? 'Gemini Live API actif (temps réel + MCP)' : 'Mode vocal standard navigateur'}
            className='px-2 py-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[10px] font-medium text-[var(--cp-text-secondary)] flex items-center gap-1 cursor-pointer'
          >
            <Sparkles className='w-3 h-3 text-[var(--cp-accent-bg)]' />
            <span>{transportMode === 'gemini_live' ? 'Live' : 'Std'}</span>
          </button>
          <button
            type='button'
            onClick={() => {
              const nextMuted = !mutedSpeech;
              setMutedSpeech(nextMuted);
              if (nextMuted) {
                stopQueuedLiveAudio();
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
                setOrbState((s) => (s === 'speaking' ? (liveConnected ? 'listening' : 'idle') : s));
              }
            }}
            title={mutedSpeech ? 'Réactiver le son' : 'Couper le son de la réponse vocale'}
            className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'
          >
            {mutedSpeech ? <VolumeX className='w-3.5 h-3.5' /> : <Volume2 className='w-3.5 h-3.5' />}
          </button>
          <button type='button' onClick={() => onToggleOpen(false)} title='Replier Discussion vocale' className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'>
            <PanelLeftClose className='w-3.5 h-3.5' />
          </button>
        </div>
      </div>

      {/* ChatGPT-Voice-Style Orb Stage with Large Shooting Star & Acoustic Waves */}
      <div className='flex-1 min-h-0 flex flex-col justify-between p-4 bg-gradient-to-b from-[var(--cp-canvas-bg)]/40 via-[var(--cp-surface-bg)] to-[var(--cp-canvas-bg)]/60 overflow-y-auto'>
        <div className='text-center space-y-1'>
          <div className='text-xs font-semibold text-[var(--cp-text-primary)]'>{effectiveState === 'listening' ? (liveConnected ? 'Gemini Live à l’écoute…' : 'Écoute en cours…') : effectiveState === 'thinking' ? 'Réflexion de l’agent…' : effectiveState === 'speaking' ? 'L’agent vous répond…' : 'Mode vocal prêt'}</div>
          <p className='text-[11px] text-[var(--cp-text-muted)] leading-snug'>{voiceHint}</p>
          {ragLookupActive && (
            <div className='inline-flex items-center gap-1.5 mt-1 px-2.5 py-0.5 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[10px] font-medium text-[var(--cp-text-secondary)]'>
              <Database className='w-3 h-3 text-[var(--cp-accent-bg)] animate-pulse' />
              <span>Consultation base E-Audit (MCP)…</span>
            </div>
          )}
        </div>

        {/* Center Shooting Star Orb + Layered Expanding Waves */}
        <div className='relative flex items-center justify-center py-8 my-2'>
          <div
            aria-hidden='true'
            className={`absolute rounded-full border transition-all duration-300 ${effectiveState === 'listening' ? 'border-amber-400/45 animate-ping' : effectiveState === 'speaking' ? 'border-sky-400/45 animate-ping' : 'border-[var(--cp-border-subtle)]/40'}`}
            style={{
              width: `${176 + amplitudeBoost * 44}px`,
              height: `${176 + amplitudeBoost * 44}px`,
              animationDuration: effectiveState === 'speaking' ? '1.8s' : '2.4s',
            }}
          />
          <div
            aria-hidden='true'
            className='absolute rounded-full border transition-all duration-150'
            style={{
              width: `${160 + (isWaveActive ? Math.sin(waveTick * 0.25) * 12 + amplitudeBoost * 24 : 8)}px`,
              height: `${160 + (isWaveActive ? Math.sin(waveTick * 0.25) * 12 + amplitudeBoost * 24 : 8)}px`,
              borderColor: effectiveState === 'speaking' ? 'rgba(56, 189, 248, 0.45)' : 'rgba(245, 158, 11, 0.35)',
              boxShadow: isWaveActive ? '0 0 36px rgba(245, 158, 11, 0.22)' : '0 0 18px rgba(245, 158, 11, 0.08)',
            }}
          />
          <div
            aria-hidden='true'
            className='absolute rounded-full transition-all duration-200'
            style={{
              width: '150px',
              height: '150px',
              background: effectiveState === 'speaking' ? 'radial-gradient(circle, rgba(56,189,248,0.18) 0%, rgba(245,158,11,0.08) 55%, transparent 75%)' : 'radial-gradient(circle, rgba(245,158,11,0.20) 0%, rgba(234,88,12,0.06) 55%, transparent 75%)',
            }}
          />

          <div
            onClick={() => {
              if (liveConnected || effectiveState === 'listening') stopListening(true);
              else if (effectiveState === 'idle') void startListening();
            }}
            role='button'
            tabIndex={0}
            aria-label={liveConnected || effectiveState === 'listening' ? 'Arrêter la session vocale' : 'Démarrer la discussion vocale'}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (liveConnected || effectiveState === 'listening') stopListening(true);
                else if (effectiveState === 'idle') void startListening();
              }
            }}
            className='relative z-10 cursor-pointer transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98] rounded-full'
          >
            <LogoShootingStar size='xl' />
          </div>
        </div>

        {/* Dynamic Sound Wave Equalizer */}
        <div className='space-y-3'>
          <div className='h-12 flex items-center justify-center gap-1 px-2' aria-hidden='true'>
            {BAR_WEIGHTS.map((weight, idx) => {
              const phase = waveTick * 0.32 + idx * 0.48;
              const wave = isWaveActive ? 0.35 + 0.65 * Math.abs(Math.sin(phase)) : 0.14;
              const heightPct = Math.max(12, Math.min(100, Math.round(weight * wave * amplitudeBoost * 105)));
              return (
                <span
                  key={idx}
                  className='w-1 rounded-full transition-all duration-100'
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: effectiveState === 'speaking' ? '#38bdf8' : effectiveState === 'listening' ? '#f59e0b' : 'var(--cp-border-strong)',
                    opacity: isWaveActive ? 0.92 : 0.45,
                  }}
                />
              );
            })}
          </div>

          {/* Live Transcript / Last Agent Summary */}
          {(liveTranscript || displayReply) && (
            <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3 py-2 text-[11px] space-y-1 max-h-28 overflow-y-auto'>
              {liveTranscript && (
                <div className='text-[var(--cp-text-primary)] font-medium' title={liveTranscript}>
                  Vous : « {liveTranscript} »
                </div>
              )}
              {displayReply && <div className='text-[var(--cp-text-muted)] line-clamp-3'>{displayReply}</div>}
            </div>
          )}

          {/* Primary Mic Toggle + Fallback Spoken Prompt Input */}
          <div className='flex items-center justify-center gap-2.5'>
            {liveConnected || effectiveState === 'listening' ? (
              <button type='button' onClick={() => stopListening(true)} className='inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 text-xs font-semibold shadow-sm cursor-pointer'>
                <MicOff className='w-4 h-4' />
                <span>{liveConnected ? 'Quitter Live' : 'Terminer'}</span>
              </button>
            ) : (
              <button type='button' disabled={isBusy} onClick={() => void startListening()} className='inline-flex items-center gap-2 rounded-full cp-accent-btn px-5 py-2.5 text-xs font-semibold shadow-sm disabled:opacity-45 cursor-pointer'>
                <Mic className='w-4 h-4' />
                <span>{transportMode === 'gemini_live' ? 'Démarrer Gemini Live' : 'Parler à l’agent'}</span>
              </button>
            )}
          </div>

          <form onSubmit={(e) => void handleManualSubmit(e)} className='flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5'>
            <input type='text' value={manualInput} onChange={(e) => setManualInput(e.target.value)} placeholder={liveConnected ? 'Envoyer un message texte dans Live…' : 'Ou poser une question vocale…'} className='flex-1 min-w-0 bg-transparent text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none' />
            <button type='submit' disabled={!manualInput.trim() || isBusy} aria-label='Envoyer commande vocale' className='p-1.5 rounded-lg cp-accent-btn disabled:opacity-40 cursor-pointer shrink-0'>
              <Send className='w-3.5 h-3.5' />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
};

export default AgentVoiceSlide;
