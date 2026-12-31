import type {
  ExplorerEdge,
  ExplorerNode,
  ExplorerPreset,
  MeasurementMode,
} from '../types/explorer.ts';

/**
 * Lokala, tydligt märkta demodata för Idé 001 · Projektutforskaren.
 * Inga påhittade akademiska referenser, inga externa API-anrop.
 * Varje nod är strukturerad så att Mermaid-vyn, mobil-listan och exporten
 * genereras direkt från samma modell.
 */

export const EXPLORER_PRESETS: ExplorerPreset[] = [
  {
    id: 'preset-water-leaks',
    label: 'AI för vattenläckor i kommunala nät (huvuddemo)',
    subtitle: 'Utmanar sensorinköp, jämför AI mot tröskelvärde och reagerar på dygns- vs 15-min-data',
    projectText: 'Vi vill använda AI för att hitta vattenläckor i kommunala ledningsnät',
    recommendedMeasurementMode: 'unspecified',
  },
  {
    id: 'preset-5g-factory',
    label: 'Privat 5G för fabriksautomation',
    subtitle: 'Utforskar om Wi-Fi 6E/kabel räcker innan 5G-pilot och hur latenskrav testas',
    projectText:
      'Industribolag och separat 5G-leverantör vill testa privat 5G för fabriksautomation i produktionslinan',
  },
  {
    id: 'preset-energy-heat',
    label: 'AI-styrning av fjärrvärme i flerbostadshus',
    subtitle: 'Jämför självlärande styrning mot enkel väderkurva på befintliga undercentraler',
    projectText:
      'Vi vill använda AI för att minska värmetoppar i kommunala bostadsbolags fjärrvärmecentraler',
  },
];

export interface WaterLeakNodeTemplate {
  node: Omit<ExplorerNode, 'createdAtRevision' | 'updatedAtRevision'>;
  edges: ExplorerEdge[];
  /** Conditions required before auto-growth can pick this node */
  requiresNodeIds: string[];
  allowedModes?: MeasurementMode[];
}

