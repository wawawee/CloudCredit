import { useEffect, useRef, useState } from 'react';
import {
  FileAudio,
  Loader2,
  Mic,
  Plus,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { SpotlightCard } from './SpotlightCard.tsx';

interface AudioTranscribeViewProps {
  onMatchTranscriptInCatalog: (transcript: string) => void;
  onExtractDealFromTranscript: (transcript: string) => void;
}

function float32ToBase64Pcm16(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function AudioTranscribeView({
  onMatchTranscriptInCatalog,
  onExtractDealFromTranscript,
}: AudioTranscribeViewProps) {
  // Live streaming transcription state (gemini-3.5-transcribe-live)
  const [isRecording, setIsRecording] = useState(false);
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'listening'>('idle');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [liveError, setLiveError] = useState<string | null>(null);

  // Uploaded audio file transcription state (gemini-3.5-transcribe)
  const [uploading, setUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const isRecordingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopLiveRecording = () => {
    isRecordingRef.current = false;
    setIsRecording(false);
    setLiveStatus('idle');

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopLiveRecording();
    };
  }, []);

  const startLiveRecording = async () => {
    setLiveError(null);
    setLiveStatus('connecting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/transcribe`);
      wsRef.current = ws;

      ws.onopen = () => {
        const audioCtx = new AudioContext({ sampleRate: 16000 });
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        isRecordingRef.current = true;
        setIsRecording(true);
        setLiveStatus('listening');

        processor.onaudioprocess = (event) => {
          if (!isRecordingRef.current || ws.readyState !== WebSocket.OPEN) return;
          const channelData = event.inputBuffer.getChannelData(0);
          const base64Pcm = float32ToBase64Pcm16(channelData);
          ws.send(JSON.stringify({ audio: base64Pcm }));
        };

        source.connect(processor);
        processor.connect(audioCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            interimTranscript?: string;
            transcript?: string;
            error?: string;
          };
          if (msg.error) {
            setLiveError(msg.error);
            stopLiveRecording();
            return;
          }
          if (msg.interimTranscript) {
            setInterimTranscript(msg.interimTranscript);
          }
          if (msg.transcript) {
            setFinalTranscript((prev) =>
              prev ? `${prev.trim()} ${msg.transcript!.trim()}` : msg.transcript!.trim(),
            );
            setInterimTranscript('');
          }
        } catch {
          // ignore non-json frame
        }
      };

      ws.onerror = () => {
        setLiveError('Kunde inte ansluta till live-transkriberingstjänsten.');
        stopLiveRecording();
      };

      ws.onclose = () => {
        if (isRecordingRef.current) {
          stopLiveRecording();
        }
      };
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? `Mikrofonåtkomst nekades eller misslyckades: ${err.message}`
          : 'Kunde inte starta mikrofoninspelning.',
      );
      stopLiveRecording();
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setUploadError(null);
    setUploading(true);
    setUploadedFileName(file.name);

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const str = typeof reader.result === 'string' ? reader.result : '';
          resolve(str.includes(',') ? str.split(',')[1] : str);
        };
        reader.onerror = () => reject(new Error('Kunde inte läsa ljudfilen.'));
        reader.readAsDataURL(file);
      });

      const response = await fetch('/api/transcribe/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: base64,
          mimeType: file.type || 'audio/mp3',
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Transkriberingen misslyckades.');
      }
      if (data.transcript) {
        setFinalTranscript((prev) =>
          prev ? `${prev.trim()}\n\n${data.transcript.trim()}` : data.transcript.trim(),
        );
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Kunde inte transkribera ljudfilen.');
    } finally {
      setUploading(false);
    }
  };

  const combinedText = [finalTranscript, interimTranscript].filter(Boolean).join(' ').trim();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
          Röstsök &amp; ljudtranskribering för deals
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
          Tala in vad ditt DevOps-team behöver i realtid, eller ladda upp ett poddavsnitt/ljudklipp med sponsorkoder för att extrahera och matcha erbjudanden direkt.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Live Microphone Streaming (gemini-3.5-transcribe-live) */}
        <SpotlightCard className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                Live-mikrofon i realtid
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Strömmar 16 kHz PCM-ljud direkt till Gemini 3.5 Transcribe Live (svenska &amp; engelska).
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {liveStatus === 'listening'
                ? 'Lyssnar…'
                : liveStatus === 'connecting'
                  ? 'Ansluter…'
                  : 'Redo'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {!isRecording ? (
              <button
                type="button"
                onClick={() => void startLiveRecording()}
                disabled={liveStatus === 'connecting'}
                className="btn-luxe-primary inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] disabled:opacity-60 transition-colors"
              >
                {liveStatus === 'connecting' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
                Starta live-transkribering
              </button>
            ) : (
              <button
                type="button"
                onClick={stopLiveRecording}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-red-700 dark:bg-rose-600 text-white hover:bg-red-800 dark:hover:bg-rose-500 transition-colors"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stoppa inspelning
              </button>
            )}
          </div>

          {liveError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-500/30 text-xs text-red-800 dark:text-rose-200">
              {liveError}
            </div>
          )}
        </SpotlightCard>

        {/* Card 2: Pre-recorded Audio File Upload (gemini-3.5-transcribe) */}
        <SpotlightCard className="p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Transkribera ljudklipp eller poddsegment
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Ladda upp MP3, WAV, WebM eller M4A (t.ex. ett sponsorsegment eller röstanteckning) till Gemini 3.5 Transcribe.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/mp3,audio/mpeg,audio/wav,audio/webm,audio/ogg,audio/mp4,audio/m4a,audio/flac"
            onChange={(e) => void handleUploadFile(e)}
            className="hidden"
          />

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.09] disabled:opacity-60 transition-colors"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#0369A1] dark:text-sky-400" />
              ) : (
                <FileAudio className="w-4 h-4 text-[#0369A1] dark:text-sky-400" />
              )}
              {uploading ? 'Transkriberar fil…' : 'Välj ljudfil'}
            </button>
            {uploadedFileName && !uploading && (
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {uploadedFileName}
              </span>
            )}
          </div>

          {uploadError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-500/30 text-xs text-red-800 dark:text-rose-200">
              {uploadError}
            </div>
          )}
        </SpotlightCard>
      </div>

      {/* Transcript Workspace & One-click Deal Actions */}
      <SpotlightCard className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
            Transkriberad text
          </h2>
          {combinedText && (
            <button
              type="button"
              onClick={() => {
                setFinalTranscript('');
                setInterimTranscript('');
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-rose-400 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Rensa
            </button>
          )}
        </div>

        <textarea
          rows={6}
          value={finalTranscript}
          onChange={(e) => setFinalTranscript(e.target.value)}
          aria-label="Transkriberad text"
          placeholder="Här visas din transkriberade röst eller ljudfil. Du kan även redigera texten innan du söker eller extraherar ett erbjudande..."
          className="w-full rounded-lg border border-slate-300 dark:border-white/[0.1] bg-slate-50/50 dark:bg-[#070B13] px-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-[#070B13] focus:border-[#0369A1] dark:focus:border-sky-400"
        />

        {interimTranscript && (
          <p className="text-xs text-slate-500 dark:text-slate-400 italic">
            Pågående tal: {interimTranscript}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={!combinedText}
            onClick={() => onMatchTranscriptInCatalog(combinedText)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Matcha mot deal-katalogen (AI)
          </button>

          <button
            type="button"
            disabled={!combinedText}
            onClick={() => onExtractDealFromTranscript(combinedText)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.09] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
            Extrahera som nytt erbjudande
          </button>
        </div>
      </SpotlightCard>
    </div>
  );
}
