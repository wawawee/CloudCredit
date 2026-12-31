import { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Globe,
  Loader2,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  ChatMessageItem,
  ChatModelId,
  LiveVerificationResult,
  UserProfile,
} from '../types/deals.ts';
import { authFetch } from '../lib/firebase.ts';
import { MarkdownContent } from './MarkdownContent.tsx';
import { SpotlightCard } from './SpotlightCard.tsx';

interface AdvisorViewProps {
  profile: UserProfile;
  isSignedIn: boolean;
  messages: ChatMessageItem[];
  onMessagesChange: (next: ChatMessageItem[]) => void;
}

const MODEL_OPTIONS: Array<{ id: ChatModelId; label: string; description: string }> = [
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    description: 'Standard för rådgivning & Google Sök',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    description: 'Snabbast svar, lägst latens',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    description: 'Komplex stack- & sekvenseringsplanering',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    description: 'Djupanalys av avtalsvillkor & kostnadsfällor',
  },
];

const STARTER_PROMPTS = [
  'Sekvensera molnkrediter för ett svenskt bootstrapped AB i 24 månader utan kostnadsfällor.',
  'Jämför E2B, Modal och Sweden AI Factory (Mimer) för ett litet AI-agentteam.',
  'Vilka dolda kostnadsfällor finns i AWS Activate, Google Scale år 2 och Azure?',
];

export function AdvisorView({
  profile,
  isSignedIn,
  messages,
  onMessagesChange,
}: AdvisorViewProps) {
  const [model, setModel] = useState<ChatModelId>('gemini-helium');
  const [useGoogleSearch, setUseGoogleSearch] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live Google Search quick-discovery panel
  const [liveQuery, setLiveQuery] = useState('');
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveResult, setLiveResult] = useState<LiveVerificationResult | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    const userMsg: ChatMessageItem = {
      id: `local-u-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    onMessagesChange(nextHistory);
    setInput('');
    setSending(true);
    setError(null);

    try {
      const payload = {
        model,
        message: text,
        useGoogleSearch,
        profile,
        history: messages.map((m) => ({ role: m.role, content: m.content })),
      };

      const response = isSignedIn
        ? await authFetch('/api/chat', {
            method: 'POST',
            body: JSON.stringify(payload),
          })
        : await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Kunde inte få svar från rådgivaren.');
      }

      const assistantMsg: ChatMessageItem = {
        id: `local-a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        model: data.modelUsed,
        sources: data.sources,
        createdAt: new Date().toISOString(),
      };
      onMessagesChange([...nextHistory, assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chatten misslyckades.');
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    setError(null);
    if (isSignedIn) {
      try {
        await authFetch('/api/chat/history', { method: 'DELETE' });
      } catch {
        // continue local clear
      }
    }
    onMessagesChange([]);
  };

  const handleLiveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveQuery.trim() || liveLoading) return;
    setLiveLoading(true);
    setLiveError(null);
    try {
      const response = await fetch('/api/deals/verify-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: liveQuery.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Google Sök-förfrågan misslyckades.');
      }
      setLiveResult(data.verification);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Kunde inte söka just nu.');
    } finally {
      setLiveLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
          Deal-rådgivare &amp; Live Google Sök
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Ställ följdfrågor om din kredittaktik med valfri Gemini-modell, eller gör direkt verifierad webbsökning efter färska välkomsterbjudanden.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Left 2 columns: Multi-turn Gemini Chatbot */}
        <div className="xl:col-span-2 specular-top bg-white dark:bg-[#0D121D]/90 border border-slate-200 dark:border-white/[0.08] rounded-xl backdrop-blur-sm flex flex-col h-[640px] overflow-hidden">
          {/* Chat toolbar */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="chat-model-select" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Modell:
              </label>
              <select
                id="chat-model-select"
                value={model}
                onChange={(e) => setModel(e.target.value as ChatModelId)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
              >
                {MODEL_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} — {opt.description}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={useGoogleSearch}
                  onChange={(e) => setUseGoogleSearch(e.target.checked)}
                  className="rounded border-slate-300 dark:border-white/20 dark:bg-[#070B13] text-[#0369A1] dark:text-sky-400"
                />
                Google Sök-förankring
              </label>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-rose-400 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Rensa tråd
              </button>
            )}
          </div>

          {/* Scrollable message thread */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                    Fråga din DevOps- och kreditrådgivare
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Rådgivaren känner till hela din deal-katalog, din svenska bolagsprofil och vanliga molnfällor (egress, kortkrav och omvänd moms).
                  </p>
                </div>
                <div className="w-full space-y-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleSend(prompt)}
                      className="w-full text-left px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] rounded-lg transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-4 py-3 ${
                      msg.role === 'user'
                        ? 'btn-luxe-primary bg-[#0369A1] text-white text-sm'
                        : 'bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/[0.08] pb-1.5">
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            Deal-rådgivare
                          </span>
                          {msg.model && <span className="font-mono">{msg.model}</span>}
                        </div>
                        <MarkdownContent content={msg.content} />
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08]">
                            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                              Verifierade webbkällor
                            </p>
                            <ul className="space-y-1">
                              {msg.sources.map((src) => (
                                <li key={src.url}>
                                  <a
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] text-[#0369A1] dark:text-sky-400 hover:underline break-all"
                                  >
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                    <span>{src.title || src.url}</span>
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pl-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0369A1] dark:text-sky-400" />
                <span>Genererar svar med {model}…</span>
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          {error && (
            <div className="mx-4 mb-2 p-2.5 rounded-lg bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-500/30 text-xs text-red-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {/* Chat input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-3.5 border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0A0F1A]/80 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              aria-label="Meddelande till rådgivaren"
              placeholder="Ställ en fråga om molnkrediter, villkor eller sekvensering…"
              className="flex-1 rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20 dark:focus:ring-sky-400/25 focus:border-[#0369A1] dark:focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Skicka meddelande"
              className="btn-luxe-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Skicka
            </button>
          </form>
        </div>

        {/* Right column: Dedicated Live Google Search Deal Discovery (gemini-helium + google_search) */}
        <SpotlightCard className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#0369A1] dark:text-sky-400" />
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Live Google Sök-radar
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Sök i realtid via Gemini Helium + Google Search Grounding efter dagens färskaste välkomstkrediter, prissidor och skaparkoder.
          </p>

          <form onSubmit={handleLiveSearch} className="space-y-2.5">
            <input
              type="text"
              value={liveQuery}
              onChange={(e) => setLiveQuery(e.target.value)}
              aria-label="Sök färska erbjudanden via Google Sök"
              placeholder="t.ex. 'Fireship sponsor codes 2026' eller 'Neon Postgres startup credits'"
              className="w-full rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={liveLoading || !liveQuery.trim()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-50 transition-colors"
            >
              {liveLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Globe className="w-3.5 h-3.5" />
              )}
              {liveLoading ? 'Söker webben…' : 'Sök live med Google'}
            </button>
          </form>

          {liveError && (
            <p className="text-xs text-red-700 dark:text-rose-200 bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-500/30 rounded-lg p-3">
              {liveError}
            </p>
          )}

          {liveResult && (
            <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-3 max-h-[380px] overflow-y-auto pr-1">
              <MarkdownContent content={liveResult.summary} />
              {liveResult.sources.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08]">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">Källor</p>
                  <ul className="space-y-1">
                    {liveResult.sources.map((src) => (
                      <li key={src.url}>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[#0369A1] dark:text-sky-400 hover:underline break-all"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span>{src.title || src.url}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </SpotlightCard>
      </div>
    </div>
  );
}
