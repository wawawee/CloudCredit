import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type {
  ResearchStatusResponse,
  SavedResearchReport,
  UserProfile,
} from '../types/deals.ts';
import { authFetch } from '../lib/firebase.ts';
import { MarkdownContent } from './MarkdownContent.tsx';
import { SpotlightCard } from './SpotlightCard.tsx';
import { ProjectExplorerView } from './ProjectExplorerView.tsx';

const DEEP_RESEARCH_SUBMODE_KEY = 'grantr_deep_research_mode_v1';

interface DeepResearchViewProps {
  profile: UserProfile;
  isSignedIn: boolean;
  savedReports: SavedResearchReport[];
  initialProjectText?: string;
  onRequestSignIn: () => void;
  onReportSaved: (report: SavedResearchReport) => void;
  onImportFinding: (rawText: string, sourceHint: string) => void;
}

const RESEARCH_PRESETS = [
  {
    label: 'Svenskt AB — GPU & Molnkrediter utan VC',
    prompt:
      'Jämför aktuella molnkrediter och GPU-program för ett nystartat svenskt bootstrapped AB utan riskkapital: AWS Activate Founders, Microsoft for Startups, Google Start, Cloudflare for Startups, OVHcloud, Modal och Sweden AI Factory (Mimer). Kontrollera eventuella nya regeländringar och deadlines.',
  },
  {
    label: 'Kreatörskoder för AI-kodverktyg & DevOps',
    prompt:
      'Kartlägg aktuella välkomsterbjudanden och sponsorkoder från tech-kreatörer (Fireship, NetworkChuck, Theo, DevOps & AI Toolkit) samt nyhetsbrev (TLDR DevOps/AI, Console.dev) för AI-kodgranskare, agentsandlådor, CI/CD och VPS.',
  },
  {
    label: 'Svenska & EU-bidrag för DevOps & Cybersäkerhet',
    prompt:
      'Undersök öppna och kommande svenska och europeiska bidrag samt kostnadsfria beräkningsresurser (Vinnova, NCSC/NCC-SE, EuroHPC, AI Sweden) som kan finansiera molninfrastruktur, cybersäkerhet eller AI-utveckling för ett litet svenskt teknikbolag.',
  },
];

