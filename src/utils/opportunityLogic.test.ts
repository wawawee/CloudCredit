import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEMO_GRANTS,
  DEMO_PROCUREMENTS,
  GRANT_EXAMPLE_PRESETS,
} from '../data/demoOpportunities.ts';
import {
  computeGrantSummary,
  computeProcurementSummary,
  DEFAULT_GRANT_FILTERS,
  DEFAULT_PROCUREMENT_FILTERS,
  evaluateGrant,
  filterAndSortGrants,
  filterAndSortProcurements,
  parseSekInput,
} from './opportunityLogic.ts';

const REF_DATE = new Date('2026-12-31T12:00:00Z');

describe('Utlysningar — generell matchningslogik och alla fyra exempel', () => {
  it('exkluderar alltid poster som saknar beloppsunderlag', () => {
    const allMatches = filterAndSortGrants(DEMO_GRANTS, DEFAULT_GRANT_FILTERS, REF_DATE);
    assert.equal(
      allMatches.some((e) => e.grant.id === 'grant-stiftelse-saknar-belopp-demo'),
      false,
      'Post utan beloppsunderlag får aldrig räknas som matchning',
    );
    assert.ok(allMatches.length >= 10, 'Ska visa gott om varierade utlysningar i standardvyn');
  });

  it('visar rikstäckande stöd även när en specifik kommun valts', () => {
    const matches = filterAndSortGrants(
      DEMO_GRANTS,
      { ...DEFAULT_GRANT_FILTERS, location: 'Örebro' },
      REF_DATE,
    );
    assert.ok(
      matches.some((e) => e.grant.geography.scope === 'municipality' && e.grant.geography.label.includes('Örebro')),
      'Ska visa lokala Örebro-stöd',
    );
    assert.ok(
      matches.some((e) => e.grant.geography.scope === 'nationwide'),
      'Ska även behålla rikstäckande stöd när Örebro valts',
    );
    assert.equal(
      matches.some((e) => e.grant.id === 'grant-stockholm-kultur-2027'),
      false,
      'Ska inte visa lokalt stöd som bara gäller Stockholms stad',
    );
  });

  it('ger olika omgångar egna stabila id:n även när de delar webbadress', () => {
    const omg1 = DEMO_GRANTS.find((g) => g.id === 'grant-vinnova-ai-vatten-2027-omg1');
    const omg2 = DEMO_GRANTS.find((g) => g.id === 'grant-vinnova-ai-vatten-2027-omg2');
    assert.ok(omg1 && omg2);
    assert.equal(omg1.source.url, omg2.source.url);
    assert.notEqual(omg1.id, omg2.id);
    assert.notEqual(omg1.roundId, omg2.roundId);
  });

  it('Exempel 1: Örebro syförening 300 kr -> matchar lovstöd (tak 20 000 kr), men försvinner vid sluten medlemsträff mellan loven', () => {
    const preset = GRANT_EXAMPLE_PRESETS.find((p) => p.id === 'ex-orebro-syforening');
    assert.ok(preset);

    const openMatches = filterAndSortGrants(
      DEMO_GRANTS,
      { ...DEFAULT_GRANT_FILTERS, ...preset.filters },
      REF_DATE,
    );
    assert.ok(
      openMatches.some((e) => e.grant.id === 'grant-orebro-lov-2026-omg1'),
      'Lovaktivitetsbidrag med tak 20 000 kr ska matcha 300 kr för öppen sportlovsverkstad',
    );
    assert.equal(
      openMatches.some((e) => e.grant.id === 'grant-mucf-fritid-2027'),
      false,
      'Stöd med minimibelopp 50 000 kr ska inte matcha 300 kr',
    );

    // Ändra texten till sluten medlemsträff mellan loven -> just lovstödet ska försvinna!
    const closedMatches = filterAndSortGrants(
      DEMO_GRANTS,
      {
        ...DEFAULT_GRANT_FILTERS,
        ...preset.filters,
        query:
          'Örebro syförening söker 300 kr till garn för en sluten medlemsträff mellan loven för barn 10–14 år',
      },
      REF_DATE,
    );
    assert.equal(
      closedMatches.some((e) => e.grant.id === 'grant-orebro-lov-2026-omg1'),
      false,
      'Lovaktivitetsbidraget ska försvinna vid sluten medlemsträff mellan loven',
    );
  });

  it('Exempel 2: Svenskt AB 500 000 kr / 900 000 kr AI vattenläckor (utan projekttid) -> visar relevant AI/vatten-stöd, ej jordbruk eller 5G 3–15 Mkr', () => {
    const preset = GRANT_EXAMPLE_PRESETS.find((p) => p.id === 'ex-ab-ai-vatten');
    assert.ok(preset);

    const matches = filterAndSortGrants(
      DEMO_GRANTS,
      { ...DEFAULT_GRANT_FILTERS, ...preset.filters },
      REF_DATE,
    );
    assert.ok(
      matches.some((e) => e.grant.id === 'grant-vinnova-ai-vatten-2027-omg1'),
      'Ska matcha Vinnovas AI-vatten-utlysning trots att projekttiden saknas',
    );
    assert.equal(
      matches.some((e) => e.grant.id === 'grant-jordbruksverket-precision-2027'),
      false,
      'Ska inte visa jordbruksstöd för AI mot vattenläckor',
    );
    assert.equal(
      matches.some((e) => e.grant.id === 'grant-vinnova-5g-automation-2027'),
      false,
      'Ska inte visa 5G-stöd med 3 Mkr i minimibidrag',
    );
  });

  it('Exempel 3: Industribolag + 5G-leverantör 4 Mkr / 10 Mkr / 24 mån -> visar 5G 3–15 Mkr (max 50 %) och frågar inte på nytt om besvarade fakta', () => {
    const preset = GRANT_EXAMPLE_PRESETS.find((p) => p.id === 'ex-industri-5g');
    assert.ok(preset);

    const filters = { ...DEFAULT_GRANT_FILTERS, ...preset.filters };
    const matches = filterAndSortGrants(DEMO_GRANTS, filters, REF_DATE);
    const fiveG = matches.find((e) => e.grant.id === 'grant-vinnova-5g-automation-2027');
    assert.ok(fiveG, '5G-stödet 3–15 Mkr och högst 50 % ska visas för 4 Mkr av 10 Mkr');

    // Kontrollera att redan besvarade krav (konsortium, projekttid 24 mån, budget 10 Mkr) inte frågas igen
    const remainingFacts = fiveG.remainingRequirements.map((r) => r.answeredByFact);
    assert.equal(remainingFacts.includes('consortium'), false);
    assert.equal(remainingFacts.includes('duration'), false);
    assert.equal(remainingFacts.includes('budget'), false);
    assert.equal(
      fiveG.remainingRequirements.some((r) => r.id === 'req-5g-agreement'),
      true,
      'Återstående obesvarat krav (IPR-avtal) ska fortfarande visas en gång',
    );
  });

  it('Exempel 4: Idrottsförening i Örebro med LOK-stöd och 150 aktiviteter -> räknar fram 2 500 + 10 × 150 = 4 000 kr som delbelopp', () => {
    const preset = GRANT_EXAMPLE_PRESETS.find((p) => p.id === 'ex-idrott-lok');
    assert.ok(preset);

    const filters = { ...DEFAULT_GRANT_FILTERS, ...preset.filters };
    const matches = filterAndSortGrants(DEMO_GRANTS, filters, REF_DATE);
    const lok = matches.find((e) => e.grant.id === 'grant-orebro-lok-komplement-2027');
    assert.ok(lok, 'Kommunalt aktivitetsstöd i Örebro ska visas');
    assert.ok(lok.formulaCalculation, 'Formelberäkning ska finnas');
    assert.equal(lok.formulaCalculation.calculatedSek, 4000);
    assert.equal(lok.formulaCalculation.expression, '2 500 + 10 × 150 = 4 000 kr');
    assert.match(lok.formulaCalculation.partialNote, /inte ett garanterat slutbelopp/i);

    // Ändra aktiviteter från 150 till 200 -> ska räkna om dynamiskt!
    const updatedEval = evaluateGrant(lok.grant, { ...filters, activityCount: '200' });
    assert.equal(updatedEval.formulaCalculation?.calculatedSek, 4500);
    assert.equal(updatedEval.formulaCalculation?.expression, '2 500 + 10 × 200 = 4 500 kr');
  });

  it('beräknar KPI-siffror utan att summera oförenliga stödtak', () => {
    const matches = filterAndSortGrants(DEMO_GRANTS, DEFAULT_GRANT_FILTERS, REF_DATE);
    const summary = computeGrantSummary(matches, REF_DATE);
    assert.equal(summary.matchCount, matches.length);
    assert.ok(summary.closingWithin30Days >= 3);
    assert.equal(summary.nearestDeadlineDate, '2027-01-22');
    assert.equal(summary.nearestDeadlineDays, 22);
  });

  it('tolkar svenska beloppsformat korrekt (kr, tkr, Mkr)', () => {
    assert.equal(parseSekInput('300'), 300);
    assert.equal(parseSekInput('500 000 kr'), 500_000);
    assert.equal(parseSekInput('4 Mkr'), 4_000_000);
    assert.equal(parseSekInput('2,5 mkr'), 2_500_000);
  });
});

