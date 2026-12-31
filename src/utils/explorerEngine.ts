import type {
  BranchTriggerKind,
  ExplorerEdge,
  ExplorerNode,
  ExplorerState,
  MeasurementMode,
  SavedProjectNote,
  SuggestedFollowUp,
} from '../types/explorer.ts';
import { MEASUREMENT_MODE_LABELS } from '../types/explorer.ts';
import {
  WATER_LEAK_FOLLOWUP_TEMPLATES,
  buildGenericInitialGraph,
  buildWaterLeakInitialGraph,
  type WaterLeakNodeTemplate,
} from '../data/demoExplorerData.ts';

export const WATER_LEAK_DEFAULT_TEXT =
  'Vi vill använda AI för att hitta vattenläckor i kommunala ledningsnät';

export const TREE_LAYOUT_CONSTANTS = {
  nodeWidth: 230,
  nodeHeight: 92,
  colGap: 126,
  rowGap: 22,
  padX: 32,
  padY: 26,
} as const;

export interface PlacedExplorerNode {
  node: ExplorerNode;
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  hasChildren: boolean;
  isCollapsed: boolean;
  hiddenDescendantCount: number;
}

export interface ExplorerTreeLayout {
  placedNodes: PlacedExplorerNode[];
  visibleEdges: ExplorerEdge[];
  width: number;
  height: number;
}

export interface AutoExplorationCandidate {
  kind: 'template' | 'generic';
  question: string;
  shortLabel: string;
  whyItMatters: string;
  template?: WaterLeakNodeTemplate;
  parentId?: string;
  followUp?: SuggestedFollowUp;
}

export function isWaterLeakTopic(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('vattenläck') ||
    lower.includes('läckor') ||
    lower.includes('ledningsnät') ||
    lower.includes('va-nät') ||
    lower.includes('flödesmätare') ||
    lower.includes('water leak')
  );
}

function makeShortLabel(question: string): string {
  const clean = question.trim().replace(/\s+/g, ' ');
  if (clean.length <= 36) return clean;
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length <= 22) {
      current = (current + ' ' + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === 1) break;
    }
  }
  if (current && lines.length < 2) {
    lines.push(current.length > 24 ? `${current.slice(0, 22)}…` : current);
  }
  const joined = lines.join('\n');
  return joined.length < clean.length ? `${joined}…` : joined;
}

function cloneTemplateNode(
  template: WaterLeakNodeTemplate,
  revision: number,
  overrideQuestion?: string
): ExplorerNode {
  const base = template.node;
  const trimmedOverride = overrideQuestion?.trim();
  const isEdited =
    trimmedOverride && trimmedOverride.length > 0 && trimmedOverride !== base.question;
  return {
    ...base,
    question: isEdited ? trimmedOverride : base.question,
    shortLabel: isEdited ? makeShortLabel(trimmedOverride) : base.shortLabel,
    sourceFacts: base.sourceFacts.map((f) => ({ ...f })),
    conclusions: [...base.conclusions],
    ideas: [...base.ideas],
    conflictingInfo: [...base.conflictingInfo],
    openQuestions: [...base.openQuestions],
    suggestedFollowUps: base.suggestedFollowUps.map((s) => ({ ...s })),
    mergedFromNodeIds: base.mergedFromNodeIds ? [...base.mergedFromNodeIds] : undefined,
    createdAtRevision: revision,
    updatedAtRevision: revision,
  };
}

