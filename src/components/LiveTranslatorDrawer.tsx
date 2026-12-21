import { useCallback, useEffect, useRef, useState } from 'react';
import { Languages, Mic, MicOff, Square, X } from 'lucide-react';

interface LiveTranslatorDrawerProps {
  onClose: () => void;
}

const LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'it', label: 'Italian' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'zh', label: 'Chinese' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ar', label: 'Arabic' },
  { code: 'en', label: 'English' },
];

const VOICES = ['', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr', 'Aoede'];

function float32ToBase64Pcm16(input: Float32Array): string {
  const bytes = new Uint8Array(input.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < input.length; i++) {
    const clamped = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = Math.floor(binary.length / 2);
  const out = new Float32Array(new ArrayBuffer(len * 4));
  for (let i = 0; i < len; i++) {
    const lo = binary.charCodeAt(i * 2);
    const hi = binary.charCodeAt(i * 2 + 1);
    let sample = lo | (hi << 8);
    if (sample >= 0x8000) sample -= 0x10000;
    out[i] = sample / 0x8000;
  }
  return out;
}

export function LiveTranslatorDrawer({ onClose }: LiveTranslatorDrawerProps) {
  const [targetLang, setTargetLang] = useState('es');
  const [voice, setVoice] = useState('Zephyr');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inputTranscript, setInputTranscript] = useState('');
  const [outputTranscript, setOutputTranscript] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  const stopSession = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => undefined);
      micCtxRef.current = null;
    }
    if (playCtxRef.current) {
      playCtxRef.current.close().catch(() => undefined);
      playCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
    nextStartTimeRef.current = 0;
  }, []);

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  const schedulePcmPlayback = useCallback((base64Audio: string) => {
    const ctx = playCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }
    const samples = base64Pcm16ToFloat32(base64Audio);
    if (samples.length === 0) return;
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
  }, []);

  const startSession = useCallback(async () => {
    stopSession();
    setErrorMsg(null);
    setInputTranscript('');
    setOutputTranscript('');
    setStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const micCtx = new AudioCtx({ sampleRate: 16000 });
      const playCtx = new AudioCtx({ sampleRate: 24000 });
      micCtxRef.current = micCtx;
      playCtxRef.current = playCtx;
      nextStartTimeRef.current = playCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({ target: targetLang });
      if (voice) qs.set('voice', voice);
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live-translate?${qs.toString()}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            text?: string;
            audio?: string;
            message?: string;
          };
          if (msg.type === 'ready') {
            setStatus('live');
          } else if (msg.type === 'inputTranscript' && msg.text) {
            setInputTranscript((prev) => `${prev}${msg.text}`);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            setOutputTranscript((prev) => `${prev}${msg.text}`);
          } else if (msg.type === 'audio' && msg.audio) {
            schedulePcmPlayback(msg.audio);
          } else if (msg.type === 'interrupted') {
            if (playCtxRef.current) {
              nextStartTimeRef.current = playCtxRef.current.currentTime;
            }
          } else if (msg.type === 'error') {
            setErrorMsg(msg.message || 'Live translation failed.');
            setStatus('error');
            stopSession();
          } else if (msg.type === 'closed') {
            setStatus((cur) => (cur === 'error' ? 'error' : 'idle'));
            stopSession();
          }
        } catch {
          // Ignore malformed payloads
        }
      };

      ws.onerror = () => {
        setErrorMsg('Unable to connect to the live translation bridge.');
        setStatus('error');
        stopSession();
      };

      ws.onclose = () => {
        setStatus((cur) => (cur === 'error' ? 'error' : 'idle'));
      };

      const source = micCtx.createMediaStreamSource(stream);
      const processor = micCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      processor.onaudioprocess = (ev) => {
        if (wsRef.current?.readyState !== WebSocket.OPEN) return;
        const input = ev.inputBuffer.getChannelData(0);
        const pcm = float32ToBase64Pcm16(input);
        wsRef.current.send(JSON.stringify({ audio: pcm }));
      };
      source.connect(processor);
      processor.connect(micCtx.destination);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Microphone access denied.');
      setStatus('error');
      stopSession();
    }
  }, [schedulePcmPlayback, stopSession, targetLang, voice]);

  return (
    <div
      className="fixed right-3 top-20 sm:right-4 z-30 w-[min(340px,92vw)] mt-panel-elevated rounded-2xl p-4 pointer-events-auto space-y-3"
      role="dialog"
      aria-label="Live Voice Translator"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Languages className="w-4 h-4 text-sky-300" />
          <h3 className="text-sm font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
            Live Voice Translator
          </h3>
        </div>
        <button
          type="button"
          onClick={() => {
            stopSession();
            onClose();
          }}
          aria-label="Close live translator"
          className="p-1 text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-[11px] text-slate-300 leading-relaxed">
        Speak into your microphone for real-time speech-to-speech translation via the server live bridge.
      </p>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="translator-lang" className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1">
            Target Language
          </label>
          <select
            id="translator-lang"
            disabled={status === 'live' || status === 'connecting'}
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="w-full rounded-lg px-2 py-1.5 text-xs text-white bg-slate-900 border border-slate-600/50 outline-none disabled:opacity-50"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="translator-voice" className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1">
            Output Voice
          </label>
          <select
            id="translator-voice"
            disabled={status === 'live' || status === 'connecting'}
            value={voice}
            onChange={(e) => setVoice(e.target.value)}
            className="w-full rounded-lg px-2 py-1.5 text-xs text-white bg-slate-900 border border-slate-600/50 outline-none disabled:opacity-50"
          >
            {VOICES.map((v) => (
              <option key={v || 'auto'} value={v}>
                {v || 'Auto Match'}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          if (status === 'live' || status === 'connecting') {
            stopSession();
            setStatus('idle');
          } else {
            void startSession();
          }
        }}
        className={`w-full py-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
          status === 'live' || status === 'connecting'
            ? 'bg-rose-500/25 border border-rose-400/50 text-rose-200 hover:bg-rose-500/35'
            : 'mt-btn-primary'
        }`}
      >
        {status === 'live' ? (
          <>
            <Square className="w-3.5 h-3.5 fill-current" /> Stop Translating
          </>
        ) : status === 'connecting' ? (
          <>
            <Mic className="w-3.5 h-3.5 animate-pulse" /> Connecting…
          </>
        ) : (
          <>
            <Mic className="w-3.5 h-3.5" /> Start Live Translation
          </>
        )}
      </button>

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-400/30 text-[11px] text-rose-200 flex items-start gap-2">
          <MicOff className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {(inputTranscript || outputTranscript) && (
        <div className="space-y-2 pt-1 border-t border-slate-700/50 max-h-40 overflow-y-auto mt-scroll">
          {inputTranscript && (
            <div className="text-[11px] text-slate-300">
              <span className="font-semibold text-slate-400 uppercase tracking-wider text-[9px] block">Heard</span>
              {inputTranscript}
            </div>
          )}
          {outputTranscript && (
            <div className="text-[11px] text-sky-200">
              <span className="font-semibold text-sky-400 uppercase tracking-wider text-[9px] block">Translation</span>
              {outputTranscript}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
