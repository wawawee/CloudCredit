import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  GitMerge,
  HelpCircle,
  Lightbulb,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BRANCH_TRIGGER_LABELS,
  type BranchTriggerKind,
  type ExplorerNode,
  type SavedProjectNote,
} from '../types/explorer.ts';

interface ExplorerNodeInspectorProps {
  node: ExplorerNode | null;
  allNodes: ExplorerNode[];
  savedNotes: SavedProjectNote[];
  isNewlyAdded: boolean;
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
  onExploreFollowUp: (
    parentId: string,
    question: string,
    targetTemplateId?: string,
    triggerKind?: BranchTriggerKind
  ) => void;
  onSaveNote: (
    nodeId: string,
    text: string,
    category: SavedProjectNote['category']
  ) => void;
}

export function ExplorerNodeInspector({
  node,
  allNodes,
  savedNotes,
  isNewlyAdded,
  onClose,
  onSelectNode,
  onExploreFollowUp,
  onSaveNote,
}: ExplorerNodeInspectorProps) {
  const [editedFollowUps, setEditedFollowUps] = useState<Record<string, string>>({});
  const [customQuestion, setCustomQuestion] = useState('');
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!node) return;
    const initial: Record<string, string> = {};
    for (const fu of node.suggestedFollowUps) {
      initial[fu.id] = fu.question;
    }
    setEditedFollowUps(initial);
    setCustomQuestion('');
    bodyScrollRef.current?.scrollTo({ top: 0 });
  }, [node]);

  useEffect(() => {
    if (!node) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [node, onClose]);

  if (!node) return null;

  const isNoteSaved = (text: string) =>
    savedNotes.some((n) => n.nodeId === node.id && n.text === text.trim());

  const mergedSourceNodes = (node.mergedFromNodeIds ?? [])
    .map((id) => allNodes.find((n) => n.id === id))
    .filter((n): n is ExplorerNode => Boolean(n));

  const handleSubmitCustomQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customQuestion.trim();
    if (!trimmed) return;
    onExploreFollowUp(node.id, trimmed, undefined, 'egen_fraga');
    setCustomQuestion('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={node.question}
    >
      <aside
        className="w-full max-w-[540px] h-full bg-white dark:bg-[#0B0D12] border-l border-slate-200 dark:border-white/[0.1] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-start justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-white/[0.02]">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
              <span className="text-sky-700 dark:text-sky-300 uppercase tracking-wider font-semibold">
                {BRANCH_TRIGGER_LABELS[node.triggerKind]}
              </span>
              {isNewlyAdded && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-400/25">
                  Ny sedan sist
                </span>
              )}
              {node.needsReconsideration && (
                <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-400/25">
                  Omprövas
                </span>
              )}
              <span className="text-slate-400 dark:text-slate-500">· Demodata</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
              {node.question}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <span className="font-medium text-slate-700 dark:text-slate-300">Varför spåret uppstod:</span>{' '}
              {node.whyEmerged}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors shrink-0"
            aria-label="Stäng sidopanel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div
          ref={bodyScrollRef}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-5 text-sm"
        >
          {/* Reconsideration banner if measurement choice changed prior conclusion */}
          {node.needsReconsideration && node.reconsiderationNote && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300/80 dark:border-amber-400/30 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Tidigare slutsats behöver omprövas
              </div>
              <p className="text-xs text-amber-900/90 dark:text-amber-100/90 leading-relaxed">
                {node.reconsiderationNote}
              </p>
            </div>
          )}

          {/* 1. Kort svar + Vad betyder det för mitt projekt? */}
          <div className="grid grid-cols-1 gap-3">
            <section className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/[0.08] space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Kort svar
              </h3>
              <p className="text-[13px] text-slate-900 dark:text-slate-100 leading-relaxed">
                {node.shortAnswer}
              </p>
            </section>

            <section className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-500/[0.08] border border-sky-200/80 dark:border-sky-400/25 space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                Vad betyder det för mitt projekt?
              </h3>
              <p className="text-[13px] text-slate-900 dark:text-slate-100 leading-relaxed">
                {node.projectImplication}
              </p>
            </section>
          </div>

          {/* Merged branches provenance */}
          {mergedSourceNodes.length > 0 && (
            <div className="p-3 rounded-lg bg-violet-50/70 dark:bg-violet-500/[0.08] border border-violet-200/80 dark:border-violet-400/25 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-900 dark:text-violet-200">
                <GitMerge className="w-3.5 h-3.5" />
                Sammanfogade fynd från flera grenar
              </div>
              <div className="flex flex-wrap gap-1.5">
                {mergedSourceNodes.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => onSelectNode(src.id)}
                    className="text-[11px] px-2 py-1 rounded bg-white/80 dark:bg-white/[0.06] border border-violet-200 dark:border-violet-400/25 text-violet-800 dark:text-violet-200 hover:underline text-left"
                  >
                    {src.shortLabel.replace('\n', ' ')}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Epistemic separation: Källfakta (demo) vs Slutsatser vs Idéer */}
          <div className="space-y-4 pt-1">
            {/* Källfakta */}
            <section className="space-y-2 border-l-2 border-slate-400 dark:border-slate-500 pl-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Källfakta &amp; belägg (lokal demo)
                </h3>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  Ej live-hämtat
                </span>
              </div>
              <ul className="space-y-2">
                {node.sourceFacts.map((fact) => {
                  const saved = isNoteSaved(fact.statement);
                  return (
                    <li
                      key={fact.id}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.07] space-y-1.5"
                    >
                      <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                        {fact.statement}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {fact.sourceLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSaveNote(node.id, fact.statement, 'kallfakta')}
                          disabled={saved}
                          className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded transition-colors ${
                            saved
                              ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
                          }`}
                        >
                          {saved ? (
                            <>
                              <BookmarkCheck className="w-3 h-3" /> Sparad
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3 h-3" /> Spara i anteckningar
                            </>
                          )}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Slutsatser */}
            <section className="space-y-2 border-l-2 border-sky-500 pl-3.5">
              <div className="flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Slutsatser (tolkning — inte automatiskt tillagd i projektet)
                </h3>
              </div>
              <ul className="space-y-1.5">
                {node.conclusions.map((c, idx) => {
                  const saved = isNoteSaved(c);
                  return (
                    <li
                      key={idx}
                      className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-sky-50/40 dark:bg-sky-500/[0.05] border border-sky-200/60 dark:border-sky-400/15"
                    >
                      <span className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                        {c}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSaveNote(node.id, c, 'slutsats')}
                        disabled={saved}
                        className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded transition-colors ${
                          saved
                            ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15'
                            : 'text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/15'
                        }`}
                      >
                        {saved ? (
                          <>
                            <BookmarkCheck className="w-3 h-3" /> Sparad
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="w-3 h-3" /> Spara
                          </>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Idéer */}
            {node.ideas.length > 0 && (
              <section className="space-y-2 border-l-2 border-emerald-500 pl-3.5">
                <div className="flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Idéer &amp; möjliga angreppssätt
                  </h3>
                </div>
                <ul className="space-y-1.5">
                  {node.ideas.map((idea, idx) => {
                    const saved = isNoteSaved(idea);
                    return (
                      <li
                        key={idx}
                        className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-emerald-50/40 dark:bg-emerald-500/[0.05] border border-emerald-200/60 dark:border-emerald-400/15"
                      >
                        <span className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                          {idea}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSaveNote(node.id, idea, 'ide')}
                          disabled={saved}
                          className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded transition-colors ${
                            saved
                              ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15'
                              : 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/15'
                          }`}
                        >
                          {saved ? (
                            <>
                              <BookmarkCheck className="w-3 h-3" /> Sparad
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3 h-3" /> Spara
                            </>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Motstridiga uppgifter */}
            {node.conflictingInfo.length > 0 && (
              <section className="space-y-1.5 border-l-2 border-amber-500 pl-3.5">
                <div className="flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Motstridiga uppgifter &amp; motargument
                  </h3>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-disc pl-4">
                  {node.conflictingInfo.map((ci, idx) => (
                    <li key={idx}>{ci}</li>
                  ))}
                </ul>
              </section>
            )}

            {/* Öppna frågor */}
            {node.openQuestions.length > 0 && (
              <section className="space-y-1.5 border-l-2 border-violet-400 pl-3.5">
                <div className="flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Öppna frågor
                  </h3>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-disc pl-4">
                  {node.openQuestions.map((oq, idx) => (
                    <li key={idx}>{oq}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Förslag på nästa undersökning (redigerbar!) */}
          {node.suggestedFollowUps.length > 0 && (
            <section className="pt-4 border-t border-slate-200 dark:border-white/[0.08] space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Förslag på nästa undersökning (redigera frågan om du vill)
              </h3>
              <div className="space-y-2.5">
                {node.suggestedFollowUps.map((fu) => {
                  const currentVal = editedFollowUps[fu.id] ?? fu.question;
                  const alreadyInMap = Boolean(
                    fu.targetTemplateId &&
                      allNodes.some((n) => n.id === fu.targetTemplateId)
                  );
                  return (
                    <div
                      key={fu.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] space-y-2"
                    >
                      <input
                        type="text"
                        value={currentVal}
                        onChange={(e) =>
                          setEditedFollowUps((prev) => ({
                            ...prev,
                            [fu.id]: e.target.value,
                          }))
                        }
                        aria-label="Redigera föreslagen följdfråga"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.12] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {fu.whyItMatters}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onExploreFollowUp(
                              node.id,
                              currentVal,
                              fu.targetTemplateId,
                              fu.triggerKind
                            )
                          }
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 transition-colors"
                        >
                          {alreadyInMap ? 'Öppna spår' : 'Utforska spåret'}
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Ställ en egen fråga till just den här grenen */}
          <section className="pt-4 border-t border-slate-200 dark:border-white/[0.08] space-y-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Ställ en egen fråga till den här grenen
            </h3>
            <form onSubmit={handleSubmitCustomQuestion} className="flex items-center gap-2">
              <input
                type="text"
                value={customQuestion}
                onChange={(e) => setCustomQuestion(e.target.value)}
                placeholder="T.ex. Vad kostar 2 portabla kläm-on-loggrar per månad?"
                className="flex-1 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.12] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <button
                type="submit"
                disabled={!customQuestion.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 disabled:opacity-40 transition-colors"
              >
                <Send className="w-3 h-3" />
                Lägg till gren
              </button>
            </form>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Insikter du sparar hamnar i <strong>Projektanteckningar</strong> — projektbeskrivningen ändras aldrig automatiskt.
            </p>
          </section>

          {/* Architectural future hook */}
          <div className="p-3 rounded-lg bg-slate-100/70 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.06] flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
            <span>
              <strong>Framtida live-läge:</strong> Varje gren är byggd för att senare kunna starta en avgränsad Deep Research-körning inom en tids- och kostnadsbudget som du själv väljer.
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