function dedupeEdges(edges: ExplorerEdge[], validNodeIds: Set<string>): ExplorerEdge[] {
  const seen = new Set<string>();
  const out: ExplorerEdge[] = [];
  for (const e of edges) {
    if (!validNodeIds.has(e.from) || !validNodeIds.has(e.to)) continue;
    const key = `${e.from}->${e.to}:${e.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  return out;
}

function applyMeasurementModeAnnotations(
  nodes: ExplorerNode[],
  mode: MeasurementMode,
  revision: number
): { nodes: ExplorerNode[]; reconsiderIds: string[] } {
  const reconsiderIds: string[] = [];

  const updated = nodes.map((node) => {
    if (mode === 'unspecified') {
      if (!node.needsReconsideration && !node.reconsiderationNote) return node;
      return {
        ...node,
        needsReconsideration: false,
        reconsiderationNote: null,
        updatedAtRevision: revision,
      };
    }

    if (mode === 'daily') {
      if (node.id === 'n-need-sensors') {
        reconsiderIds.push(node.id);
        return {
          ...node,
          needsReconsideration: true,
          reconsiderationNote:
            'Omprövas med bara dygnsvärden: antagandet ”inga nya sensorer” räcker inte för snabba läckor — överväg 2–3 portabla kläm-on-loggrar eller tätare SCADA-export.',
          updatedAtRevision: revision,
        };
      }
      if (node.id === 'n-night-consumption') {
        reconsiderIds.push(node.id);
        return {
          ...node,
          needsReconsideration: true,
          reconsiderationNote:
            'Omprövas med bara dygnsvärden: nattfönstret 02:00–04:00 går inte att isolera separat. Falsklarm drivs istället av väder, bevattning och dagstoppar.',
          updatedAtRevision: revision,
        };
      }
      if (node.id === 'n-ai-vs-threshold') {
        reconsiderIds.push(node.id);
        return {
          ...node,
          needsReconsideration: true,
          reconsiderationNote:
            'Omprövas med bara dygnsvärden: jämför AI mot en 7–14 dagars väderjusterad tröskel istället för nattligt minimiflöde.',
          updatedAtRevision: revision,
        };
      }
      if (node.id === 'n-pilot-proposal') {
        reconsiderIds.push(node.id);
        return {
          ...node,
          needsReconsideration: true,
          reconsiderationNote:
            'Piloten behöver justeras för dygnsvärden: testa långsamma 7–14-dagarstrender och kontrollera om 1–2 zoner kan få tillfällig 15-min-loggning.',
          updatedAtRevision: revision,
        };
      }
      if (node.id === 'g-data') {
        reconsiderIds.push(node.id);
        return {
          ...node,
          needsReconsideration: true,
          reconsiderationNote:
            'Omprövas för dygnsvärden: låg mätfrekvens begränsar snabb avvikelseanalys — pröva flerdagarstrender eller högre loggfrekvens.',
          updatedAtRevision: revision,
        };
      }
    }

    if (mode === 'quarter_hour') {
      if (node.id === 'n-need-sensors') {
        reconsiderIds.push(node.id);
        return {
          ...node,
          needsReconsideration: true,
          reconsiderationNote:
            'Stärkt slutsats för 15-min-data: nya sensorer behövs inte i pilot 1 — befintliga mätare ger 8 punkter per natt (02–04) för direkt skuggtest.',
          updatedAtRevision: revision,
        };
      }
      if (node.id === 'n-night-consumption') {
        reconsiderIds.push(node.id);
        return {
          ...node,
          needsReconsideration: true,
          reconsiderationNote:
            'Uppdaterat för 15-min-data: nu kan korta 30-minuters brukstoppar (bageri/bevattning) skiljas från konstant läckage över hela natten.',
          updatedAtRevision: revision,
        };
      }
      if (node.id === 'n-ai-vs-threshold') {
        reconsiderIds.push(node.id);
        return {
          ...node,
          needsReconsideration: true,
          reconsiderationNote:
            'Skärpt jämförelse för 15-min-data: enkel MNF-tröskel på 02–04 blir svårare att slå — AI måste bevisa lägre falsklarmstakt i blandade zoner.',
          updatedAtRevision: revision,
        };
      }
      if (node.id === 'n-pilot-proposal') {
        reconsiderIds.push(node.id);
        return {
          ...node,
          needsReconsideration: true,
          reconsiderationNote:
            'Piloten förenklas med 15-min-data: noll hårdvaruinköp — kör 6-veckors skuggpilot direkt på befintlig 15-minutersström.',
          updatedAtRevision: revision,
        };
      }
      if (node.id === 'g-data') {
        reconsiderIds.push(node.id);
        return {
          ...node,
          needsReconsideration: true,
          reconsiderationNote:
            'Uppdaterat för 15-min-data: hög tidsupplösning gör mjukvarupilot på befintlig mätning direkt möjlig utan ny hårdvara.',
          updatedAtRevision: revision,
        };
      }
    }

    return node;
  });

  return { nodes: updated, reconsiderIds };
}

export function createExplorerState(
  projectText: string,
  measurementMode: MeasurementMode = 'unspecified',
  preserveNotes: SavedProjectNote[] = []
): ExplorerState {
  const trimmed = projectText.trim() || WATER_LEAK_DEFAULT_TEXT;
  const scenarioId = isWaterLeakTopic(trimmed) ? 'water_leaks' : 'generic';
  const base =
    scenarioId === 'water_leaks'
      ? buildWaterLeakInitialGraph(trimmed)
      : buildGenericInitialGraph(trimmed);

  let state: ExplorerState = {
    projectText: trimmed,
    scenarioId,
    measurementMode: 'unspecified',
    nodes: base.nodes,
    edges: base.edges,
    collapsedIds: [],
    selectedNodeId: null,
    savedNotes: preserveNotes,
    revision: 1,
    newlyAddedIds: base.nodes.filter((n) => n.id !== 'root').map((n) => n.id),
    reconsiderIds: [],
    lastChangeSummary:
      scenarioId === 'water_leaks'
        ? 'Startkarta skapad med 4 inledande spår. Klicka på en gren eller välj ”Låt kartan växa”.'
        : 'Startkarta skapad med 3 inledande spår från din projektfråga.',
    autoCompleted: false,
  };

  if (measurementMode !== 'unspecified') {
    state = switchMeasurementMode(state, measurementMode);
  }

  return state;
}

export function getNextAutoCandidate(state: ExplorerState): AutoExplorationCandidate | null {
  const existingIds = new Set(state.nodes.map((n) => n.id));

  if (state.scenarioId === 'water_leaks') {
    const eligible = WATER_LEAK_FOLLOWUP_TEMPLATES.filter((t) => {
      if (existingIds.has(t.node.id)) return false;
      if (!t.requiresNodeIds.every((req) => existingIds.has(req))) return false;
      if (t.allowedModes && !t.allowedModes.includes(state.measurementMode)) {
        return false;
      }
      return true;
    }).sort((a, b) => b.node.autoPriority - a.node.autoPriority);

    const pick = eligible[0];
    if (!pick) return null;
    return {
      kind: 'template',
      question: pick.node.question,
      shortLabel: pick.node.shortLabel,
      whyItMatters: pick.node.whyEmerged,
      template: pick,
    };
  }

  // Generic mode: expand suggestedFollowUps cleanly up to 6 nodes total
  if (state.nodes.length >= 6) return null;
  const existingQuestions = new Set(state.nodes.map((n) => n.question.toLowerCase()));
  const sortedParents = [...state.nodes].sort((a, b) => b.autoPriority - a.autoPriority);

  for (const parent of sortedParents) {
    for (const fu of parent.suggestedFollowUps) {
      if (!existingQuestions.has(fu.question.toLowerCase())) {
        return {
          kind: 'generic',
          question: fu.question,
          shortLabel: makeShortLabel(fu.question),
          whyItMatters: fu.whyItMatters,
          parentId: parent.id,
          followUp: fu,
        };
      }
    }
  }

  return null;
}

export function advanceAutoExploration(state: ExplorerState): ExplorerState {
  const candidate = getNextAutoCandidate(state);
  if (!candidate) {
    return {
      ...state,
      autoCompleted: true,
      lastChangeSummary:
        'Kartan stannade automatiskt — alla identifierade nyckelfrågor är utforskade och nya grenar tillför inte längre ny riktning.',
    };
  }

  if (candidate.kind === 'template' && candidate.template) {
    const nextRev = state.revision + 1;
    let newNode = cloneTemplateNode(candidate.template, nextRev);
    const mergedNodes = [...state.nodes, newNode];
    const annotated = applyMeasurementModeAnnotations(
      mergedNodes,
      state.measurementMode,
      nextRev
    );
    // Keep only reconsideration highlight for nodes that changed due to this addition/mode
    const validIds = new Set(annotated.nodes.map((n) => n.id));
    const nextEdges = dedupeEdges([...state.edges, ...candidate.template.edges], validIds);
    newNode = annotated.nodes.find((n) => n.id === newNode.id) ?? newNode;

    const mergedHint = newNode.mergedFromNodeIds?.length
      ? ' (sammanfogat återkommande fynd från flera grenar)'
      : '';

    const draft: ExplorerState = {
      ...state,
      nodes: annotated.nodes,
      edges: nextEdges,
      revision: nextRev,
      newlyAddedIds: [newNode.id],
      reconsiderIds: state.reconsiderIds,
      lastChangeSummary: `Ny gren tillagd: ”${newNode.question}”${mergedHint}.`,
      autoCompleted: false,
    };

    const hasMore = getNextAutoCandidate(draft) !== null;
    return {
      ...draft,
      autoCompleted: !hasMore,
      lastChangeSummary: hasMore
        ? draft.lastChangeSummary
        : `Ny gren tillagd: ”${newNode.question}”${mergedHint}. Kartan har nått en stabil sammanfattning.`,
    };
  }

  if (candidate.kind === 'generic' && candidate.parentId && candidate.followUp) {
    const expanded = expandBranchWithQuestion(
      state,
      candidate.parentId,
      candidate.followUp.question,
      candidate.followUp.targetTemplateId,
      candidate.followUp.triggerKind
    );
    const hasMore = getNextAutoCandidate(expanded) !== null;
    return {
      ...expanded,
      autoCompleted: !hasMore,
    };
  }

  return { ...state, autoCompleted: true };
}

export function switchMeasurementMode(
  state: ExplorerState,
  nextMode: MeasurementMode
): ExplorerState {
  if (nextMode === state.measurementMode) return state;

  const nextRev = state.revision + 1;
  let nodes = [...state.nodes];
  let edges = [...state.edges];
  const newlyAddedIds: string[] = [];

  if (state.scenarioId === 'water_leaks') {
    // Remove branches tied to the OTHER measurement mode so the tree visibly reshapes
    const oppositeAffinity =
      nextMode === 'daily'
        ? 'quarter_hour'
        : nextMode === 'quarter_hour'
          ? 'daily'
          : null;

    nodes = nodes.filter((n) => {
      if (nextMode === 'unspecified' && n.measurementAffinity) return false;
      if (oppositeAffinity && n.measurementAffinity === oppositeAffinity) return false;
      return true;
    });

    if (nextMode === 'daily' || nextMode === 'quarter_hour') {
      // Ensure connector chain exists so the mode-specific branch attaches cleanly
      const requiredChain = [
        'n-need-sensors',
        'n-meter-frequency',
        nextMode === 'daily' ? 'n-daily-trends' : 'n-15min-mnf',
      ];

      for (const tplId of requiredChain) {
        if (!nodes.some((n) => n.id === tplId)) {
          const tpl = WATER_LEAK_FOLLOWUP_TEMPLATES.find((t) => t.node.id === tplId);
          if (tpl) {
            nodes.push(cloneTemplateNode(tpl, nextRev));
            edges.push(...tpl.edges);
            newlyAddedIds.push(tpl.node.id);
          }
        }
      }
    }
  }

  const annotated = applyMeasurementModeAnnotations(nodes, nextMode, nextRev);
  const validIds = new Set(annotated.nodes.map((n) => n.id));
  const cleanEdges = dedupeEdges(edges, validIds);
  const selectedStillExists = state.selectedNodeId ? validIds.has(state.selectedNodeId) : false;

  const modeLabel = MEASUREMENT_MODE_LABELS[nextMode];
  const summary =
    nextMode === 'unspecified'
      ? 'Mätfrekvens återställd till ej vald. Tidigare omprövningsmarkeringar rensades.'
      : `Bytte till ”${modeLabel}”: ${newlyAddedIds.length} ny${newlyAddedIds.length === 1 ? '' : 'a'} gren${newlyAddedIds.length === 1 ? '' : 'ar'} och ${annotated.reconsiderIds.length} tidigare slutsats${annotated.reconsiderIds.length === 1 ? '' : 'er'} markerade för omprövning.`;

  const nextState: ExplorerState = {
    ...state,
    measurementMode: nextMode,
    nodes: annotated.nodes,
    edges: cleanEdges,
    selectedNodeId: state.selectedNodeId
      ? selectedStillExists
        ? state.selectedNodeId
        : newlyAddedIds[newlyAddedIds.length - 1] ?? null
      : null,
    revision: nextRev,
    newlyAddedIds,
    reconsiderIds: annotated.reconsiderIds,
    lastChangeSummary: summary,
    autoCompleted: false,
  };

  return {
    ...nextState,
    autoCompleted: getNextAutoCandidate(nextState) === null,
  };
}

export function expandBranchWithQuestion(
  state: ExplorerState,
  parentId: string,
  questionText: string,
  targetTemplateId?: string,
  triggerKind: BranchTriggerKind = 'egen_fraga'
): ExplorerState {
  const cleanQuestion = questionText.trim();
  if (!cleanQuestion) return state;

  const parent = state.nodes.find((n) => n.id === parentId);
  if (!parent) return state;

  const nextRev = state.revision + 1;

  // 1) If targetTemplateId matches an existing template in water_leaks:
  if (targetTemplateId) {
    const alreadyExists = state.nodes.find((n) => n.id === targetTemplateId);
    if (alreadyExists) {
      const linkEdge: ExplorerEdge = {
        id: `e-link-${parentId}-${alreadyExists.id}`,
        from: parentId,
        to: alreadyExists.id,
        label: 'Kopplad fråga',
        kind: 'cross_link',
      };
      const validIds = new Set(state.nodes.map((n) => n.id));
      return {
        ...state,
        edges: dedupeEdges([...state.edges, linkEdge], validIds),
        selectedNodeId: alreadyExists.id,
        lastChangeSummary: `Kopplade ”${parent.shortLabel.replace('\n', ' ')}” till befintlig gren ”${alreadyExists.question}” (sammanfogat för att undvika dubletter).`,
      };
    }

    const tpl = WATER_LEAK_FOLLOWUP_TEMPLATES.find((t) => t.node.id === targetTemplateId);
    if (tpl) {
      const newNode = cloneTemplateNode(tpl, nextRev, cleanQuestion);
      const nextNodes = [...state.nodes, newNode];
      const annotated = applyMeasurementModeAnnotations(
        nextNodes,
        state.measurementMode,
        nextRev
      );
      const validIds = new Set(annotated.nodes.map((n) => n.id));
      const candidateEdges: ExplorerEdge[] = [
        ...tpl.edges,
        ...(tpl.edges.some((e) => e.from === parentId && e.to === newNode.id)
          ? []
          : [
              {
                id: `e-custom-${parentId}-${newNode.id}`,
                from: parentId,
                to: newNode.id,
                label: 'Följdfråga',
                kind: 'primary' as const,
              },
            ]),
      ];

      const draft: ExplorerState = {
        ...state,
        nodes: annotated.nodes,
        edges: dedupeEdges([...state.edges, ...candidateEdges], validIds),
        selectedNodeId: newNode.id,
        collapsedIds: state.collapsedIds.filter((id) => id !== parentId),
        revision: nextRev,
        newlyAddedIds: [newNode.id],
        lastChangeSummary: `Utforskat vidare från ”${parent.shortLabel.replace('\n', ' ')}”: ”${newNode.question}”.`,
        autoCompleted: false,
      };
      return {
        ...draft,
        autoCompleted: getNextAutoCandidate(draft) === null,
      };
    }
  }

  // 2) Create a brand new user-driven branch cleanly anchored to parentId
  const customId = `u-${nextRev}-${Math.random().toString(36).slice(2, 6)}`;
  const modeNote =
    state.measurementMode === 'daily'
      ? 'Notera att du valt ”bara dygnsvärden”, så svaret bör prövas mot flerdagarsupplösning.'
      : state.measurementMode === 'quarter_hour'
        ? 'Notera att du valt ”mätvärden var 15:e minut”, så korta tidsfönster kan mätas direkt.'
        : 'Välj gärna mätfrekvens ovan om svaret beror på hur tätt data samlas in.';

  const newNode: ExplorerNode = {
    id: customId,
    shortLabel: makeShortLabel(cleanQuestion),
    question: cleanQuestion,
    triggerKind,
    whyEmerged: `Din egen följdfråga utifrån grenen ”${parent.shortLabel.replace('\n', ' ')}”.`,
    shortAnswer: `Lokal demohypotes: den här frågan prövar ett konkret antagande i ”${parent.shortLabel.replace('\n', ' ')}” innan du lägger tid på full utveckling eller ansökan. ${modeNote}`,
    projectImplication:
      'Gör frågan till ett litet ja/nej-test under första pilotveckan så att ni får ett säkert svar utan att gissa.',
    sourceFacts: [
      {
        id: `f-${customId}`,
        statement:
          'Ingen live-sökning är körd på denna egna gren ännu. Den bygger på din projektkontext i lokal demoläge och kan senare starta en avgränsad Deep Research-körning inom vald tids- och kostnadsbudget.',
        sourceLabel: 'Lokal demokontext · Ej live-verifierad',
        isDemo: true,
      },
    ],
    conclusions: [
      'Formulera vilket mätbart svar som skulle få dig att ändra projektplanen.',
    ],
    ideas: [
      `Stäm av ”${cleanQuestion}” direkt med en tilltänkt pilotpartner eller teknisk mottagare innan specifikationen låses.`,
    ],
    conflictingInfo: [],
    openQuestions: [
      'Vilket underlag (loggfil, kostnadsuppskattning eller intervju) ger snabbast svar på denna fråga?',
    ],
    suggestedFollowUps: [],
    createdAtRevision: nextRev,
    updatedAtRevision: nextRev,
    autoPriority: 40,
    isUserCreated: true,
  };

  const newEdge: ExplorerEdge = {
    id: `e-${parentId}-${customId}`,
    from: parentId,
    to: customId,
    label: triggerKind === 'egen_fraga' ? 'Egen följdfråga' : 'Följdspår',
    kind: 'primary',
  };

  return {
    ...state,
    nodes: [...state.nodes, newNode],
    edges: [...state.edges, newEdge],
    selectedNodeId: customId,
    collapsedIds: state.collapsedIds.filter((id) => id !== parentId),
    revision: nextRev,
    newlyAddedIds: [customId],
    lastChangeSummary: `Lade till din följdfråga ”${cleanQuestion}” under ”${parent.shortLabel.replace('\n', ' ')}”.`,
  };
}

export function toggleCollapseNode(state: ExplorerState, nodeId: string): ExplorerState {
  if (nodeId === 'root') return state;
  const exists = state.collapsedIds.includes(nodeId);
  return {
    ...state,
    collapsedIds: exists
      ? state.collapsedIds.filter((id) => id !== nodeId)
      : [...state.collapsedIds, nodeId],
  };
}

export function setAllCollapsed(state: ExplorerState, collapse: boolean): ExplorerState {
  if (!collapse) {
    return { ...state, collapsedIds: [] };
  }
  const parentsWithChildren = new Set<string>();
  for (const edge of state.edges) {
    if (edge.kind === 'primary' && edge.from !== 'root') {
      parentsWithChildren.add(edge.from);
    }
  }
  return {
    ...state,
    collapsedIds: Array.from(parentsWithChildren),
  };
}

export function saveNoteFromNode(
  state: ExplorerState,
  nodeId: string,
  text: string,
  category: SavedProjectNote['category']
): ExplorerState {
  const cleanText = text.trim();
  if (!cleanText) return state;
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node) return state;

  if (state.savedNotes.some((n) => n.nodeId === nodeId && n.text === cleanText)) {
    return state;
  }

  const note: SavedProjectNote = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    nodeId,
    nodeQuestion: node.question,
    text: cleanText,
    category,
    savedAt: new Date().toISOString(),
  };

  return {
    ...state,
    savedNotes: [note, ...state.savedNotes],
  };
}

export function removeSavedNote(state: ExplorerState, noteId: string): ExplorerState {
  return {
    ...state,
    savedNotes: state.savedNotes.filter((n) => n.id !== noteId),
  };
}

/**
 * Deterministic left-to-right tree layout for rendering the interactive Mermaid map.
 * Respects collapsed subtrees and avoids any box overlaps.
 */
export function computeTreeLayout(
  nodes: ExplorerNode[],
  edges: ExplorerEdge[],
  collapsedIds: string[]
): ExplorerTreeLayout {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const collapsedSet = new Set(collapsedIds);
  const childrenByParent = new Map<string, string[]>();
  const hasParent = new Set<string>();

  for (const edge of edges) {
    if (edge.kind !== 'primary') continue;
    if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to)) continue;
    if (hasParent.has(edge.to)) continue;
    hasParent.add(edge.to);
    const list = childrenByParent.get(edge.from) ?? [];
    list.push(edge.to);
    childrenByParent.set(edge.from, list);
  }

  // Fallback for any disconnected non-root node
  for (const node of nodes) {
    if (node.id !== 'root' && !hasParent.has(node.id) && nodeMap.has('root')) {
      const list = childrenByParent.get('root') ?? [];
      list.push(node.id);
      childrenByParent.set('root', list);
      hasParent.add(node.id);
    }
  }

  const countAllDescendants = (id: string, visited = new Set<string>()): number => {
    if (visited.has(id)) return 0;
    visited.add(id);
    const kids = childrenByParent.get(id) ?? [];
    let total = 0;
    for (const k of kids) {
      total += 1 + countAllDescendants(k, visited);
    }
    return total;
  };

  const { nodeWidth, nodeHeight, colGap, rowGap, padX, padY } = TREE_LAYOUT_CONSTANTS;
  const placedNodes: PlacedExplorerNode[] = [];
  const visibleNodeIds = new Set<string>();

  const measureSubtreeHeight = (id: string, visited = new Set<string>()): number => {
    if (visited.has(id)) return nodeHeight;
    visited.add(id);
    const kids = childrenByParent.get(id) ?? [];
    if (kids.length === 0 || collapsedSet.has(id)) {
      return nodeHeight;
    }
    let sum = 0;
    kids.forEach((kid, idx) => {
      if (idx > 0) sum += rowGap;
      sum += measureSubtreeHeight(kid, visited);
    });
    return Math.max(nodeHeight, sum);
  };

  const placeSubtree = (
    id: string,
    depth: number,
    topY: number,
    visited = new Set<string>()
  ): number => {
    if (visited.has(id)) return topY;
    visited.add(id);
    const node = nodeMap.get(id);
    if (!node) return topY;

    const kids = childrenByParent.get(id) ?? [];
    const isCollapsed = collapsedSet.has(id);
    const hiddenDescendantCount = isCollapsed ? countAllDescendants(id) : 0;
    const subtreeH = measureSubtreeHeight(id);

    const x = padX + depth * (nodeWidth + colGap);
    const y = topY + (subtreeH - nodeHeight) / 2;

    placedNodes.push({
      node,
      x,
      y,
      width: nodeWidth,
      height: nodeHeight,
      depth,
      hasChildren: kids.length > 0,
      isCollapsed,
      hiddenDescendantCount,
    });
    visibleNodeIds.add(id);

    if (!isCollapsed && kids.length > 0) {
      let cursorY = topY;
      for (const kid of kids) {
        const kidH = measureSubtreeHeight(kid);
        placeSubtree(kid, depth + 1, cursorY, visited);
        cursorY += kidH + rowGap;
      }
    }

    return topY + subtreeH;
  };

  const rootId = nodeMap.has('root') ? 'root' : nodes[0]?.id;
  if (rootId) {
    placeSubtree(rootId, 0, padY);
  }

  const visibleEdges = edges.filter(
    (e) => visibleNodeIds.has(e.from) && visibleNodeIds.has(e.to)
  );

  const maxX = placedNodes.reduce((acc, p) => Math.max(acc, p.x + p.width), 0);
  const maxY = placedNodes.reduce((acc, p) => Math.max(acc, p.y + p.height), 0);

  return {
    placedNodes,
    visibleEdges,
    width: Math.max(640, maxX + padX),
    height: Math.max(420, maxY + padY),
  };
}

function escapeMermaidText(text: string): string {
  return text
    .replace(/"/g, "'")
    .replace(/[[\](){}]/g, '')
    .replace(/\n/g, '<br/>');
}

function sanitizeMermaidId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_');
}

/**
 * Generates genuine, valid Mermaid flowchart LR markup directly from the
 * structured ExplorerState model (never parsed back from Mermaid text).
 */
export function generateMermaidCode(state: ExplorerState): string {
  const layout = computeTreeLayout(state.nodes, state.edges, state.collapsedIds);
  const newSet = new Set(state.newlyAddedIds);
  const lines: string[] = [
    'flowchart LR',
    `  %% Projektutforskaren (demo) · Mätdata: ${MEASUREMENT_MODE_LABELS[state.measurementMode]}`,
  ];

  for (const placed of layout.placedNodes) {
    const n = placed.node;
    const mid = sanitizeMermaidId(n.id);
    const suffixParts: string[] = [];
    if (newSet.has(n.id)) suffixParts.push('NY');
    if (n.needsReconsideration) suffixParts.push('OMPRÖVAS');
    if (placed.isCollapsed && placed.hiddenDescendantCount > 0) {
      suffixParts.push(`+${placed.hiddenDescendantCount}`);
    }
    const suffix = suffixParts.length > 0 ? `<br/>[${suffixParts.join(' · ')}]` : '';
    const label = `${escapeMermaidText(n.shortLabel)}${suffix}`;

    if (n.id === 'root') {
      lines.push(`  ${mid}(["${label}"])`);
    } else if (n.triggerKind === 'syntes') {
      lines.push(`  ${mid}{{"${label}"}}`);
    } else {
      lines.push(`  ${mid}["${label}"]`);
    }
  }

  for (const edge of layout.visibleEdges) {
    const fromId = sanitizeMermaidId(edge.from);
    const toId = sanitizeMermaidId(edge.to);
    const label = escapeMermaidText(edge.label);
    if (edge.kind === 'primary') {
      lines.push(`  ${fromId} -->|"${label}"| ${toId}`);
    } else {
      lines.push(`  ${fromId} -.->|"${label}"| ${toId}`);
    }
  }

  lines.push('');
  lines.push('  classDef rot fill:#0f172a,stroke:#38bdf8,stroke-width:2px,color:#f8fafc;');
  lines.push('  classDef ny fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5;');
  lines.push('  classDef omprovas fill:#451a03,stroke:#f59e0b,stroke-width:2px,color:#fef3c7;');
  lines.push('  classDef syntes fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#eef2ff;');

  for (const placed of layout.placedNodes) {
    const n = placed.node;
    const mid = sanitizeMermaidId(n.id);
    if (n.id === 'root') {
      lines.push(`  class ${mid} rot;`);
    } else if (n.needsReconsideration) {
      lines.push(`  class ${mid} omprovas;`);
    } else if (newSet.has(n.id)) {
      lines.push(`  class ${mid} ny;`);
    } else if (n.triggerKind === 'syntes') {
      lines.push(`  class ${mid} syntes;`);
    }
  }

  return lines.join('\n');
}

/**
 * Exports the full structured exploration tree + saved notes + Mermaid diagram
 * as a clean Markdown blueprint / Spec-kit document.
 */
export function generateExplorerMarkdown(state: ExplorerState): string {
  const mermaid = generateMermaidCode(state);
  const reconsideredNodes = state.nodes.filter((n) => n.needsReconsideration);
  const lines: string[] = [
    `# Projektutforskaren — Forskningsunderlag & Blueprint`,
    '',
    `> **Obs:** Genererat från lokala demodata och dina egna anteckningar i Projektutforskaren. Inga slutsatser har skrivits in i projektbeskrivning eller ansökan automatiskt.`,
    '',
    `- **Projektfråga:** ${state.projectText}`,
    `- **Vald mätförutsättning:** ${MEASUREMENT_MODE_LABELS[state.measurementMode]}`,
    `- **Antal grenar:** ${state.nodes.length} · **Revision:** ${state.revision}`,
    `- **Senaste ändring:** ${state.lastChangeSummary}`,
    '',
  ];

  if (reconsideredNodes.length > 0) {
    lines.push('## Slutsatser som behöver omprövas');
    lines.push('');
    for (const node of reconsideredNodes) {
      lines.push(`- **${node.question}:** ${node.reconsiderationNote ?? 'Behöver granskas igen.'}`);
    }
    lines.push('');
  }

  if (state.savedNotes.length > 0) {
    lines.push('## Sparade projektanteckningar (dina utvalda insikter)');
    lines.push('');
    for (const note of state.savedNotes) {
      const cat =
        note.category === 'kallfakta'
          ? 'Källfakta'
          : note.category === 'slutsats'
            ? 'Slutsats'
            : 'Idé';
      lines.push(`- **[${cat}]** ${note.text} *(från: ${note.nodeQuestion})*`);
    }
    lines.push('');
  }

  lines.push('## Forskningskarta (Mermaid)');
  lines.push('');
  lines.push('```mermaid');
  lines.push(mermaid);
  lines.push('```');
  lines.push('');
  lines.push('## Detaljer per gren');
  lines.push('');

  for (const node of state.nodes) {
    lines.push(`### ${node.question}`);
    lines.push(`- **Varför spåret uppstod:** ${node.whyEmerged}`);
    lines.push(`- **Kort svar:** ${node.shortAnswer}`);
    lines.push(`- **Vad betyder det för projektet:** ${node.projectImplication}`);
    if (node.needsReconsideration && node.reconsiderationNote) {
      lines.push(`- **Omprövas:** ${node.reconsiderationNote}`);
    }
    if (node.sourceFacts.length > 0) {
      lines.push('- **Källfakta (demo):**');
      for (const f of node.sourceFacts) {
        lines.push(`  - ${f.statement} *(${f.sourceLabel})*`);
      }
    }
    if (node.conclusions.length > 0) {
      lines.push('- **Slutsatser:**');
      for (const c of node.conclusions) {
        lines.push(`  - ${c}`);
      }
    }
    if (node.ideas.length > 0) {
      lines.push('- **Idéer:**');
      for (const idea of node.ideas) {
        lines.push(`  - ${idea}`);
      }
    }
    if (node.conflictingInfo.length > 0) {
      lines.push('- **Motstridiga uppgifter:**');
      for (const ci of node.conflictingInfo) {
        lines.push(`  - ${ci}`);
      }
    }
    if (node.openQuestions.length > 0) {
      lines.push('- **Öppna frågor:**');
      for (const oq of node.openQuestions) {
        lines.push(`  - ${oq}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}