describe('Upphandlingar — filtrering, delkontrakt och sortering', () => {
  it('håller isär delkontrakt med samma annons-URL och visar rikstäckande vid kommunval', () => {
    const orebroProcs = filterAndSortProcurements(
      DEMO_PROCUREMENTS,
      { ...DEFAULT_PROCUREMENT_FILTERS, location: 'Örebro' },
      REF_DATE,
    );
    const lot1 = orebroProcs.find((p) => p.id === 'proc-orebro-va-sensor-2027-lot1');
    const lot2 = orebroProcs.find((p) => p.id === 'proc-orebro-va-sensor-2027-lot2');
    assert.ok(lot1 && lot2);
    assert.equal(lot1.source.url, lot2.source.url);
    assert.notEqual(lot1.lotId, lot2.lotId);
    assert.ok(
      orebroProcs.some((p) => p.deliveryLocation.scope === 'nationwide'),
      'Rikstäckande upphandlingar ska synas även när Örebro valts',
    );
    assert.equal(
      orebroProcs.some((p) => p.id === 'proc-malmo-skola-webb-2027'),
      false,
      'Malmö-upphandling ska inte visas för Örebro',
    );
  });

  it('sorterar efter sista frågedag och beräknar 30-dagars KPI korrekt', () => {
    const byQuestions = filterAndSortProcurements(
      DEMO_PROCUREMENTS,
      { ...DEFAULT_PROCUREMENT_FILTERS, sortBy: 'questions_deadline' },
      REF_DATE,
    );
    assert.equal(byQuestions[0].id, 'proc-goteborg-cybersakerhet-2027');
    const summary = computeProcurementSummary(byQuestions, REF_DATE);
    assert.equal(summary.matchCount, DEMO_PROCUREMENTS.length);
    assert.ok(summary.closingWithin30Days >= 4);
  });
});
