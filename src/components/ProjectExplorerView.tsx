import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Compass,
  Copy,
  Download,
  FileText,
  GitMerge,
  Maximize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BRANCH_TRIGGER_LABELS,
  MEASUREMENT_MODE_LABELS,
  type BranchTriggerKind,
  type ExplorerEdge,
  type ExplorerNode,
  type ExplorerState,
  type MeasurementMode,
  type SavedProjectNote,
} from '../types/explorer.ts';
import { EXPLORER_PRESETS } from '../data/demoExplorerData.ts';
import {
  WATER_LEAK_DEFAULT_TEXT,
  advanceAutoExploration,
  computeTreeLayout,
  createExplorerState,
  expandBranchWithQuestion,
  generateExplorerMarkdown,
  generateMermaidCode,
  getNextAutoCandidate,
  removeSavedNote,
  saveNoteFromNode,
  setAllCollapsed,
  switchMeasurementMode,
  toggleCollapseNode,
} from '../utils/explorerEngine.ts';
import { ExplorerNodeInspector } from './ExplorerNodeInspector.tsx';

const EXPLORER_STORAGE_KEY = 'grantr_project_explorer_v1';

interface PersistedExplorerPayload {
  state: ExplorerState;
  draftText: string;
  explorationMode: 'manual' | 'auto';
  isAutoPaused: boolean;
}

interface ProjectExplorerViewProps {
  initialProjectText?: string;
}