export function buildWaterLeakInitialGraph(projectText: string): {
  nodes: ExplorerNode[];
  edges: ExplorerEdge[];
} {
  const root: ExplorerNode = {
    id: 'root',
    shortLabel: 'AI för vattenläckor\ni kommunala nät',
    question: projectText.trim() || 'Vi vill använda AI för att hitta vattenläckor i kommunala ledningsnät',
    triggerKind: 'rot',
    whyEmerged: 'Utgångspunkt från din projektbeskrivning (kräver ingen vald utlysning).',
    shortAnswer:
      'Idén adresserar ett verkligt kommunalt problem, men den största risken är att börja med dyr hårdvara eller tung AI innan man testat vad kommunens befintliga mätdata och enklare regler redan klarar.',
    projectImplication:
      'Använd kartan för att testa de tre viktigaste antagandena innan du bygger produkt eller skriver ansökan: mätdata, falsklarm och billigaste möjliga pilot.',
    sourceFacts: [
      {
        id: 'f-root-1',
        statement:
          'Kommunala VA-nät har ofta 10–20 % vattenförlust i ledningsnätet, men läckor upptäcks ofta först vid synliga skador eller hög nattförbrukning.',
        sourceLabel: 'Lokal demokunskap · VA-branschöversikt (ej liveverifierad)',
        isDemo: true,
      },
    ],
    conclusions: [
      'Ett litet, verifierbart pilotförsök på befintliga data ger starkare beslutsunderlag än en stor förstudie.',
    ],
    ideas: [
      'Testa ett 4–6 veckors skuggförsök hos en medelstor kommun innan sensorinköp.',
    ],
    conflictingInfo: [],
    openQuestions: [
      'Vilken tidsupplösning har kommunens befintliga mätare (dygnsvärden eller 15-minutersdata)?',
      'Hur många falsklarm per vecka orkar driftteknikerna faktiskt agera på?',
    ],
    suggestedFollowUps: [],
    createdAtRevision: 1,
    updatedAtRevision: 1,
    autoPriority: 0,
  };

  const initialBranches: ExplorerNode[] = [
    {
      id: 'n-methods',
      shortLabel: 'Sätt att upptäcka\nläckor idag',
      question: 'Vilka sätt finns att upptäcka vattenläckor idag — och var brister de?',
      triggerKind: 'startspar',
      whyEmerged: 'Startspår: förstå befintliga metoder innan AI väljs som lösning.',
      shortAnswer:
        'Kommuner använder främst zonindelning (DMA), nattligt minimiflöde (MNF), akustisk lyssning och enkla flödeströsklar. Stora rörbrott syns snabbt, men smygande läckor och falsklarm är huvudproblemet.',
      projectImplication:
        'Din AI måste bevisa att den slår kommunens befintliga tröskelvärde vid samma antal falsklarm — annars kommer driftorganisationen inte använda den.',
      sourceFacts: [
        {
          id: 'f-meth-1',
          statement:
            'Nattligt minimiflöde (MNF) mellan ca kl. 02:00 och 04:00 är standardmetod för att se avvikande basflöde i en zon.',
          sourceLabel: 'Lokal demokunskap · Metodik för VA-zoner (demo)',
          isDemo: true,
        },
        {
          id: 'f-meth-2',
          statement:
            'Akustiska korrelatorer och lyssningsutrustning ger hög precision vid punktlokalisering men är dyra att sätta upp brett i hela nätet.',
          sourceLabel: 'Lokal demokunskap · Fältmetoder VA (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Enkel tröskelvärdeslarmning på zonflöde fångar redan en stor del av större läckor — AI:s verkliga mervärde måste ligga i smygande läckor eller färre falsklarm.',
      ],
      ideas: [
        'Kombinera flödesanalys för zonvarning med befintlig mobil akustisk lyssning först när en zon flaggas.',
      ],
      conflictingInfo: [
        'Leverantörer hävdar ofta 30–50 % snabbare upptäckt med ML, medan VA-tekniker i fält vittnar om att larmtrötthet gör att nya dashboards slutar läsas.',
      ],
      openQuestions: [
        'Upptäcker AI faktiskt fler verkliga läckor än ett enkelt tröskelvärde vid lika många falsklarm?',
      ],
      suggestedFollowUps: [
        {
          id: 'sf-benchmark',
          question:
            'Upptäcker AI fler verkliga läckor än ett vanligt tröskelvärde vid lika många falsklarm?',
          whyItMatters: 'Avgör om AI behövs överhuvudtaget eller om regelbaserat larm räcker.',
          triggerKind: 'alternativ',
          targetTemplateId: 'n-ai-vs-threshold',
        },
      ],
      createdAtRevision: 1,
      updatedAtRevision: 1,
      autoPriority: 70,
    },
    {
      id: 'n-prior-pilots',
      shortLabel: 'Tidigare försök\n& lärdomar',
      question: 'Vad hände i tidigare kommunala försök med digital läcksökning?',
      triggerKind: 'startspar',
      whyEmerged: 'Startspår: lär av tidigare VA-piloter så ni inte upprepar kända misstag.',
      shortAnswer:
        'Flera kommunala piloter har visat teknisk potential på historisk data men fastnat vid driftsättning på grund av många falsklarm, smutsiga data (saknade mätpunkter) och lång upphandlingsprocess.',
      projectImplication:
        'Designa piloten runt driftteknikerns vardag (max 1–2 larm/vecka med tydlig orsak) och verifiera datakvaliteten första veckan.',
      sourceFacts: [
        {
          id: 'f-prior-1',
          statement:
            'Återkommande fynd i kommunala VA-piloter: falsklarm och bristande koppling till arbetsorder gör att larmverktyg slutar användas efter projektslut.',
          sourceLabel: 'Lokal demokunskap · Sammanställning VA-piloter (demo)',
          isDemo: true,
        },
        {
          id: 'f-prior-2',
          statement:
            'Datatvätt (bortfall, mätarbyten, oplanerade ventilavstängningar) tar ofta 50–70 % av tiden i första piloten.',
          sourceLabel: 'Lokal demokunskap · Erfarenhetsbild data-piloter (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Största risken är inte modellarkitekturen utan larmtrötthet och oren mätdata.',
      ],
      ideas: [
        'Börja med en anonymiserad historisk datadump på 12 månader där 3–5 kända historiska läckor är markerade.',
      ],
      conflictingInfo: [
        'Innovationsansökningar belönar ofta avancerad AI-höjd, medan VA-chefer hellre vill ha ett enkelt, begripligt larm de litar på.',
      ],
      openQuestions: [
        'Har en kommunal pilotpartner historiska loggar över kända lagade läckor att utvärdera mot?',
      ],
      suggestedFollowUps: [
        {
          id: 'sf-prior-benchmark',
          question:
            'Upptäcker AI fler verkliga läckor än ett vanligt tröskelvärde vid lika många falsklarm?',
          whyItMatters: 'Säkrar att ni mäter träffsäkerhet vid realistisk falsklarmstakt.',
          triggerKind: 'alternativ',
          targetTemplateId: 'n-ai-vs-threshold',
        },
      ],
      createdAtRevision: 1,
      updatedAtRevision: 1,
      autoPriority: 65,
    },
    {
      id: 'n-existing-data',
      shortLabel: 'Tillgängliga\nmätdata i nätet',
      question: 'Vilka flödes- och mätdata har kommuner redan i sina ledningsnät?',
      triggerKind: 'startspar',
      whyEmerged: 'Startspår: undersök vilken data som finns innan nya sensorer budgeteras.',
      shortAnswer:
        'Många kommuner har redan fjärravlästa zonmätare, pumpstationsdata i SCADA och smarta kundmätare under utrullning — men rapporteringsintervallet varierar kraftigt mellan dygnsvärden och 15-minutersdata.',
      projectImplication:
        'Det här fyndet kan sänka din pilotbudget dramatiskt: om befintliga mätare räcker behöver du inte köpa eller montera nya sensorer i fas 1.',
      sourceFacts: [
        {
          id: 'f-data-1',
          statement:
            'Kommunala VA-organisationer loggar normalt utgående flöde vid vattenverk, tryckstegringsstationer och större zonmätare (DMA) i befintligt SCADA-system.',
          sourceLabel: 'Lokal demokunskap · Kommunal VA-infrastruktur (demo)',
          isDemo: true,
        },
        {
          id: 'f-data-2',
          statement:
            'Utbyggnaden av fjärravlästa vattenmätare (NB-IoT/LoRaWAN/wM-Bus) ger allt fler kommuner data, men ofta konfigurerat för fakturering (dygns- eller månadsvärden) för att spara batteri.',
          sourceLabel: 'Lokal demokunskap · Mätarinfrastruktur (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Innan hårdvara köps in måste man pröva om befintliga SCADA- och zonmätare redan ger tillräcklig signal.',
      ],
      ideas: [
        'Be om en enkel CSV-export av 12 månaders flödesdata från 2–3 DMA-zoner som nollkostnadstest.',
      ],
      conflictingInfo: [
        'Faktureringsmätare kan rapportera för sällan (dygnsvis) för snabba larm, medan SCADA-zonmätare ofta har hög upplösning men täcker stora områden.',
      ],
      openQuestions: [
        'Behöver vi alls köpa nya sensorer, eller räcker befintliga flödesmätare för ett första test?',
      ],
      suggestedFollowUps: [
        {
          id: 'sf-no-sensors',
          question: 'Behöver vi köpa nya sensorer?',
          whyItMatters: 'Fyndet om befintliga zon- och SCADA-mätare kan halvera pilotkostnaden.',
          triggerKind: 'motargument',
          targetTemplateId: 'n-need-sensors',
        },
      ],
      createdAtRevision: 1,
      updatedAtRevision: 1,
      autoPriority: 95,
    },
    {
      id: 'n-partners-funding',
      shortLabel: 'Pilotpartners &\nfinansieringsspår',
      question: 'Vilka pilotpartners kan testa snabbt — och hur finansierar man smartast?',
      triggerKind: 'startspar',
      whyEmerged: 'Startspår: finansiering och pilotpartner är ett spår bland flera, inte ett krav för analysen.',
      shortAnswer:
        'Medelstora kommunala VA-bolag (t.ex. i mellanstora städer med 2–5 testzoner) har ofta kortare beslutsvägar än storstadsregioner. En liten mjukvarupilot kan rymmas inom direktupphandling eller mindre Vinnova/Energimyndigheten-stöd.',
      projectImplication:
        'Ett litet pilotförsök under 500–600 tkr öppnar både kommunal direktupphandling och snabbare bidragsutlysningar — utan tungt konsortium.',
      sourceFacts: [
        {
          id: 'f-part-1',
          statement:
            'Direktupphandlingsgränsen i svensk offentlig sektor ger kommuner möjlighet att köpa mindre avgränsade piloter utan full LOU-annonsering (kontrollera aktuell beloppsgräns per upphandlande myndighet).',
          sourceLabel: 'Lokal demokunskap · Offentliga pilotspår (demo)',
          isDemo: true,
        },
        {
          id: 'f-part-2',
          statement:
            'Flera svenska utlysningar (t.ex. inom tillämpad AI och resurseffektiv vatten-/energiteknik) kräver 30–40 % egen medfinansiering men passar små piloter på 500–900 tkr.',
          sourceLabel: 'Lokal demokunskap · Koppling till katalogen (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Att minska pilotens hårdvarukostnad gör det mycket lättare att få ett första ja från ett kommunalt VA-bolag.',
      ],
      ideas: [
        'Erbjud en gratis 2-veckors datakvalitetskontroll på historisk CSV som insteg till en betald 6-veckors pilot.',
      ],
      conflictingInfo: [
        'Offentligt bidrag ger högre budget men 3–6 månaders väntetid; en liten direktbetald pilot startar snabbare men ger lägre intäkt initialt.',
      ],
      openQuestions: [
        'Vilken typ av pilotbevis (t.ex. falsklarm per vecka) behöver en VA-chef för att godkänna fas 2?',
      ],
      suggestedFollowUps: [
        {
          id: 'sf-pilot-synth',
          question: 'Hur kan ett litet, billigt pilotförsök utformas utifrån allt vi hittat?',
          whyItMatters: 'Knyter ihop mätdata, tröskeltest och partner till en konkret plan.',
          triggerKind: 'syntes',
          targetTemplateId: 'n-pilot-proposal',
        },
      ],
      createdAtRevision: 1,
      updatedAtRevision: 1,
      autoPriority: 50,
    },
  ];

  const edges: ExplorerEdge[] = initialBranches.map((b) => ({
    id: `e-root-${b.id}`,
    from: 'root',
    to: b.id,
    label: b.id === 'n-existing-data' ? 'Befintlig data' : b.id === 'n-methods' ? 'Metoder' : b.id === 'n-prior-pilots' ? 'Tidigare försök' : 'Partner & spår',
    kind: 'primary',
  }));

  return {
    nodes: [root, ...initialBranches],
    edges,
  };
}

/**
 * Pool of finding-driven follow-up branches for the water-leak demo.
 * Each branch explains WHY it emerged from prior findings and can react dynamically
 * to whether the user chose daily values vs 15-minute values!
 */
export const WATER_LEAK_FOLLOWUP_TEMPLATES: WaterLeakNodeTemplate[] = [
  {
    requiresNodeIds: ['n-existing-data'],
    node: {
      id: 'n-need-sensors',
      shortLabel: 'Behöver vi köpa\nnya sensorer?',
      question: 'Behöver vi köpa nya sensorer?',
      triggerKind: 'motargument',
      whyEmerged:
        'Uppstod ur fyndet om befintliga zon- och SCADA-mätare: hårdvaruinköp kan vara onödigt i första piloten.',
      shortAnswer:
        'Sannolikt inte i första steget — om befintliga zonmätare rapporterar tillräckligt tätt. Hårdvara driver upp kostnad, installationstid och upphandlingströskel.',
      projectImplication:
        'Testa mjukvara på befintliga flödesmätare först. Köp bara nya fältsensorer om mätfrekvensen visar sig för gles eller om zonerna är för stora för att peka ut läckor.',
      sourceFacts: [
        {
          id: 'f-sens-1',
          statement:
            'Installation av nya fältsensorer i VA-brunnar kräver ofta fältpersonal, kapslingsklass IP68, batteribudget och längre godkännandeprocess än ren mjukvaruanalys.',
          sourceLabel: 'Lokal demokunskap · VA-drift & hårdvara (demo)',
          isDemo: true,
        },
        {
          id: 'f-sens-2',
          statement:
            'Befintliga zonflödesmätare finns redan anslutna till SCADA i många svenska kommuner.',
          sourceLabel: 'Lokal demokunskap · Befintliga mätdata (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Att hoppa över nya sensorer i pilot 1 kan spara månader och hundratusentals kronor.',
      ],
      ideas: [
        'Använd kommunens nuvarande zonmätare i fas 1 och komplettera med portabla kläm-on-flödesmätare bara i zoner med konstaterad avvikelse.',
      ],
      conflictingInfo: [
        'Om kommunen bara lagrar dygnsvärden räcker befintliga data sämre för snabb läckagedetektering — då måste slutsatsen omprövas.',
      ],
      openQuestions: [
        'Hur ofta rapporterar mätarna i praktiken (dygnsvärden eller 15-minutersdata)?',
        'Kan legitim nattförbrukning misstolkas som läckage?',
      ],
      suggestedFollowUps: [
        {
          id: 'sf-freq',
          question: 'Hur ofta rapporterar mätarna — och vilken skillnad gör dygnsvärden mot 15-minutersdata?',
          whyItMatters: 'Avgör direkt om nattligt minimiflöde kan analyseras utan ny hårdvara.',
          triggerKind: 'fynd',
          targetTemplateId: 'n-meter-frequency',
        },
        {
          id: 'sf-night',
          question: 'Kan nattförbrukning misstolkas som läckage?',
          whyItMatters: 'Falsklarm från nattliga brukare är en vanlig orsak till misslyckade piloter.',
          triggerKind: 'motargument',
          targetTemplateId: 'n-night-consumption',
        },
      ],
      autoPriority: 100,
    },
    edges: [
      {
        id: 'e-data-sensors',
        from: 'n-existing-data',
        to: 'n-need-sensors',
        label: 'Fynd: befintliga mätare',
        kind: 'primary',
      },
    ],
  },
  {
    requiresNodeIds: ['n-need-sensors'],
    node: {
      id: 'n-meter-frequency',
      shortLabel: 'Hur ofta rapporterar\nmätarna?',
      question: 'Hur ofta rapporterar kommunens mätare — och vad avgör det?',
      triggerKind: 'fynd',
      whyEmerged:
        'Följdfråga från sensorfrågan: befintliga mätare hjälper bara om tidsupplösningen räcker för att skilja läckor från normalt bruk.',
      shortAnswer:
        'Upplösningen är en vattendelare. Med 15-minutersdata kan du isolera nattligt minimiflöde (02:00–04:00) direkt, medan rena dygnsvärden döljer nattfönstret och kräver flerdagarstrender eller tätare loggning.',
      projectImplication:
        'Välj mätförutsättning i verktygsfältet ovan (dygnsvärden vs 15-minutersdata) för att se hur kartan, riskerna och pilotupplägget ändras direkt.',
      sourceFacts: [
        {
          id: 'f-freq-1',
          statement:
            'Kundmätare med batteridrift skickar ofta dygnsvärden (1 värde/24h) för att hålla 10–15 års batteritid, medan SCADA-zonmätare ofta kan logga var 5:e till 15:e minut.',
          sourceLabel: 'Lokal demokunskap · Mätarupplösning VA (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Ställ alltid frågan ”SCADA-zonmätare (15 min) eller kundmätare (dygn)?” i det allra första mötet med VA-chefen.',
      ],
      ideas: [
        'Kolla om befintliga zonmätare redan samplar tätare lokalt men bara exporteras dygnsvis till datalagret.',
      ],
      conflictingInfo: [
        'Tätare trådlös rapportering på batteridrivna mätare förkortar batterilivslängden markant, vilket kommuner ofta säger nej till.',
      ],
      openQuestions: [
        'Går det att få ut 15-minutersutdrag ur SCADA för 2–3 testzoner utan att röra kundmätarna?',
      ],
      suggestedFollowUps: [],
      autoPriority: 92,
    },
    edges: [
      {
        id: 'e-sensors-freq',
        from: 'n-need-sensors',
        to: 'n-meter-frequency',
        label: 'Följdfråga: upplösning',
        kind: 'primary',
      },
    ],
  },
  {
    requiresNodeIds: ['n-need-sensors'],
    node: {
      id: 'n-night-consumption',
      shortLabel: 'Kan nattförbrukning\nmisstas för läckage?',
      question: 'Kan legitim nattförbrukning misstolkas som läckage?',
      triggerKind: 'motargument',
      whyEmerged:
        'Motargument mot enkel nattanalys: även på befintliga mätare ger nattliga storförbrukare falsklarm om man inte skiljer mönster åt.',
      shortAnswer:
        'Ja — bagerier, sjukhus, tvätterier, skiftgående industri, spolande toaletter och automatisk bevattning skapar nattliga flödestoppar som ser ut som läckor i enkla larm.',
      projectImplication:
        'Det är precis här (skilja återkommande nattliga bruksmönster från ihållande basflödeshöjning) som smart analys kan motivera sig — men bara om ni har tillräckligt tät data och återkoppling från drift.',
      sourceFacts: [
        {
          id: 'f-night-1',
          statement:
            'En verklig rörläcka höjer normalt basflödet konstant över hela natten och flera dygn i rad, medan batch-förbrukning (t.ex. bageri/bevattning) ger tydliga start- och stoppkanter.',
          sourceLabel: 'Lokal demokunskap · Flödessignaturer VA (demo)',
          isDemo: true,
        },
        {
          id: 'f-night-2',
          statement:
            'Samma mönster återkommer från tidigare piloter: falsklarm som skickar ut tekniker på ”normal nattförbrukning” förstör förtroendet snabbast.',
          sourceLabel: 'Lokal demokunskap · Sammanfogat med tidigare VA-piloter (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Falsklarmshantering (särskilja återkommande nattförbrukning från ihållande basflödeslyft) är viktigare än maximal känslighet.',
      ],
      ideas: [
        'Bygg en enkel ”känd nattförbrukare”-lista per zon tillsammans med driftteknikern under vecka 1.',
      ],
      conflictingInfo: [
        'I små bostadszoner är nattförbrukningen jämn och lätt att modellera, men i blandade centrumzoner är variationen hög.',
      ],
      openQuestions: [
        'Hur många stora nattförbrukare (industri, hotell, lantbruk) finns i de tilltänkta testzonerna?',
      ],
      suggestedFollowUps: [],
      mergedFromNodeIds: ['n-prior-pilots', 'n-need-sensors'],
      autoPriority: 88,
    },
    edges: [
      {
        id: 'e-sensors-night',
        from: 'n-need-sensors',
        to: 'n-night-consumption',
        label: 'Risk: falsklarm nattetid',
        kind: 'primary',
      },
      {
        id: 'e-prior-night-merge',
        from: 'n-prior-pilots',
        to: 'n-night-consumption',
        label: 'Sammanfogat fynd: larmtrötthet',
        kind: 'merge',
      },
    ],
  },
  {
    requiresNodeIds: ['n-methods'],
    node: {
      id: 'n-ai-vs-threshold',
      shortLabel: 'AI mot enkelt\ntröskelvärde?',
      question:
        'Upptäcker AI fler verkliga läckor än ett vanligt tröskelvärde vid lika många falsklarm?',
      triggerKind: 'alternativ',
      whyEmerged:
        'Kritiskt motprov från metod- och pilotspåren: bevisa att AI slår en enkel baslinje innan dyr utveckling startas.',
      shortAnswer:
        'Det är ofta helt oprövat i början. Ett enkelt rullande tröskelvärde (t.ex. 7-dagars median + marginal) fångar många stora läckor nästan gratis — AI motiveras bara om den ger högre träff vid exakt samma falsklarmstak.',
      projectImplication:
        'Gör ”AI vs tröskelvärde vid fast falsklarmstak (t.ex. max 1 larm/vecka och zon)” till huvudtestet i piloten. Det ger både trovärdighet mot VA-chefen och starkare utvärderingsdel i en framtida ansökan.',
      sourceFacts: [
        {
          id: 'f-bench-1',
          statement:
            'Utvärdering med fixerad falsklarmstakt (precision/recall vid max X larm per månad) speglar driftteknikerns verkliga kapacitet bättre än abstrakta ROC-kurvor.',
          sourceLabel: 'Lokal demokunskap · Utvärderingsmetodik för larm (demo)',
          isDemo: true,
        },
        {
          id: 'f-bench-2',
          statement:
            'Enkel rullande baslinje på nattligt minimiflöde (MNF) tar ofta mindre än en dag att implementera som referensmodell.',
          sourceLabel: 'Lokal demokunskap · Baslinjemetoder VA (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Bygg tröskelvärdesbaslinjen först på dag 1 — låt AI:n tävla mot den på samma historiska data.',
      ],
      ideas: [
        'Testa tre nivåer parallellt: (1) enkel MNF-tröskel, (2) säsongs-/veckodagsjusterad baslinje, (3) lättviktig ML-anomalimodell.',
      ],
      conflictingInfo: [
        'Om datamängden bara har 2–4 historiska kända läckor är det statistiskt svårt att bevisa små skillnader mellan ML och regler utan längre skuggkörning.',
      ],
      openQuestions: [
        'Hur många verifierade historiska läckor finns dokumenterade med start- och lagningstid i kommunens ärendesystem?',
      ],
      suggestedFollowUps: [
        {
          id: 'sf-bench-pilot',
          question: 'Hur knyter vi ihop det till ett konkret, mindre pilotförsök?',
          whyItMatters: 'Gör insikterna direkt körbara på 4–6 veckor.',
          triggerKind: 'syntes',
          targetTemplateId: 'n-pilot-proposal',
        },
      ],
      autoPriority: 94,
    },
    edges: [
      {
        id: 'e-methods-bench',
        from: 'n-methods',
        to: 'n-ai-vs-threshold',
        label: 'Jämförelsetest',
        kind: 'primary',
      },
      {
        id: 'e-prior-bench-link',
        from: 'n-prior-pilots',
        to: 'n-ai-vs-threshold',
        label: 'Falsklarmstak',
        kind: 'cross_link',
      },
    ],
  },
  // Measurement-specific branch for DAILY values
  {
    requiresNodeIds: ['n-meter-frequency'],
    allowedModes: ['daily'],
    node: {
      id: 'n-daily-trends',
      shortLabel: '7–14 dagars\ndygnstrender?',
      question: 'Går det att hitta smygande läckor i 7–14 dagars dygnstrender — eller krävs kompletterande loggrar?',
      triggerKind: 'alternativ',
      measurementAffinity: 'daily',
      whyEmerged:
        'Valt läge ”Vi har bara dygnsvärden”: nattfönstret 02–04 syns inte, så analysen måste flyttas till flerdagarstrender och kompletterande punktmätning.',
      shortAnswer:
        'Med bara dygnsvärden kan du bara upptäcka större eller långvariga baslinjeskiften (7–14 dagar) — inte snabba nattliga avvikelser. Ett fåtal flyttbara kläm-on-loggrar i problemzoner kan bli nödvändigt.',
      projectImplication:
        'Sänk inte förväntan i tysthet: om kommunen bara har dygnsvärden, ändra pilotens mål till långsamma läckor (veckotrend) eller undersök om befintliga SCADA-zoner kan logga tätare.',
      sourceFacts: [
        {
          id: 'f-daily-1',
          statement:
            'Dygnsvärden blandar ihop dagstoppar (tvätt, dusch, industri, väder/bevattning) med basläckage, vilket höjer bruset markant jämfört med nattfönster.',
          sourceLabel: 'Lokal demokunskap · Analys på dygnsupplösning (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Ren AI på enbart dygnsvärden riskerar hög falsklarmstakt vid väderomslag (varm sommarvecka = bevattning).',
        'Tidigare antagande om ”helt utan nya sensorer” behöver omprövas för snabba läckor — överväg 2–3 portabla loggrar eller mjukvaruändring av avläsningsintervall.',
      ],
      ideas: [
        'Kombinera dygnsvolym med lokalt SMHI-väder (nederbörd/temperatur) för att filtrera bort bevattningstoppar.',
      ],
      conflictingInfo: [
        'Vissa större stamläckor syns ändå i 7-dagars rullande medelvärde, men tiden till upptäckt blir 5–10 dagar längre.',
      ],
      openQuestions: [
        'Kan kommunens befintliga zonmätare omkonfigureras till tim- eller 15-minutersloggning under en 6-veckors testperiod?',
      ],
      suggestedFollowUps: [],
      autoPriority: 96,
    },
    edges: [
      {
        id: 'e-freq-daily',
        from: 'n-meter-frequency',
        to: 'n-daily-trends',
        label: 'Bara dygnsvärden',
        kind: 'primary',
      },
    ],
  },
  // Measurement-specific branch for 15-MINUTE values
  {
    requiresNodeIds: ['n-meter-frequency'],
    allowedModes: ['quarter_hour'],
    node: {
      id: 'n-15min-mnf',
      shortLabel: 'Nattfönster 02–04\npå 15-min-data',
      question: 'Räcker nattligt minimiflöde (02:00–04:00) på 15-minutersdata för en noll-hårdvarupilot?',
      triggerKind: 'fynd',
      measurementAffinity: 'quarter_hour',
      whyEmerged:
        'Valt läge ”Vi har mätvärden var 15:e minut”: nattfönstret kan mätas direkt på befintlig data utan nya sensorer.',
      shortAnswer:
        'Ja! 15-minutersdata ger 8 datapunkter per natt under 02:00–04:00 — mer än tillräckligt för att separera stadigt läckage från korta nattliga brukstoppar utan att köpa en enda ny sensor.',
      projectImplication:
        'Du kan starta ett skarpt skuggtest inom veckor med noll hårdvarukostnad: jämför enkel MNF-tröskel mot din AI-modell på exakt samma 15-minutersström.',
      sourceFacts: [
        {
          id: 'f-15m-1',
          statement:
            'Med 15-minutersintervall går det att skilja en 30-minuters tankfyllning/bevattning från en konstant 24/7-läcka som höjer lägstanivån hela natten.',
          sourceLabel: 'Lokal demokunskap · 15-minuters MNF-analys (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Köp inga nya sensorer i pilot 1 — lägg hela fokus på falsklarmstak och att skilja kända nattförbrukare från nya basflödeslyft.',
      ],
      ideas: [
        'Träna en veckodagsprofil per zon (vardag vs helg) på 15-minutersdata och larma bara när nattens minimikvartil stiger 3 nätter i rad.',
      ],
      conflictingInfo: [
        '15-minutersdata avslöjar även små tillfälliga ventilmanövrar som kan ge spikar om de inte märks upp av driftpersonalen.',
      ],
      openQuestions: [
        'Finns 15-minutersdata historiskt för de senaste 6–12 månaderna så att skuggtestet kan köras retroaktivt direkt?',
      ],
      suggestedFollowUps: [],
      autoPriority: 96,
    },
    edges: [
      {
        id: 'e-freq-15m',
        from: 'n-meter-frequency',
        to: 'n-15min-mnf',
        label: '15-min-data finns',
        kind: 'primary',
      },
    ],
  },
  // Synthesis node tying branches together into a smaller pilot proposal
  {
    requiresNodeIds: ['n-need-sensors', 'n-ai-vs-threshold'],
    node: {
      id: 'n-pilot-proposal',
      shortLabel: 'Förslag: Mindre\npilotförsök (6 v)',
      question: 'Hur knyter vi ihop fynden till ett konkret, billigare pilotförsök?',
      triggerKind: 'syntes',
      whyEmerged:
        'Knyter ihop befintliga mätdata, nattförbrukning, AI-vs-tröskeltest och partnerval till ett skarpt pilotupplägg.',
      shortAnswer:
        'Kör en 6-veckors skuggpilot i 2–3 befintliga DMA-zoner hos en kommunal partner: bygg en enkel tröskelvärdesbaslinje vecka 1 och mät om AI hittar fler verkliga läckor vid max 1 falsklarm/vecka.',
      projectImplication:
        'Istället för ett stort 3 Mkr-hårdvaruprojekt kan du bevisa nytta på 6 veckor för en bråkdel av kostnaden — och använda resultatet som bevis i både upphandling och bidragsansökan.',
      sourceFacts: [
        {
          id: 'f-pilot-1',
          statement:
            'Kombination av befintlig zonmätning + tydligt falsklarmstak + parallell baslinje adresserar alla tre huvudorsaker till att tidigare VA-piloter stannat av.',
          sourceLabel: 'Lokal demokunskap · Sammanfogad syntes av kartans grenar (demo)',
          isDemo: true,
        },
      ],
      conclusions: [
        'Beslutskriterium efter 6 veckor: gå vidare till skarp drift endast om AI slår tröskelvärdet på kända/bekräftade läckor inom överenskommet falsklarmstak.',
        'Om bara dygnsvärden finns: justera piloten till 7–14 dagars trendanalys + 2–3 portabla loggrar i 1 referenszon.',
      ],
      ideas: [
        'Exportera denna karta som Markdown-underlag och använd som 2-sidig pilotbrief i första mötet med VA-chefen.',
      ],
      conflictingInfo: [],
      openQuestions: [
        'Vilken kommunal VA-chef kan ge er 12 månaders anonymiserad CSV-export för en nollkostnads-förkoll nästa vecka?',
      ],
      suggestedFollowUps: [],
      mergedFromNodeIds: ['n-need-sensors', 'n-ai-vs-threshold', 'n-partners-funding'],
      autoPriority: 80,
    },
    edges: [
      {
        id: 'e-bench-pilot',
        from: 'n-ai-vs-threshold',
        to: 'n-pilot-proposal',
        label: 'Testdesign',
        kind: 'primary',
      },
      {
        id: 'e-sensors-pilot',
        from: 'n-need-sensors',
        to: 'n-pilot-proposal',
        label: 'Utan dyr hårdvara',
        kind: 'cross_link',
      },
      {
        id: 'e-partner-pilot',
        from: 'n-partners-funding',
        to: 'n-pilot-proposal',
        label: 'Avgränsad pilot',
        kind: 'cross_link',
      },
    ],
  },
];

/**
 * Fallback generic initial graph when the user explores a completely different topic
 * (e.g. 5G factory automation, district heating, or any free-text idea).
 */
export function buildGenericInitialGraph(projectText: string): {
  nodes: ExplorerNode[];
  edges: ExplorerEdge[];
} {
  const clean = projectText.trim() || 'Mitt projektämne';
  const shortRoot = clean.length > 34 ? `${clean.slice(0, 32).trim()}…` : clean;

  const root: ExplorerNode = {
    id: 'root',
    shortLabel: shortRoot,
    question: clean,
    triggerKind: 'rot',
    whyEmerged: 'Din fria projektfråga (lokal demokarta — inga externa API-anrop).',
    shortAnswer:
      'Projektet kan brytas ner i fyra kritiska osäkerheter: befintliga alternativ, tillgängliga data/förutsättningar, billigaste möjliga test och väg till pilot eller finansiering.',
    projectImplication:
      'Börja med den gren där ett oväntat svar skulle förändra din projektplan mest — oftast om problemet redan kan lösas enklare med befintliga data.',
    sourceFacts: [
      {
        id: 'f-gen-root',
        statement:
          'Detta är en lokal demokarta genererad från din fria fråga. Byt till huvudexemplet ”AI för vattenläckor” för den fulla mätdata-simuleringen, eller ställ egna följdfrågor på valfri gren.',
        sourceLabel: 'Lokal demomotor (ej liveverifierad)',
        isDemo: true,
      },
    ],
    conclusions: [
      'Ett litet jämförelsetest mot dagens enklaste metod ger snabbast svar på om idén håller.',
    ],
    ideas: ['Ställ en egen kritisk fråga på valfri gren i sidopanelen för att bygga ut din egen karta.'],
    conflictingInfo: [],
    openQuestions: [
      'Vilket antagande i projektbeskrivningen är dyrast om det visar sig vara fel?',
    ],
    suggestedFollowUps: [],
    createdAtRevision: 1,
    updatedAtRevision: 1,
    autoPriority: 0,
  };

  const branches: ExplorerNode[] = [
    {
      id: 'g-baseline',
      shortLabel: 'Enklare alternativ\n& baslinje',
      question: `Kan problemet i ”${shortRoot}” lösas billigare utan ny avancerad teknik?`,
      triggerKind: 'motargument',
      whyEmerged: 'Startspår: ifrågasätt projektets tyngsta tekniska antagande tidigt.',
      shortAnswer:
        'Jämför alltid din tänkta lösning mot det enklaste regelbaserade eller befintliga alternativet vid samma kvalitet och arbetsinsats.',
      projectImplication:
        'Definiera en enkel baslinje redan dag 1 så ni snabbt ser var ert verkliga mervärde ligger.',
      sourceFacts: [
        {
          id: 'f-gen-base',
          statement: 'Tekniska piloter blir lättare att sälja in när de redovisar mätbar skillnad mot en enkel referensmetod.',
          sourceLabel: 'Lokal demokunskap (demo)',
          isDemo: true,
        },
      ],
      conclusions: ['Sätt ett konkret målkriterium som lösningen måste slå.'],
      ideas: ['Kör ett parallellt skuggtest under 4 veckor mot nuvarande arbetssätt.'],
      conflictingInfo: [],
      openQuestions: ['Vad kostar dagens sätt att hantera problemet i tid eller fel?'],
      suggestedFollowUps: [
        {
          id: 'sf-gen-test',
          question: 'Vilket minimalt jämförelsetest bevisar nyttan på 4–6 veckor?',
          whyItMatters: 'Minskar risk innan större investering eller ansökan.',
          triggerKind: 'syntes',
        },
      ],
      createdAtRevision: 1,
      updatedAtRevision: 1,
      autoPriority: 90,
    },
    {
      id: 'g-data',
      shortLabel: 'Befintliga data\n& mätkvalitet',
      question: 'Vilka befintliga data och system finns redan hos mottagaren?',
      triggerKind: 'startspar',
      whyEmerged: 'Startspår: befintliga data avgör om ny hårdvara eller integration behövs.',
      shortAnswer:
        'Kontrollera alltid upplösning, bortfall och ägarskap på befintlig data innan ni budgeterar nya sensorer eller datainsamling.',
      projectImplication:
        'Be om ett litet anonymiserat datautdrag innan ni skriver en full specifikation.',
      sourceFacts: [
        {
          id: 'f-gen-data',
          statement: 'Bristande datakvalitet och låg mätfrekvens är den vanligaste orsaken till försenade piloter.',
          sourceLabel: 'Lokal demokunskap (demo)',
          isDemo: true,
        },
      ],
      conclusions: ['Verifiera datatillgång innan arkitektur låses.'],
      ideas: ['Gör en 1-veckas datakontroll innan pilotstart.'],
      conflictingInfo: [],
      openQuestions: ['Räcker dagens mätintervall, eller behöver upplösningen ökas?'],
      suggestedFollowUps: [
        {
          id: 'sf-gen-hw',
          question: 'Behöver vi köpa ny hårdvara eller räcker befintlig mätning?',
          whyItMatters: 'Hårdvara kan fördubbla tid och kostnad i en pilot.',
          triggerKind: 'motargument',
        },
      ],
      createdAtRevision: 1,
      updatedAtRevision: 1,
      autoPriority: 85,
    },
    {
      id: 'g-pilot',
      shortLabel: 'Pilotpartner &\nfinansiering',
      question: 'Vem vill testa småskaligt — och behövs externt stöd?',
      triggerKind: 'startspar',
      whyEmerged: 'Startspår: finansiering är ett spår bland flera, inte enda vägen framåt.',
      shortAnswer:
        'En tydlig behovsägare med ett konkret delproblem väger tyngre än både långa projektplaner och tidiga ansökningar.',
      projectImplication:
        'Utforma ett avgränsat test som kan betalas direkt eller användas som underlag för utlysning.',
      sourceFacts: [
        {
          id: 'f-gen-pilot',
          statement: 'Små piloter med tydlig mottagare har lättare att attrahera både direktköp och innovationsstöd.',
          sourceLabel: 'Lokal demokunskap (demo)',
          isDemo: true,
        },
      ],
      conclusions: ['Sikta på en första pilot som ryms på 4–6 veckor.'],
      ideas: ['Exportera kartan som Markdown-brief till första partnermötet.'],
      conflictingInfo: [],
      openQuestions: ['Vilket konkret utfall kräver partnern för att gå vidare till steg 2?'],
      suggestedFollowUps: [],
      createdAtRevision: 1,
      updatedAtRevision: 1,
      autoPriority: 60,
    },
  ];

  return {
    nodes: [root, ...branches],
    edges: branches.map((b) => ({
      id: `e-root-${b.id}`,
      from: 'root',
      to: b.id,
      label: b.id === 'g-baseline' ? 'Motprov' : b.id === 'g-data' ? 'Förutsättningar' : 'Pilot & spår',
      kind: 'primary',
    })),
  };
}
