import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WATER_LEAK_DEFAULT_TEXT,
  advanceAutoExploration,
  computeTreeLayout,
  createExplorerState,
  expandBranchWithQuestion,
  generateExplorerMarkdown,
  generateMermaidCode,
  getNextAutoCandidate,
  saveNoteFromNode,
  switchMeasurementMode,
  toggleCollapseNode,
} from './explorerEngine.ts';

test('skapar en kompakt startkarta med rot och 4 startspår för vattenläckor', () => {
  const state = createExplorerState(WATER_LEAK_DEFAULT_TEXT);
  assert.equal(state.scenarioId, 'water_leaks');
  assert.equal(state.nodes.length, 5);
  assert.equal(state.edges.length, 4);
  assert.equal(state.newlyAddedIds.length, 4);
  assert.equal(state.autoCompleted, false);
});

test('automatisk tillväxt skapar oväntad sensorgren, nattförbrukning, AI-vs-tröskel och pilotförslag och stannar sedan', () => {
  let state = createExplorerState(WATER_LEAK_DEFAULT_TEXT);
  const visitedOrder: string[] = [];

  for (let i = 0; i < 12; i += 1) {
    const next = getNextAutoCandidate(state);
    if (!next) break;
    state = advanceAutoExploration(state);
    if (state.newlyAddedIds[0]) visitedOrder.push(state.newlyAddedIds[0]);
  }

  assert.equal(state.autoCompleted, true);
  assert.ok(visitedOrder.includes('n-need-sensors'));
  assert.ok(visitedOrder.includes('n-meter-frequency'));
  assert.ok(visitedOrder.includes('n-night-consumption'));
  assert.ok(visitedOrder.includes('n-ai-vs-threshold'));
  assert.ok(visitedOrder.includes('n-pilot-proposal'));
  assert.equal(visitedOrder[0], 'n-need-sensors');

  // Verify recurring finding merge edge exists
  const mergeEdge = state.edges.find(
    (e) => e.from === 'n-prior-pilots' && e.to === 'n-night-consumption' && e.kind === 'merge'
  );
  assert.ok(mergeEdge, 'n-night-consumption ska sammanfoga fynd från n-prior-pilots');
});

test('val mellan dygnsvärden och 15-minutersdata ändrar kartan och markerar slutsatser som behöver omprövas', () => {
  let state = createExplorerState(WATER_LEAK_DEFAULT_TEXT);
  // Grow a few steps first
  state = advanceAutoExploration(state); // n-need-sensors
  state = advanceAutoExploration(state); // n-ai-vs-threshold
  state = advanceAutoExploration(state); // n-meter-frequency
  state = advanceAutoExploration(state); // n-night-consumption

  const daily = switchMeasurementMode(state, 'daily');
  assert.equal(daily.measurementMode, 'daily');
  assert.ok(daily.nodes.some((n) => n.id === 'n-daily-trends'));
  assert.ok(!daily.nodes.some((n) => n.id === 'n-15min-mnf'));
  assert.ok(daily.newlyAddedIds.includes('n-daily-trends'));
  assert.ok(daily.reconsiderIds.includes('n-need-sensors'));
  assert.ok(daily.reconsiderIds.includes('n-night-consumption'));
  const sensorDaily = daily.nodes.find((n) => n.id === 'n-need-sensors');
  assert.equal(sensorDaily?.needsReconsideration, true);

  const quarter = switchMeasurementMode(daily, 'quarter_hour');
  assert.equal(quarter.measurementMode, 'quarter_hour');
  assert.ok(quarter.nodes.some((n) => n.id === 'n-15min-mnf'));
  assert.ok(!quarter.nodes.some((n) => n.id === 'n-daily-trends'));
  assert.ok(quarter.newlyAddedIds.includes('n-15min-mnf'));
  assert.ok(quarter.reconsiderIds.includes('n-need-sensors'));
});

test('egen fråga och sparad anteckning ändrar aldrig användarens projektbeskrivning automatiskt', () => {
  const originalText = 'Vi vill använda AI för att hitta vattenläckor i kommunala ledningsnät';
  let state = createExplorerState(originalText);

  state = expandBranchWithQuestion(
    state,
    'n-existing-data',
    'Kan vi testa på 2024 års CSV-export först?'
  );
  assert.equal(state.projectText, originalText);
  assert.equal(state.nodes.length, 6);
  const created = state.nodes.find((n) => n.isUserCreated);
  assert.ok(created);

  state = saveNoteFromNode(state, created.id, 'Starta med 12 mån CSV-export.', 'ide');
  assert.equal(state.projectText, originalText);
  assert.equal(state.savedNotes.length, 1);
});

test('fälla ihop en gren döljer underträd i layouten och genererar giltig Mermaid och Markdown', () => {
  let state = createExplorerState(WATER_LEAK_DEFAULT_TEXT);
  state = switchMeasurementMode(state, 'quarter_hour');

  const openLayout = computeTreeLayout(state.nodes, state.edges, []);
  const collapsedState = toggleCollapseNode(state, 'n-existing-data');
  const collapsedLayout = computeTreeLayout(
    collapsedState.nodes,
    collapsedState.edges,
    collapsedState.collapsedIds
  );

  assert.ok(collapsedLayout.placedNodes.length < openLayout.placedNodes.length);
  const collapsedNode = collapsedLayout.placedNodes.find((p) => p.node.id === 'n-existing-data');
  assert.ok(collapsedNode && collapsedNode.hiddenDescendantCount >= 3);

  const mermaid = generateMermaidCode(state);
  assert.ok(mermaid.startsWith('flowchart LR'));
  assert.ok(mermaid.includes('n_15min_mnf'));

  const stateWithNote = saveNoteFromNode(state, 'n-15min-mnf', 'Noll hårdvara i pilot 1', 'slutsats');
  const md = generateExplorerMarkdown(stateWithNote);
  assert.ok(md.includes('```mermaid'));
  assert.ok(md.includes('Noll hårdvara i pilot 1'));
  assert.ok(md.includes('Källfakta (demo)'));
});