function loadPersistedExplorer(seedText?: string): PersistedExplorerPayload {
  try {
    const raw = window.localStorage.getItem(EXPLORER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedExplorerPayload>;
      if (parsed.state && Array.isArray(parsed.state.nodes) && parsed.state.nodes.length > 0) {
        return {
          state: parsed.state,
          draftText: typeof parsed.draftText === 'string' ? parsed.draftText : parsed.state.projectText,
          explorationMode: parsed.explorationMode === 'auto' ? 'auto' : 'manual',
          isAutoPaused: Boolean(parsed.isAutoPaused),
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }

  const initial = (seedText ?? '').trim() || WATER_LEAK_DEFAULT_TEXT;
  return {
    state: createExplorerState(initial, 'unspecified'),
    draftText: initial,
    explorationMode: 'manual',
    isAutoPaused: false,
  };
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface MobileTreeItemProps {
  nodeId: string;
  depth: number;
  relationLabel?: string;
  nodeMap: Map<string, ExplorerNode>;
  childrenByParent: Map<string, Array<{ childId: string; edgeLabel: string }>>;
  collapsedSet: Set<string>;
  newSet: Set<string>;
  selectedNodeId: string | null;
  onSelect: (id: string) => void;
  onToggleCollapse: (id: string) => void;
}

function MobileTreeItem({
  nodeId,
  depth,
  relationLabel,
  nodeMap,
  childrenByParent,
  collapsedSet,
  newSet,
  selectedNodeId,
  onSelect,
  onToggleCollapse,
}: MobileTreeItemProps) {
  const node = nodeMap.get(nodeId);
  if (!node) return null;
  const kids = childrenByParent.get(nodeId) ?? [];
  const isCollapsed = collapsedSet.has(nodeId);
  const isNew = newSet.has(nodeId);
  const isSelected = selectedNodeId === nodeId;

  return (
    <div className={depth > 0 ? 'ml-3 pl-3 border-l border-slate-200 dark:border-white/[0.1] space-y-2' : 'space-y-2'}>
      <div
        className={`rounded-xl border p-3 transition-colors ${
          isSelected
            ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-500/10'
            : node.needsReconsideration
              ? 'border-amber-300 dark:border-amber-400/40 bg-amber-50/50 dark:bg-amber-500/[0.06]'
              : isNew
                ? 'border-emerald-300 dark:border-emerald-400/40 bg-emerald-50/40 dark:bg-emerald-500/[0.06]'
                : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0D1017]'
        }`}
      >
        <div className="flex items-start gap-2">
          {kids.length > 0 && node.id !== 'root' ? (
            <button
              type="button"
              onClick={() => onToggleCollapse(node.id)}
              aria-label={isCollapsed ? 'Fäll ut gren' : 'Fäll ihop gren'}
              className="mt-0.5 p-1 rounded hover:bg-slate-200/70 dark:hover:bg-white/[0.08] text-slate-500 shrink-0"
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          ) : (
            <span className="w-5 shrink-0" />
          )}

          <button
            type="button"
            onClick={() => onSelect(node.id)}
            className="flex-1 text-left min-w-0 space-y-1"
          >
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide">
              {relationLabel && (
                <span className="text-slate-500 dark:text-slate-400 normal-case font-medium">
                  {relationLabel} ·
                </span>
              )}
              <span className="text-sky-700 dark:text-sky-300">
                {BRANCH_TRIGGER_LABELS[node.triggerKind]}
              </span>
              {isNew && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200">
                  NY
                </span>
              )}
              {node.needsReconsideration && (
                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200">
                  OMPRÖVAS
                </span>
              )}
            </div>
            <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug break-words">
              {node.question}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
              {node.shortAnswer}
            </p>
          </button>
        </div>
      </div>

      {!isCollapsed && kids.length > 0 && (
        <div className="space-y-2">
          {kids.map((k) => (
            <MobileTreeItem
              key={k.childId}
              nodeId={k.childId}
              depth={depth + 1}
              relationLabel={k.edgeLabel}
              nodeMap={nodeMap}
              childrenByParent={childrenByParent}
              collapsedSet={collapsedSet}
              newSet={newSet}
              selectedNodeId={selectedNodeId}
              onSelect={onSelect}
              onToggleCollapse={onToggleCollapse}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ProjectExplorerView({ initialProjectText }: ProjectExplorerViewProps) {
  const initialPayload = useMemo(
    () => loadPersistedExplorer(initialProjectText),
    // Only seed once on mount; subsequent updates are user-driven
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [explorerState, setExplorerState] = useState<ExplorerState>(initialPayload.state);
  const [draftText, setDraftText] = useState<string>(initialPayload.draftText);
  const [explorationMode, setExplorationMode] = useState<'manual' | 'auto'>(
    initialPayload.explorationMode
  );
  const [isAutoPaused, setIsAutoPaused] = useState<boolean>(initialPayload.isAutoPaused);

  const [zoom, setZoom] = useState<number>(1);
  const [showExamplesMenu, setShowExamplesMenu] = useState(false);
  const [showNotesPanel, setShowNotesPanel] = useState(false);
  const [showMermaidPanel, setShowMermaidPanel] = useState(false);
  const [copiedMermaid, setCopiedMermaid] = useState(false);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const canvasViewportRef = useRef<HTMLDivElement | null>(null);
  const examplesMenuRef = useRef<HTMLDivElement | null>(null);

  // Persist explorer state cleanly across page reloads
  useEffect(() => {
    try {
      const payload: PersistedExplorerPayload = {
        state: explorerState,
        draftText,
        explorationMode,
        isAutoPaused,
      };
      window.localStorage.setItem(EXPLORER_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [explorerState, draftText, explorationMode, isAutoPaused]);

  // Close examples dropdown on outside click
  useEffect(() => {
    if (!showExamplesMenu) return;
    const handleClick = (e: MouseEvent) => {
      if (examplesMenuRef.current && !examplesMenuRef.current.contains(e.target as Node)) {
        setShowExamplesMenu(false);
      }
    };
    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, [showExamplesMenu]);

  const nextAutoCandidate = useMemo(
    () => getNextAutoCandidate(explorerState),
    [explorerState]
  );

  // Automatic growth loop ("Låt kartan växa") with pause/resume/redirect support
  useEffect(() => {
    if (explorationMode !== 'auto' || isAutoPaused) return;
    if (!nextAutoCandidate) {
      if (!explorerState.autoCompleted) {
        setExplorerState((prev) => ({ ...prev, autoCompleted: true }));
      }
      return;
    }

    const timer = window.setTimeout(() => {
      setExplorerState((prev) => advanceAutoExploration(prev));
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [explorationMode, isAutoPaused, nextAutoCandidate, explorerState.autoCompleted]);

  const layout = useMemo(
    () =>
      computeTreeLayout(
        explorerState.nodes,
        explorerState.edges,
        explorerState.collapsedIds
      ),
    [explorerState.nodes, explorerState.edges, explorerState.collapsedIds]
  );

  const placedById = useMemo(() => {
    const map = new Map(layout.placedNodes.map((p) => [p.node.id, p]));
    return map;
  }, [layout.placedNodes]);

  const newSet = useMemo(() => new Set(explorerState.newlyAddedIds), [explorerState.newlyAddedIds]);
  const collapsedSet = useMemo(
    () => new Set(explorerState.collapsedIds),
    [explorerState.collapsedIds]
  );

  const selectedNode = useMemo(
    () => explorerState.nodes.find((n) => n.id === explorerState.selectedNodeId) ?? null,
    [explorerState.nodes, explorerState.selectedNodeId]
  );

  const mermaidCode = useMemo(() => generateMermaidCode(explorerState), [explorerState]);

  // Fit entire map cleanly inside viewport ("Visa hela kartan")
  const handleFitMap = useCallback(() => {
    const el = canvasViewportRef.current;
    if (!el) {
      setZoom(0.85);
      return;
    }
    const availW = Math.max(320, el.clientWidth - 32);
    const availH = Math.max(320, el.clientHeight - 32);
    const scaleX = availW / layout.width;
    const scaleY = availH / layout.height;
    const next = Math.max(0.42, Math.min(1.05, Number(Math.min(scaleX, scaleY).toFixed(2))));
    setZoom(next);
    el.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
  }, [layout.width, layout.height]);

  const handleExploreTopic = () => {
    const text = draftText.trim() || WATER_LEAK_DEFAULT_TEXT;
    setDraftText(text);
    setExplorerState((prev) =>
      createExplorerState(text, prev.measurementMode, prev.savedNotes)
    );
    setExplorationMode('manual');
    setIsAutoPaused(false);
    setZoom(1);
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = EXPLORER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraftText(preset.projectText);
    setExplorerState((prev) =>
      createExplorerState(
        preset.projectText,
        preset.recommendedMeasurementMode ?? 'unspecified',
        prev.savedNotes
      )
    );
    setExplorationMode('manual');
    setIsAutoPaused(false);
    setShowExamplesMenu(false);
    setZoom(1);
  };

  const handleSwitchMode = (mode: 'manual' | 'auto') => {
    setExplorationMode(mode);
    if (mode === 'auto') {
      setIsAutoPaused(false);
    }
  };

  const handleMeasurementChoice = (mode: MeasurementMode) => {
    setExplorerState((prev) => switchMeasurementMode(prev, mode));
  };

  const handleExploreFollowUp = (
    parentId: string,
    question: string,
    targetTemplateId?: string,
    triggerKind?: BranchTriggerKind
  ) => {
    // Pause auto-growth if user manually steers the map
    if (explorationMode === 'auto' && !isAutoPaused) {
      setIsAutoPaused(true);
    }
    setExplorerState((prev) =>
      expandBranchWithQuestion(prev, parentId, question, targetTemplateId, triggerKind)
    );
  };

  const handleSaveNote = (
    nodeId: string,
    text: string,
    category: SavedProjectNote['category']
  ) => {
    setExplorerState((prev) => saveNoteFromNode(prev, nodeId, text, category));
  };

  const handleRemoveNote = (noteId: string) => {
    setExplorerState((prev) => removeSavedNote(prev, noteId));
  };

  const handleCopyMermaid = async () => {
    try {
      await navigator.clipboard.writeText(mermaidCode);
      setCopiedMermaid(true);
      window.setTimeout(() => setCopiedMermaid(false), 1800);
    } catch {
      // Clipboard blocked in sandbox
    }
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(generateExplorerMarkdown(explorerState));
      setCopiedMarkdown(true);
      window.setTimeout(() => setCopiedMarkdown(false), 1800);
    } catch {
      // Clipboard blocked in sandbox
    }
  };

  const handleExportMermaid = () => {
    downloadTextFile('projektutforskaren-karta.mmd', mermaidCode, 'text/plain;charset=utf-8');
  };

  const handleExportMarkdown = () => {
    const md = generateExplorerMarkdown(explorerState);
    downloadTextFile('projektutforskaren-blueprint.md', md, 'text/markdown;charset=utf-8');
  };

  // Mobile tree structures derived from the exact same structured model
  const mobileTreeData = useMemo(() => {
    const nodeMap = new Map(explorerState.nodes.map((n) => [n.id, n]));
    const childrenByParent = new Map<string, Array<{ childId: string; edgeLabel: string }>>();
    const attached = new Set<string>();

    for (const edge of explorerState.edges) {
      if (edge.kind !== 'primary') continue;
      if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to) || attached.has(edge.to)) continue;
      attached.add(edge.to);
      const list = childrenByParent.get(edge.from) ?? [];
      list.push({ childId: edge.to, edgeLabel: edge.label });
      childrenByParent.set(edge.from, list);
    }

    return { nodeMap, childrenByParent };
  }, [explorerState.nodes, explorerState.edges]);

  const isAnyCollapsed = explorerState.collapsedIds.length > 0;
  const reconsiderCount = explorerState.nodes.filter((n) => n.needsReconsideration).length;

  const renderSvgEdge = (edge: ExplorerEdge) => {
    const fromP = placedById.get(edge.from);
    const toP = placedById.get(edge.to);
    if (!fromP || !toP) return null;

    const x1 = fromP.x + fromP.width;
    const y1 = fromP.y + fromP.height / 2;
    const x2 = toP.x;
    const y2 = toP.y + toP.height / 2;

    const isPrimary = edge.kind === 'primary';
    const isMerge = edge.kind === 'merge';

    let d: string;
    let labelX: number;
    let labelY: number;

    if (x2 >= x1 - 10) {
      const dx = Math.max(46, (x2 - x1) * 0.5);
      const curveOffset = isPrimary ? 0 : isMerge ? -36 : y2 >= y1 ? 38 : -38;
      d = `M ${x1} ${y1} C ${x1 + dx} ${y1 + curveOffset}, ${x2 - dx} ${y2 + curveOffset}, ${x2} ${y2}`;
      labelX = (x1 + x2) / 2;
      labelY =
        (y1 + y2) / 2 + (isPrimary ? -10 : curveOffset * 0.85);
    } else {
      // Cross-link to same or earlier column: arc cleanly underneath
      const midX = (x1 + x2) / 2;
      const arcY = Math.max(y1, y2) + 72;
      d = `M ${x1} ${y1} Q ${midX} ${arcY}, ${x2} ${y2}`;
      labelX = midX;
      labelY = arcY - 22;
    }

    const strokeClass = isPrimary
      ? 'stroke-slate-400/80 dark:stroke-slate-500/80'
      : isMerge
        ? 'stroke-violet-500/85 dark:stroke-violet-400/85'
        : 'stroke-sky-500/75 dark:stroke-sky-400/75';

    return (
      <g key={edge.id}>
        <path
          d={d}
          fill="none"
          className={strokeClass}
          strokeWidth={isPrimary ? 1.8 : 1.5}
          strokeDasharray={isPrimary ? undefined : '5 4'}
          markerEnd={
            isPrimary
              ? 'url(#arrow-primary)'
              : isMerge
                ? 'url(#arrow-merge)'
                : 'url(#arrow-cross)'
          }
        />
        {edge.label && (
          <g transform={`translate(${labelX}, ${labelY})`}>
            <rect
              x={-Math.min(76, edge.label.length * 3.1 + 8)}
              y={-9}
              width={Math.min(152, edge.label.length * 6.2 + 16)}
              height={17}
              rx={5}
              className="fill-white/95 dark:fill-[#0B0D12]/95 stroke-slate-200 dark:stroke-white/[0.1]"
              strokeWidth={1}
            />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              className={`text-[10px] font-medium select-none ${
                isMerge
                  ? 'fill-violet-700 dark:fill-violet-300'
                  : isPrimary
                    ? 'fill-slate-600 dark:fill-slate-300'
                    : 'fill-sky-700 dark:fill-sky-300'
              }`}
            >
              {edge.label.length > 24 ? `${edge.label.slice(0, 22)}…` : edge.label}
            </text>
          </g>
        )}
      </g>
    );
  };

  return (
    <div className="space-y-3">
      {/* Compact Top Control Bar — keeps the research map almost full workspace */}
      <div className="rounded-xl bg-white dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.08] p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="flex-1 min-w-0">
            <label htmlFor="explorer-project-input" className="sr-only">
              Projektbeskrivning eller fri fråga
            </label>
            <input
              id="explorer-project-input"
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleExploreTopic();
                }
              }}
              placeholder="Skriv din projektidé eller en fri fråga (kräver ingen vald utlysning)..."
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Discrete "Ge ett exempel" dropdown */}
            <div className="relative" ref={examplesMenuRef}>
              <button
                type="button"
                onClick={() => setShowExamplesMenu((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] border border-slate-200 dark:border-white/[0.08] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                Ge ett exempel
                <ChevronDown className="w-3.5 h-3.5 opacity-60" />
              </button>

              {showExamplesMenu && (
                <div className="absolute right-0 mt-1.5 w-80 max-w-[90vw] z-30 rounded-xl bg-white dark:bg-[#11141C] border border-slate-200 dark:border-white/[0.12] shadow-xl p-1.5 space-y-1">
                  {EXPLORER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset.id)}
                      className="w-full text-left p-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors space-y-0.5"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {preset.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {preset.subtitle}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleExploreTopic}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 transition-colors"
            >
              <Compass className="w-3.5 h-3.5" />
              Utforska ämnet
            </button>
          </div>
        </div>

        {/* Second compact row: Mode (Manual vs Auto + Pause/Resume) & Measurement Choice */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
          {/* Manual vs Auto */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg bg-slate-100 dark:bg-white/[0.04] p-0.5 border border-slate-200/80 dark:border-white/[0.08]"
              role="group"
              aria-label="Utforskningssätt"
            >
              <button
                type="button"
                onClick={() => handleSwitchMode('manual')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  explorationMode === 'manual'
                    ? 'bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Utforska vidare själv
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('auto')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  explorationMode === 'auto'
                    ? 'bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Låt kartan växa
              </button>
            </div>

            {explorationMode === 'auto' && !explorerState.autoCompleted && (
              <button
                type="button"
                onClick={() => setIsAutoPaused((p) => !p)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  isAutoPaused
                    ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-300 dark:border-sky-400/30 text-sky-800 dark:text-sky-200'
                    : 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-400/30 text-amber-900 dark:text-amber-200'
                }`}
              >
                {isAutoPaused ? (
                  <>
                    <Play className="w-3 h-3" /> Återuppta
                  </>
                ) : (
                  <>
                    <Pause className="w-3 h-3" /> Pausa
                  </>
                )}
              </button>
            )}

            {explorationMode === 'manual' && nextAutoCandidate && (
              <button
                type="button"
                onClick={() => setExplorerState((prev) => advanceAutoExploration(prev))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] border border-slate-200 dark:border-white/[0.08] transition-colors"
                title="Lägg till nästa mest avgörande fråga"
              >
                <Plus className="w-3 h-3" />
                Nästa nyckelfråga
              </button>
            )}
          </div>

          {/* Measurement frequency choice — genuinely reshapes map & flags reconsideration */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
              Mätdata:
            </span>
            <div
              className="inline-flex flex-wrap rounded-lg bg-slate-100 dark:bg-white/[0.04] p-0.5 border border-slate-200/80 dark:border-white/[0.08]"
              role="group"
              aria-label="Val av mätvärdesupplösning"
            >
              {(
                [
                  { id: 'unspecified', label: 'Ej valt' },
                  { id: 'daily', label: 'Vi har bara dygnsvärden' },
                  { id: 'quarter_hour', label: 'Vi har mätvärden var 15:e minut' },
                ] as Array<{ id: MeasurementMode; label: string }>
              ).map((opt) => {
                const active = explorerState.measurementMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleMeasurementChoice(opt.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      active
                        ? opt.id === 'daily'
                          ? 'bg-amber-600 text-white dark:bg-amber-400 dark:text-slate-950'
                          : opt.id === 'quarter_hour'
                            ? 'bg-emerald-600 text-white dark:bg-emerald-400 dark:text-slate-950'
                            : 'bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live status / What's new since last step */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.025] border border-slate-200/70 dark:border-white/[0.06] text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {explorationMode === 'auto' && !isAutoPaused && nextAutoCandidate ? (
              <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300 font-medium">
                <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse shrink-0" />
                <span>
                  Undersöker nu: <strong>”{nextAutoCandidate.question}”</strong>
                </span>
              </span>
            ) : explorationMode === 'auto' && isAutoPaused && nextAutoCandidate ? (
              <span className="text-amber-800 dark:text-amber-300 font-medium">
                Pausad — klicka på en gren för att styra om eller tryck Återuppta.
              </span>
            ) : (
              <span className="text-slate-700 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white">Nytt sedan sist:</strong>{' '}
                {explorerState.lastChangeSummary}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">
              {explorerState.nodes.length} grenar
            </span>
            {explorerState.newlyAddedIds.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setExplorerState((prev) => ({
                    ...prev,
                    selectedNodeId: prev.newlyAddedIds[prev.newlyAddedIds.length - 1] ?? null,
                  }))
                }
                className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-400/25 font-medium hover:underline"
              >
                {explorerState.newlyAddedIds.length} ny
                {explorerState.newlyAddedIds.length === 1 ? '' : 'a'}
              </button>
            )}
            {reconsiderCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  const first = explorerState.nodes.find((n) => n.needsReconsideration);
                  if (first) {
                    setExplorerState((prev) => ({ ...prev, selectedNodeId: first.id }));
                  }
                }}
                className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-400/25 font-medium hover:underline"
              >
                {reconsiderCount} att ompröva
              </button>
            )}
            <span className="text-slate-400 dark:text-slate-500">· Lokal demo</span>
          </div>
        </div>
      </div>

      {/* Main Workspace Container: Map toolbar + almost full-workspace Mermaid Canvas (desktop) + Mobile List */}
      <div className="rounded-xl bg-white dark:bg-[#0B0D12] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
        {/* Map Utility Toolbar */}
        <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Desktop zoom & fit controls */}
            <div className="hidden md:inline-flex items-center rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0E1118] overflow-hidden">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
                className="px-2 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                aria-label="Zooma ut"
                title="Zooma ut"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-2 py-1.5 text-[11px] font-mono text-slate-700 dark:text-slate-200 border-x border-slate-200 dark:border-white/[0.08] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                title="Återställ zoom till 100 %"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                className="px-2 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                aria-label="Zooma in"
                title="Zooma in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleFitMap}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0E1118] border border-slate-200 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Visa hela kartan
            </button>

            <button
              type="button"
              onClick={() =>
                setExplorerState((prev) => setAllCollapsed(prev, !isAnyCollapsed))
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0E1118] border border-slate-200 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            >
              {isAnyCollapsed ? (
                <>
                  <Plus className="w-3.5 h-3.5" /> Fäll ut alla
                </>
              ) : (
                <>
                  <Minus className="w-3.5 h-3.5" /> Fäll ihop grenar
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setExplorerState((prev) =>
                  createExplorerState(prev.projectText, 'unspecified', prev.savedNotes)
                );
                setExplorationMode('manual');
                setIsAutoPaused(false);
                setZoom(1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              title="Börja om med bara startspåren (behåller dina anteckningar)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Startläge
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowNotesPanel((v) => !v);
                setShowMermaidPanel(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                showNotesPanel
                  ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-300 dark:border-sky-400/30 text-sky-800 dark:text-sky-200'
                  : 'bg-white dark:bg-[#0E1118] border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              Anteckningar ({explorerState.savedNotes.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setShowMermaidPanel((v) => !v);
                setShowNotesPanel(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                showMermaidPanel
                  ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-300 dark:border-sky-400/30 text-sky-800 dark:text-sky-200'
                  : 'bg-white dark:bg-[#0E1118] border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Mermaid
            </button>

            <button
              type="button"
              onClick={handleExportMermaid}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#0E1118] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              title="Ladda ner kartan som Mermaid-fil (.mmd)"
            >
              <Download className="w-3.5 h-3.5" />
              .mmd
            </button>

            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#0E1118] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              title="Exportera hela kartan, anteckningar och blueprint som Markdown (.md)"
            >
              <FileText className="w-3.5 h-3.5" />
              Markdown
            </button>
          </div>
        </div>

        {/* Collapsible Saved Project Notes Drawer */}
        {showNotesPanel && (
          <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/90 dark:bg-white/[0.025] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Sparade projektanteckningar
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Endast insikter du själv valt — inget förs över till din projektbeskrivning eller ansökan automatiskt.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200"
              >
                {copiedMarkdown ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copiedMarkdown ? 'Kopierat' : 'Kopiera underlag'}
              </button>
            </div>

            {explorerState.savedNotes.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                Inga anteckningar ännu. Klicka på valfri gren i kartan och tryck ”Spara” på fakta, slutsatser eller idéer du vill behålla.
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-48 overflow-y-auto">
                {explorerState.savedNotes.map((note) => (
                  <li
                    key={note.id}
                    className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-[#0D1017] border border-slate-200/80 dark:border-white/[0.08] text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                        <span>
                          {note.category === 'kallfakta'
                            ? 'Källfakta'
                            : note.category === 'slutsats'
                              ? 'Slutsats'
                              : 'Idé'}
                        </span>
                        <span className="text-slate-400 font-normal normal-case truncate">
                          · {note.nodeQuestion}
                        </span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                        {note.text}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveNote(note.id)}
                      className="p-1 text-slate-400 hover:text-red-500 shrink-0"
                      aria-label="Ta bort anteckning"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Collapsible Live Mermaid Markup Preview */}
        {showMermaidPanel && (
          <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/90 dark:bg-white/[0.025] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                Mermaid-kod (genererad direkt från den strukturerade kartmodellen)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyMermaid}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200"
                >
                  {copiedMermaid ? (
                    <Check className="w-3 h-3 text-emerald-500" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedMermaid ? 'Kopierad' : 'Kopiera Mermaid'}
                </button>
              </div>
            </div>
            <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-48 leading-relaxed">
              {mermaidCode}
            </pre>
          </div>
        )}

        {/* DESKTOP Interactive Mermaid Research Map (almost entire workspace) */}
        <div
          ref={canvasViewportRef}
          className="hidden md:block relative w-full h-[580px] overflow-auto bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:20px_20px]"
        >
          <div
            style={{
              width: Math.max(layout.width * zoom, 720),
              height: Math.max(layout.height * zoom, 540),
              position: 'relative',
            }}
          >
            <div
              style={{
                width: layout.width,
                height: layout.height,
                transform: `scale(${zoom})`,
                transformOrigin: '0 0',
                position: 'relative',
              }}
            >
              {/* SVG Edges Layer */}
              <svg
                width={layout.width}
                height={layout.height}
                className="absolute inset-0 pointer-events-none overflow-visible"
              >
                <defs>
                  <marker
                    id="arrow-primary"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" className="fill-slate-400 dark:fill-slate-500" />
                  </marker>
                  <marker
                    id="arrow-cross"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" className="fill-sky-500 dark:fill-sky-400" />
                  </marker>
                  <marker
                    id="arrow-merge"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" className="fill-violet-500 dark:fill-violet-400" />
                  </marker>
                </defs>

                {layout.visibleEdges.map(renderSvgEdge)}
              </svg>

              {/* Positioned Mermaid Nodes Layer */}
              {layout.placedNodes.map((placed) => {
                const { node } = placed;
                const isRoot = node.id === 'root';
                const isSynthesis = node.triggerKind === 'syntes';
                const isNew = newSet.has(node.id);
                const isSelected = explorerState.selectedNodeId === node.id;
                const isMerged = Boolean(node.mergedFromNodeIds?.length);

                const cardClasses = isRoot
                  ? 'bg-slate-900 text-white border-sky-500/80 dark:bg-slate-950 dark:border-sky-400/70 shadow-lg'
                  : isSelected
                    ? 'bg-sky-50 dark:bg-sky-950/70 border-sky-500 text-slate-900 dark:text-white shadow-md ring-2 ring-sky-500/25'
                    : node.needsReconsideration
                      ? 'bg-amber-50/95 dark:bg-[#1E170A] border-amber-400 dark:border-amber-400/70 text-slate-900 dark:text-amber-50 shadow-sm'
                      : isNew
                        ? 'bg-emerald-50/95 dark:bg-[#0A1E17] border-emerald-400 dark:border-emerald-400/70 text-slate-900 dark:text-emerald-50 shadow-sm'
                        : isSynthesis
                          ? 'bg-indigo-50/95 dark:bg-[#13142B] border-indigo-400 dark:border-indigo-400/60 text-slate-900 dark:text-indigo-50 shadow-sm'
                          : 'bg-white dark:bg-[#11151E] border-slate-300 dark:border-white/[0.14] text-slate-900 dark:text-slate-100 hover:border-sky-400 dark:hover:border-sky-400/60 shadow-xs';

                return (
                  <div
                    key={node.id}
                    style={{
                      position: 'absolute',
                      left: placed.x,
                      top: placed.y,
                      width: placed.width,
                      height: placed.height,
                    }}
                    className={`group rounded-xl border-[1.5px] transition-all flex flex-col justify-between p-2.5 cursor-pointer select-none ${cardClasses}`}
                    onClick={() =>
                      setExplorerState((prev) => ({ ...prev, selectedNodeId: node.id }))
                    }
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setExplorerState((prev) => ({ ...prev, selectedNodeId: node.id }));
                      }
                    }}
                    aria-label={node.question}
                  >
                    {/* Top micro row */}
                    <div className="flex items-center justify-between gap-1 text-[10px] font-semibold leading-none">
                      <span
                        className={
                          isRoot
                            ? 'text-sky-300 uppercase tracking-wider'
                            : 'text-slate-500 dark:text-slate-400 uppercase tracking-wider'
                        }
                      >
                        {BRANCH_TRIGGER_LABELS[node.triggerKind]}
                      </span>

                      <div className="flex items-center gap-1">
                        {isMerged && (
                          <span
                            title="Sammanfogat fynd från flera grenar"
                            className="inline-flex items-center text-violet-600 dark:text-violet-300"
                          >
                            <GitMerge className="w-3 h-3" />
                          </span>
                        )}
                        {isNew && (
                          <span className="px-1 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold">
                            NY
                          </span>
                        )}
                        {node.needsReconsideration && (
                          <span
                            title={node.reconsiderationNote ?? 'Slutsats behöver omprövas'}
                            className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-bold"
                          >
                            <AlertTriangle className="w-2.5 h-2.5" />
                            OMPRÖVAS
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Node title */}
                    <div className="text-[12.5px] font-semibold leading-snug whitespace-pre-line line-clamp-2">
                      {node.shortLabel}
                    </div>

                    {/* Footer hint */}
                    <div className="flex items-center justify-between gap-1 text-[10px] leading-none">
                      <span
                        className={`truncate ${
                          isRoot
                            ? 'text-slate-300'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {node.isUserCreated
                          ? 'Egen fråga · klicka för detaljer'
                          : node.measurementAffinity === 'daily'
                            ? 'Bara dygnsvärden'
                            : node.measurementAffinity === 'quarter_hour'
                              ? '15-minutersdata'
                              : 'Klicka för svar & belägg'}
                      </span>

                      {placed.hasChildren && !isRoot && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExplorerState((prev) => toggleCollapseNode(prev, node.id));
                          }}
                          title={
                            placed.isCollapsed
                              ? `Visa ${placed.hiddenDescendantCount} dolda undergrenar`
                              : 'Fäll ihop undergrenar'
                          }
                          className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-white/[0.1] hover:bg-slate-300 dark:hover:bg-white/[0.18] text-slate-800 dark:text-slate-100 font-mono text-[10px]"
                        >
                          {placed.isCollapsed ? `+${placed.hiddenDescendantCount}` : '−'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Subtle bottom-left legend */}
          <div className="sticky bottom-3 left-3 inline-flex items-center gap-3 px-3 py-1.5 rounded-lg bg-white/90 dark:bg-[#0B0D12]/90 backdrop-blur border border-slate-200/80 dark:border-white/[0.08] text-[11px] text-slate-600 dark:text-slate-400 shadow-xs pointer-events-none ml-3 mb-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Nytt sedan sist
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Omprövas
            </span>
            <span className="inline-flex items-center gap-1">
              <GitMerge className="w-3 h-3 text-violet-500" /> Sammanfogat fynd
            </span>
            <span className="text-slate-400 dark:text-slate-500">
              · {MEASUREMENT_MODE_LABELS[explorerState.measurementMode]}
            </span>
          </div>
        </div>

        {/* MOBILE Compact Collapsible Tree-List View (zero horizontal scroll, same structured data) */}
        <div className="md:hidden p-3 space-y-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 pb-1">
            <span>Kompakt trädvy för mobil · tryck på en gren för detaljer</span>
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {explorerState.nodes.length} grenar
            </span>
          </div>
          <MobileTreeItem
            nodeId="root"
            depth={0}
            nodeMap={mobileTreeData.nodeMap}
            childrenByParent={mobileTreeData.childrenByParent}
            collapsedSet={collapsedSet}
            newSet={newSet}
            selectedNodeId={explorerState.selectedNodeId}
            onSelect={(id) => setExplorerState((prev) => ({ ...prev, selectedNodeId: id }))}
            onToggleCollapse={(id) =>
              setExplorerState((prev) => toggleCollapseNode(prev, id))
            }
          />
        </div>
      </div>

      {/* Right Slide-Over Inspector Drawer */}
      <ExplorerNodeInspector
        node={selectedNode}
        allNodes={explorerState.nodes}
        savedNotes={explorerState.savedNotes}
        isNewlyAdded={Boolean(selectedNode && newSet.has(selectedNode.id))}
        onClose={() => setExplorerState((prev) => ({ ...prev, selectedNodeId: null }))}
        onSelectNode={(nodeId) =>
          setExplorerState((prev) => ({ ...prev, selectedNodeId: nodeId }))
        }
        onExploreFollowUp={handleExploreFollowUp}
        onSaveNote={handleSaveNote}
      />
    </div>
  );
}