export function DeepResearchView({
  profile,
  isSignedIn,
  savedReports,
  initialProjectText,
  onRequestSignIn,
  onReportSaved,
  onImportFinding,
}: DeepResearchViewProps) {
  const [subMode, setSubMode] = useState<'explorer' | 'autonomous'>(() => {
    try {
      return window.localStorage.getItem(DEEP_RESEARCH_SUBMODE_KEY) === 'autonomous'
        ? 'autonomous'
        : 'explorer';
    } catch {
      return 'explorer';
    }
  });
  const [topic, setTopic] = useState('');
  const [starting, setStarting] = useState(false);
  const [activeQuery, setActiveQuery] = useState('');
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [statusData, setStatusData] = useState<ResearchStatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [viewingSaved, setViewingSaved] = useState<SavedResearchReport | null>(null);

  const handleSelectSubMode = (next: 'explorer' | 'autonomous') => {
    setSubMode(next);
    try {
      window.localStorage.setItem(DEEP_RESEARCH_SUBMODE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, []);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const pollOnce = async (id: string) => {
    try {
      const response = await fetch(`/api/research/${encodeURIComponent(id)}`);
      const data = (await response.json()) as ResearchStatusResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || 'Kunde inte läsa forskningsstatus.');
      }
      setStatusData(data);
      if (data.status === 'completed' || data.status === 'failed') {
        stopPolling();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Statuskontroll misslyckades.');
      stopPolling();
    }
  };

  const handleStartResearch = async (customTopic?: string) => {
    const queryText = (customTopic ?? topic).trim();
    if (queryText.length < 8) {
      setError('Beskriv forskningsuppdraget med minst 8 tecken.');
      return;
    }

    stopPolling();
    setViewingSaved(null);
    setStarting(true);
    setSavedSuccess(false);
    setError(null);
    setStatusData(null);
    setActiveQuery(queryText);

    try {
      const response = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: queryText, profile }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Kunde inte starta Deep Research-agenten.');
      }

      const id = data.interactionId as string;
      setInteractionId(id);
      setStatusData({
        interactionId: id,
        status: data.status || 'in_progress',
        thoughts: [],
        searches: [],
        reportMarkdown: '',
        citations: [],
      });

      await pollOnce(id);
      pollTimerRef.current = window.setInterval(() => {
        void pollOnce(id);
      }, 4500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deep Research misslyckades.');
    } finally {
      setStarting(false);
    }
  };

  const handleSaveReport = async () => {
    if (!statusData || !statusData.reportMarkdown) return;
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await authFetch('/api/research/saved', {
        method: 'POST',
        body: JSON.stringify({
          query: activeQuery,
          interactionId: statusData.interactionId,
          reportMarkdown: statusData.reportMarkdown,
          citations: statusData.citations,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Kunde inte spara djupanalysen.');
      }
      setSavedSuccess(true);
      onReportSaved(data.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte spara rapporten.');
    } finally {
      setSaving(false);
    }
  };

  const isRunning = statusData?.status === 'in_progress';

  return (
    <div className="space-y-4">
      {/* Compact mode switcher inside existing Djupanalys section */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
            {subMode === 'explorer'
              ? 'Projektutforskaren'
              : 'Autonom djupanalys av deals & program'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5 max-w-2xl">
            {subMode === 'explorer'
              ? 'Interaktiv forskningskarta som utmanar din projektidé och hittar billigare spår — fungerar utan vald utlysning.'
              : 'Kör Gemini Deep Research-agenten i bakgrunden för att självständigt söka webben, jämföra villkor och sammanställa källbelagda rapporter.'}
          </p>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-100/90 dark:bg-[#0B101B] shrink-0"
          role="tablist"
          aria-label="Välj läge i Djupanalys"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'explorer'}
            onClick={() => handleSelectSubMode('explorer')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              subMode === 'explorer'
                ? 'bg-white dark:bg-sky-500/20 text-[#0369A1] dark:text-sky-200 font-semibold shadow-xs border border-sky-200/70 dark:border-sky-400/30'
                : 'border border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
            }`}
          >
            Projektutforskaren
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'autonomous'}
            onClick={() => handleSelectSubMode('autonomous')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              subMode === 'autonomous'
                ? 'bg-white dark:bg-sky-500/20 text-[#0369A1] dark:text-sky-200 font-semibold shadow-xs border border-sky-200/70 dark:border-sky-400/30'
                : 'border border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
            }`}
          >
            Autonom djupanalys
          </button>
        </div>
      </div>

      {subMode === 'explorer' ? (
        <ProjectExplorerView initialProjectText={initialProjectText} />
      ) : (
        <div className="space-y-6">

      {/* Research Mission Input */}
      <SpotlightCard className="p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Snabbuppdrag:</span>
          {RESEARCH_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setTopic(preset.prompt)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.09] hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleStartResearch();
          }}
          className="space-y-3"
        >
          <label htmlFor="deep-research-input" className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
            Forskningsuppdrag
          </label>
          <textarea
            id="deep-research-input"
            rows={3}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Beskriv vilka molnleverantörer, AI-verktyg, sponsorkoder eller svenska bidrag agenten ska kartlägga och jämföra..."
            className="w-full rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20 dark:focus:ring-sky-400/25 focus:border-[#0369A1] dark:focus:border-sky-400"
          />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Profil skickas med automatiskt: {profile.entityType === 'swedish_ab' ? 'Svenskt AB' : profile.entityType} · {profile.fundingStage}
            </span>
            <button
              type="submit"
              disabled={starting || isRunning}
              className="btn-luxe-primary inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {starting || isRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {starting
                ? 'Startar agent…'
                : isRunning
                  ? 'Forskning pågår…'
                  : 'Starta djupanalys'}
            </button>
          </div>
        </form>

        {error && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50 dark:bg-rose-950/40 text-xs text-red-800 dark:text-rose-200">
            {error}
          </div>
        )}
      </SpotlightCard>

      {/* Live Proof-of-Work Progress & Completed Report */}
      {statusData && !viewingSaved && (
        <div className="specular-top bg-white dark:bg-[#0D121D]/90 border border-slate-200 dark:border-white/[0.08] rounded-xl backdrop-blur-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-white/[0.03]">
            <div className="flex items-center gap-2.5">
              {isRunning ? (
                <Loader2 className="w-4 h-4 text-[#0369A1] dark:text-sky-400 animate-spin" />
              ) : statusData.status === 'completed' ? (
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <Search className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              )}
              <span className="text-sm font-semibold text-slate-950 dark:text-white">
                {isRunning
                  ? 'Deep Research söker källor och analyserar villkor…'
                  : statusData.status === 'completed'
                    ? 'Djupanalys klar'
                    : 'Djupanalys avbruten'}
              </span>
            </div>

            {statusData.status === 'completed' && statusData.reportMarkdown && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const citationList = statusData.citations
                      .slice(0, 6)
                      .map((c) => `- ${c.title || c.url}: ${c.url}`)
                      .join('\n');
                    const payload = [
                      `Djupanalys-uppdrag: ${activeQuery}`,
                      statusData.reportMarkdown.slice(0, 2600),
                      citationList ? `Källor:\n${citationList}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n\n');
                    onImportFinding(payload, 'Deep Research-rapport');
                  }}
                  className="btn-luxe-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Importera fynd till katalog
                </button>

                <button
                  type="button"
                  onClick={handleSaveReport}
                  disabled={saving || savedSuccess}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.09] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : savedSuccess ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <BookmarkPlus className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
                  )}
                  {savedSuccess ? 'Sparad i PostgreSQL' : 'Spara rapport'}
                </button>
              </div>
            )}
          </div>

          <div className="p-5 space-y-5">
            {/* Live Reasoning & Search Steps */}
            {(statusData.thoughts.length > 0 || statusData.searches.length > 0) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-white/[0.08]">
                {statusData.thoughts.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Arbetssteg och resonemang ({statusData.thoughts.length})
                    </h3>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {statusData.thoughts.map((t, idx) => (
                        <p
                          key={idx}
                          className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] rounded-lg p-2.5"
                        >
                          {t}
                        </p>
                      ))}
                    </div>
                  </div>
                )}

                {statusData.searches.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Genomförda webbsökningar ({statusData.searches.length})
                    </h3>
                    <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {statusData.searches.map((q, idx) => (
                        <li
                          key={idx}
                          className="text-xs font-mono text-slate-700 dark:text-sky-200 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] rounded-lg px-2.5 py-1.5"
                        >
                          {q}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {statusData.error && (
              <div className="p-3.5 rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50 dark:bg-rose-950/40 text-xs text-red-800 dark:text-rose-200">
                {statusData.error}
              </div>
            )}

            {isRunning && !statusData.reportMarkdown && (
              <div className="py-6 text-center space-y-2">
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  Agenten samlar in och korsgranskar källor. Detta tar vanligtvis 1–3 minuter.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Resultat och resonemang uppdateras automatiskt var 4:e sekund (ID: {interactionId?.slice(0, 14)}…).
                </p>
              </div>
            )}

            {statusData.reportMarkdown && (
              <div className="space-y-5">
                <MarkdownContent content={statusData.reportMarkdown} />

                {statusData.citations.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08]">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                      Citerade källor ({statusData.citations.length})
                    </h3>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {statusData.citations.map((src) => (
                        <li key={src.url}>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-[#0369A1] dark:text-sky-400 hover:underline break-all"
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
      )}

      {/* Viewing a previously saved report */}
      {viewingSaved && (
        <div className="specular-top bg-white dark:bg-[#0D121D]/90 border border-slate-200 dark:border-white/[0.08] rounded-xl backdrop-blur-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-4 bg-slate-50/70 dark:bg-white/[0.03]">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {viewingSaved.createdAt.slice(0, 10)}
              </p>
              <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white mt-0.5">
                {viewingSaved.query}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const citationList = viewingSaved.citations
                    .slice(0, 6)
                    .map((c) => `- ${c.title || c.url}: ${c.url}`)
                    .join('\n');
                  const payload = [
                    `Sparad djupanalys: ${viewingSaved.query}`,
                    viewingSaved.reportMarkdown.slice(0, 2600),
                    citationList ? `Källor:\n${citationList}` : '',
                  ]
                    .filter(Boolean)
                    .join('\n\n');
                  onImportFinding(payload, 'Sparad Deep Research-rapport');
                }}
                className="btn-luxe-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Importera fynd
              </button>
              <button
                type="button"
                onClick={() => setViewingSaved(null)}
                className="text-xs font-medium text-[#0369A1] dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
              >
                Stäng sparad rapport
              </button>
            </div>
          </div>
          <div className="p-5 space-y-5">
            <MarkdownContent content={viewingSaved.reportMarkdown} />
            {viewingSaved.citations.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08]">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">Källor</h3>
                <ul className="space-y-1">
                  {viewingSaved.citations.map((c) => (
                    <li key={c.url}>
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[#0369A1] dark:text-sky-400 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span>{c.title || c.url}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Saved Research Reports Archive */}
      <SpotlightCard className="p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
          Sparade djupanalyser ({savedReports.length})
        </h2>
        {!isSignedIn ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Logga in med Google för att spara och komma åt tidigare djupanalyser mellan sessioner.
          </p>
        ) : savedReports.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inga sparade rapporter ännu. Starta en djupanalys ovan och klicka på “Spara rapport” när den är klar.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06] border-t border-slate-100 dark:border-white/[0.06]">
            {savedReports.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => setViewingSaved(rep)}
                className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-white/[0.04] px-2 -mx-2 rounded-lg transition-colors"
              >
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
                  {rep.query}
                </span>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  {rep.createdAt.slice(0, 10)}
                </span>
              </button>
            ))}
          </div>
        )}
      </SpotlightCard>
        </div>
      )}
    </div>
  );
}
