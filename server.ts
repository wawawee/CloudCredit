import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Modality, type LiveServerMessage } from '@google/genai';
import { createServer as createViteServer } from 'vite';

import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  appendUserChatMessage,
  clearUserChatMessages,
  createDealRecord,
  createUserClaim,
  deleteUserBookmark,
  deleteUserClaim,
  getDealById,
  getUserAlertSettings,
  getUserProfile,
  listAllDeals,
  listSavedResearchReports,
  listUserAlertDeliveries,
  listUserBookmarks,
  listUserChatMessages,
  listUserClaims,
  markDealVerified,
  recordAlertDelivery,
  saveResearchReport,
  updateUserProfile,
  upsertUserAlertSettings,
  upsertUserBookmark,
} from './src/db/repository.ts';
import {
  extractStructuredDealFromUntrustedText,
  liveAi,
  pollDeepResearch,
  rankDealsSemantically,
  runDealAdvisorChat,
  startDeepResearch,
  transcribeUploadedAudio,
  verifyDealLiveWithGoogleSearch,
} from './src/server/gemini.ts';
import { isExaConfigured, searchDealsWithExa } from './src/server/exa.ts';
import { canonicalizeUrl, inferCloudProvider, isSafeHttpUrl } from './src/utils/dealLogic.ts';
import { isValidEmailAddress, parseThresholdDaysCsv, sanitizeHeaderText } from './src/utils/emailAlerts.ts';
import {
  CLOUD_PROVIDER_ORDER,
  type ChatModelId,
  type CloudProvider,
  type ExaSearchPreset,
  type UserProfile,
} from './src/types/deals.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/flac',
]);

const ALLOWED_EMBED_MEDIA_PREFIXES = ['image/', 'audio/'];

const DEFAULT_PROFILE: UserProfile = {
  entityType: 'swedish_ab',
  fundingStage: 'bootstrapped',
  euSwedenOnly: true,
  hasCorporateCard: true,
  excludeDataTraining: false,
  onlyNoCreditCard: false,
};

function sanitizeProfile(input: Partial<UserProfile> | undefined): UserProfile {
  const entityType =
    input?.entityType === 'solo_dev' || input?.entityType === 'student'
      ? input.entityType
      : 'swedish_ab';
  const fundingStage =
    input?.fundingStage === 'pre_seed' || input?.fundingStage === 'vc_backed'
      ? input.fundingStage
      : 'bootstrapped';

  return {
    entityType,
    fundingStage,
    euSwedenOnly: typeof input?.euSwedenOnly === 'boolean' ? input.euSwedenOnly : true,
    hasCorporateCard: typeof input?.hasCorporateCard === 'boolean' ? input.hasCorporateCard : true,
    excludeDataTraining:
      typeof input?.excludeDataTraining === 'boolean' ? input.excludeDataTraining : false,
    onlyNoCreditCard: typeof input?.onlyNoCreditCard === 'boolean' ? input.onlyNoCreditCard : false,
  };
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // =========================================================================
  // 1. Deals Catalog & AI Structured Deal Extraction
  // =========================================================================
  app.get('/api/deals', async (_req, res) => {
    try {
      const deals = await listAllDeals();
      res.json({ deals });
    } catch (error: unknown) {
      console.error('GET /api/deals failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte hämta erbjudanden.') });
    }
  });

  app.post('/api/deals/extract', async (req, res) => {
    try {
      const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
      const sourceHint =
        typeof req.body?.sourceHint === 'string' && req.body.sourceHint.trim()
          ? req.body.sourceHint.trim()
          : 'Manuell inmatning';

      if (rawText.length < 10) {
        res.status(400).json({
          error: 'Klistra in minst 10 tecken (t.ex. en kampanjtext, beskrivning eller URL).',
        });
        return;
      }

      const candidate = await extractStructuredDealFromUntrustedText(rawText, sourceHint);
      res.json({ candidate });
    } catch (error: unknown) {
      console.error('POST /api/deals/extract failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Kunde inte extrahera erbjudandet.') });
    }
  });

  app.post('/api/deals', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const vendorName = typeof body.vendorName === 'string' ? body.vendorName.trim() : '';
      const vendorDomain = typeof body.vendorDomain === 'string' ? body.vendorDomain.trim().toLowerCase() : '';
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const redemptionUrl = typeof body.redemptionUrl === 'string' ? body.redemptionUrl.trim() : '';
      const valueDisplay = typeof body.valueDisplay === 'string' ? body.valueDisplay.trim() : '';
      const conditionsSummary =
        typeof body.conditionsSummary === 'string' ? body.conditionsSummary.trim() : '';

      if (!vendorName || !title || !valueDisplay || !conditionsSummary) {
        res.status(400).json({
          error: 'Leverantör, titel, värdebeskrivning och villkor måste fyllas i.',
        });
        return;
      }

      if (!isSafeHttpUrl(redemptionUrl)) {
        res.status(400).json({ error: 'Ange en giltig länk som börjar med https:// eller http://.' });
        return;
      }

      const canonicalUrl = canonicalizeUrl(redemptionUrl);
      const safeDomain =
        vendorDomain || new URL(canonicalUrl).hostname.replace(/^www\./, '');
      const slugBase = `${safeDomain}-${title}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 48);
      const slug = `${slugBase}-${Date.now().toString(36)}`;

      const cloudProvider: CloudProvider =
        typeof body.cloudProvider === 'string' &&
        (CLOUD_PROVIDER_ORDER as string[]).includes(body.cloudProvider)
          ? (body.cloudProvider as CloudProvider)
          : inferCloudProvider(vendorName, safeDomain, title);

      const created = await createDealRecord(
        {
          slug,
          vendorName,
          vendorDomain: safeDomain,
          cloudProvider,
          title,
          category: body.category || 'dev_tools',
          dealType: body.dealType || 'welcome_credit',
          status: 'ACTIVE',
          canonicalUrl,
          redemptionUrl,
          isAffiliateOrCreatorLink: Boolean(body.isAffiliateOrCreatorLink),
          promoCode:
            typeof body.promoCode === 'string' && body.promoCode.trim()
              ? body.promoCode.trim()
              : null,
          valueUsdMin:
            typeof body.valueUsdMin === 'number' && !Number.isNaN(body.valueUsdMin)
              ? body.valueUsdMin
              : null,
          valueUsdMax:
            typeof body.valueUsdMax === 'number' && !Number.isNaN(body.valueUsdMax)
              ? body.valueUsdMax
              : null,
          valueDisplay,
          validityMonths:
            typeof body.validityMonths === 'number' && body.validityMonths > 0
              ? Math.round(body.validityMonths)
              : null,
          bootstrappedOk: body.bootstrappedOk !== false,
          requiresVc: Boolean(body.requiresVc),
          requiresRegisteredCompany: Boolean(body.requiresRegisteredCompany),
          requiresCreditCard: Boolean(body.requiresCreditCard),
          studentOnly: Boolean(body.studentOnly),
          euSwedenEligible: body.euSwedenEligible !== false,
          dataTrainingOptInRequired: Boolean(body.dataTrainingOptInRequired),
          conditionsSummary,
          pitfallWarning:
            typeof body.pitfallWarning === 'string' && body.pitfallWarning.trim()
              ? body.pitfallWarning.trim()
              : null,
          evidenceQuote:
            typeof body.evidenceQuote === 'string' && body.evidenceQuote.trim()
              ? body.evidenceQuote.trim()
              : conditionsSummary.slice(0, 200),
          sourceLabel:
            typeof body.sourceLabel === 'string' && body.sourceLabel.trim()
              ? body.sourceLabel.trim()
              : 'Tillagd av användare',
          confidenceScore: 0.9,
          sightingCount: 1,
          offerDeadlineAt:
            typeof body.offerDeadlineAt === 'string' && body.offerDeadlineAt.trim()
              ? body.offerDeadlineAt.trim()
              : null,
          lastVerifiedAt: new Date().toISOString().slice(0, 10),
        },
        req.user!.uid,
      );

      res.status(201).json({ deal: created });
    } catch (error: unknown) {
      console.error('POST /api/deals failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte spara erbjudandet.') });
    }
  });

  // =========================================================================
  // 2. Smart Semantic & Multimodal Search (gemini-embedding-2)
  // =========================================================================
  app.post('/api/search/semantic', async (req, res) => {
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      const media = req.body?.media as { data?: string; mimeType?: string } | undefined;

      let validatedMedia: { data: string; mimeType: string } | undefined;
      if (media && (media.data || media.mimeType)) {
        if (!media.data || !media.mimeType) {
          res.status(400).json({ error: 'Bifogad fil saknar data eller MIME-typ.' });
          return;
        }
        const allowed = ALLOWED_EMBED_MEDIA_PREFIXES.some((prefix) =>
          media.mimeType!.startsWith(prefix),
        );
        if (!allowed) {
          res.status(400).json({
            error: 'Endast bild- och ljudfiler stöds för multimodal matchning.',
          });
          return;
        }
        validatedMedia = { data: media.data, mimeType: media.mimeType };
      }

      if (!query && !validatedMedia) {
        res.status(400).json({ error: 'Skriv en sökfråga eller ladda upp en bild/ljudfil.' });
        return;
      }

      const allDeals = await listAllDeals();
      const matches = await rankDealsSemantically(allDeals, query, validatedMedia);
      res.json({ matches: matches.slice(0, 12) });
    } catch (error: unknown) {
      console.error('POST /api/search/semantic failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Semantisk matchning misslyckades.') });
    }
  });

  // =========================================================================
  // 3. Live Google Search Verification & Discovery (gemini-helium + google_search)
  // =========================================================================
  app.post('/api/deals/verify-live', async (req, res) => {
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      const dealId =
        typeof req.body?.dealId === 'number' && Number.isInteger(req.body.dealId)
          ? req.body.dealId
          : null;

      if (!query && !dealId) {
        res.status(400).json({ error: 'Ange en fråga eller välj ett erbjudande att verifiera.' });
        return;
      }

      const dealContext = dealId ? await getDealById(dealId) : null;
      const effectiveQuery =
        query ||
        (dealContext
          ? `Är ${dealContext.vendorName} ${dealContext.title} fortfarande aktivt och vilka villkor gäller just nu?`
          : '');

      const result = await verifyDealLiveWithGoogleSearch(effectiveQuery, dealContext);

      if (dealContext) {
        await markDealVerified(dealContext.id, result.verifiedAt);
      }

      res.json({ verification: result });
    } catch (error: unknown) {
      console.error('POST /api/deals/verify-live failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Live-verifiering med Google Sök misslyckades.') });
    }
  });

  // =========================================================================
  // 3b. Exa Neural Deal Radar (server-side EXA_API_KEY)
  // =========================================================================
  app.get('/api/search/exa/status', (_req, res) => {
    res.json({ configured: isExaConfigured() });
  });

  app.post('/api/search/exa', async (req, res) => {
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      if (query.length < 2 || query.length > 400) {
        res.status(400).json({ error: 'Ange en sökfråga på mellan 2 och 400 tecken.' });
        return;
      }

      const rawPreset = typeof req.body?.preset === 'string' ? req.body.preset : 'all';
      const validPresets: ExaSearchPreset[] = [
        'all',
        'community',
        'newsletters',
        'official_perks',
      ];
      const preset: ExaSearchPreset = validPresets.includes(rawPreset as ExaSearchPreset)
        ? (rawPreset as ExaSearchPreset)
        : 'all';

      const numResults =
        typeof req.body?.numResults === 'number' && Number.isFinite(req.body.numResults)
          ? Math.max(1, Math.min(10, Math.round(req.body.numResults)))
          : 6;

      const recentDays =
        typeof req.body?.recentDays === 'number' && Number.isFinite(req.body.recentDays)
          ? Math.max(7, Math.min(730, Math.round(req.body.recentDays)))
          : 365;

      const results = await searchDealsWithExa({ query, preset, numResults, recentDays });
      res.json({ results, query, preset });
    } catch (error: unknown) {
      console.error('POST /api/search/exa failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Exa-sökningen misslyckades.') });
    }
  });

  // =========================================================================
  // 4. Autonomous Deep Research Agent (deep-research-preview-04-2026)
  // =========================================================================
  app.get('/api/research/saved', requireAuth, async (req: AuthRequest, res) => {
    try {
      const reports = await listSavedResearchReports(req.user!.uid, req.user!.email ?? '');
      res.json({ reports });
    } catch (error: unknown) {
      console.error('GET /api/research/saved failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte hämta sparade analyser.') });
    }
  });

  app.post('/api/research/saved', requireAuth, async (req: AuthRequest, res) => {
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      const interactionId =
        typeof req.body?.interactionId === 'string' ? req.body.interactionId.trim() : '';
      const reportMarkdown =
        typeof req.body?.reportMarkdown === 'string' ? req.body.reportMarkdown.trim() : '';
      const citations = Array.isArray(req.body?.citations) ? req.body.citations : [];

      if (!query || !interactionId || !reportMarkdown) {
        res.status(400).json({ error: 'Saknar rapportinnehåll att spara.' });
        return;
      }

      const saved = await saveResearchReport(req.user!.uid, req.user!.email ?? '', {
        query,
        interactionId,
        status: 'completed',
        reportMarkdown,
        citations,
      });
      res.status(201).json({ report: saved });
    } catch (error: unknown) {
      console.error('POST /api/research/saved failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte spara djupanalysen.') });
    }
  });

  app.post('/api/research', async (req, res) => {
    try {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      if (topic.length < 8) {
        res.status(400).json({ error: 'Beskriv ditt forskningsuppdrag (minst 8 tecken).' });
        return;
      }
      const profile = sanitizeProfile(req.body?.profile);
      const started = await startDeepResearch(topic, profile);
      res.json(started);
    } catch (error: unknown) {
      console.error('POST /api/research failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Kunde inte starta Deep Research-agenten.') });
    }
  });

  app.get('/api/research/:interactionId', async (req, res) => {
    try {
      const interactionId = req.params.interactionId?.trim();
      if (!interactionId || interactionId.length > 160) {
        res.status(400).json({ error: 'Ogiltigt interactionId.' });
        return;
      }
      const status = await pollDeepResearch(interactionId);
      res.json(status);
    } catch (error: unknown) {
      console.error('GET /api/research/:interactionId failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Kunde inte hämta status för djupanalysen.') });
    }
  });

  // =========================================================================
  // 5. Multi-Turn Gemini Advisor Chat (4 selectable models)
  // =========================================================================
  app.get('/api/chat/history', requireAuth, async (req: AuthRequest, res) => {
    try {
      const messages = await listUserChatMessages(req.user!.uid, req.user!.email ?? '');
      res.json({ messages });
    } catch (error: unknown) {
      console.error('GET /api/chat/history failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte hämta chatthistorik.') });
    }
  });

  app.delete('/api/chat/history', requireAuth, async (req: AuthRequest, res) => {
    try {
      await clearUserChatMessages(req.user!.uid, req.user!.email ?? '');
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('DELETE /api/chat/history failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte rensa chatthistorik.') });
    }
  });

  app.post('/api/chat', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!message) {
        res.status(400).json({ error: 'Skriv ett meddelande till rådgivaren.' });
        return;
      }

      const model = (typeof req.body?.model === 'string'
        ? req.body.model
        : 'gemini-helium') as ChatModelId;
      const useGoogleSearch = Boolean(req.body?.useGoogleSearch);
      const profile = sanitizeProfile(req.body?.profile);
      const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
      const history = rawHistory
        .filter(
          (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
            typeof m === 'object' &&
            m !== null &&
            ((m as { role?: string }).role === 'user' ||
              (m as { role?: string }).role === 'assistant') &&
            typeof (m as { content?: unknown }).content === 'string',
        )
        .slice(-12);

      const allDeals = await listAllDeals();
      const result = await runDealAdvisorChat({
        model,
        history,
        message,
        profile,
        deals: allDeals,
        useGoogleSearch,
      });

      if (req.user) {
        await appendUserChatMessage(req.user.uid, req.user.email ?? '', 'user', message);
        await appendUserChatMessage(
          req.user.uid,
          req.user.email ?? '',
          'assistant',
          result.reply,
          result.modelUsed,
        );
      }

      res.json(result);
    } catch (error: unknown) {
      console.error('POST /api/chat failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Chattförfrågan misslyckades.') });
    }
  });

  // =========================================================================
  // 6. Audio Transcription (Pre-recorded via gemini-3.5-transcribe)
  // =========================================================================
  app.post('/api/transcribe/file', async (req, res) => {
    try {
      const data = typeof req.body?.data === 'string' ? req.body.data : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.toLowerCase() : '';

      if (!data || !ALLOWED_AUDIO_MIMES.has(mimeType)) {
        res.status(400).json({
          error: 'Ladda upp en giltig ljudfil (MP3, WAV, WebM, OGG, M4A eller FLAC).',
        });
        return;
      }

      const transcript = await transcribeUploadedAudio(data, mimeType);
      res.json({ transcript });
    } catch (error: unknown) {
      console.error('POST /api/transcribe/file failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Kunde inte transkribera ljudfilen.') });
    }
  });

  // =========================================================================
  // 7. User Profile & Active Credit Portfolio Claims (Cloud SQL + Firebase Auth)
  // =========================================================================
  app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getUserProfile(req.user!.uid, req.user!.email ?? '');
      res.json({ profile });
    } catch (error: unknown) {
      console.error('GET /api/profile failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte hämta profil.') });
    }
  });

  app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const sanitized = sanitizeProfile(req.body?.profile ?? DEFAULT_PROFILE);
      const profile = await updateUserProfile(req.user!.uid, req.user!.email ?? '', sanitized);
      res.json({ profile });
    } catch (error: unknown) {
      console.error('PUT /api/profile failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte uppdatera profil.') });
    }
  });

  app.get('/api/claims', requireAuth, async (req: AuthRequest, res) => {
    try {
      const claims = await listUserClaims(req.user!.uid, req.user!.email ?? '');
      res.json({ claims });
    } catch (error: unknown) {
      console.error('GET /api/claims failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Kunde inte hämta aktiverade krediter.') });
    }
  });

  app.post('/api/claims', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dealId = Number(req.body?.dealId);
      const accountAlias =
        typeof req.body?.accountAlias === 'string' ? req.body.accountAlias.trim() : '';
      const activatedAt =
        typeof req.body?.activatedAt === 'string' ? req.body.activatedAt.trim() : '';
      const expiresAt = typeof req.body?.expiresAt === 'string' ? req.body.expiresAt.trim() : '';
      const creditAmountUsd =
        req.body?.creditAmountUsd !== undefined && req.body?.creditAmountUsd !== null && req.body?.creditAmountUsd !== ''
          ? Number(req.body.creditAmountUsd)
          : null;
      const autoBillsAfterExpiry = req.body?.autoBillsAfterExpiry !== false;
      const notes =
        typeof req.body?.notes === 'string' && req.body.notes.trim()
          ? req.body.notes.trim()
          : null;

      if (!Number.isInteger(dealId) || dealId <= 0 || !accountAlias || !activatedAt || !expiresAt) {
        res.status(400).json({
          error: 'Välj erbjudande samt ange kontoalias, aktiveringsdatum och förfallodatum.',
        });
        return;
      }

      const claim = await createUserClaim(req.user!.uid, req.user!.email ?? '', {
        dealId,
        accountAlias,
        activatedAt,
        expiresAt,
        creditAmountUsd: creditAmountUsd !== null && !Number.isNaN(creditAmountUsd) ? creditAmountUsd : null,
        autoBillsAfterExpiry,
        notes,
      });
      res.status(201).json({ claim });
    } catch (error: unknown) {
      console.error('POST /api/claims failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte spara kreditposten.') });
    }
  });

  app.delete('/api/claims/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const claimId = Number(req.params.id);
      if (!Number.isInteger(claimId) || claimId <= 0) {
        res.status(400).json({ error: 'Ogiltigt kredit-ID.' });
        return;
      }
      const deleted = await deleteUserClaim(req.user!.uid, req.user!.email ?? '', claimId);
      if (!deleted) {
        res.status(404).json({ error: 'Kreditposten hittades inte.' });
        return;
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('DELETE /api/claims/:id failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte ta bort kreditposten.') });
    }
  });

  // =========================================================================
  // 7b. User Bookmarks / Favorites (Cloud SQL + Firebase Auth)
  // =========================================================================
  app.get('/api/bookmarks', requireAuth, async (req: AuthRequest, res) => {
    try {
      const bookmarks = await listUserBookmarks(req.user!.uid, req.user!.email ?? '');
      res.json({ bookmarks });
    } catch (error: unknown) {
      console.error('GET /api/bookmarks failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte hämta favoriter.') });
    }
  });

  app.put('/api/bookmarks/:dealId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dealId = Number(req.params.dealId);
      if (!Number.isInteger(dealId) || dealId <= 0) {
        res.status(400).json({ error: 'Ogiltigt erbjudande-ID.' });
        return;
      }
      const rawExpiry =
        typeof req.body?.personalExpiryDate === 'string'
          ? req.body.personalExpiryDate.trim()
          : '';
      const personalExpiryDate =
        rawExpiry && /^\d{4}-\d{2}-\d{2}$/.test(rawExpiry) ? rawExpiry : null;
      const notes =
        typeof req.body?.notes === 'string' && req.body.notes.trim()
          ? req.body.notes.trim().slice(0, 500)
          : null;

      const bookmark = await upsertUserBookmark(req.user!.uid, req.user!.email ?? '', {
        dealId,
        personalExpiryDate,
        notes,
      });
      res.json({ bookmark });
    } catch (error: unknown) {
      console.error('PUT /api/bookmarks/:dealId failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte spara favoriten.') });
    }
  });

  app.delete('/api/bookmarks/:dealId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dealId = Number(req.params.dealId);
      if (!Number.isInteger(dealId) || dealId <= 0) {
        res.status(400).json({ error: 'Ogiltigt erbjudande-ID.' });
        return;
      }
      await deleteUserBookmark(req.user!.uid, req.user!.email ?? '', dealId);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('DELETE /api/bookmarks/:dealId failed:', error);
      res.status(500).json({ error: getErrorMessage(error, 'Kunde inte ta bort favoriten.') });
    }
  });

  app.get('/api/alerts/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const [settings, deliveries] = await Promise.all([
        getUserAlertSettings(req.user!.uid, req.user!.email ?? ''),
        listUserAlertDeliveries(req.user!.uid, req.user!.email ?? ''),
      ]);
      res.json({ settings, deliveries });
    } catch (error: unknown) {
      console.error('GET /api/alerts/settings failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Kunde inte hämta e-postinställningar.') });
    }
  });

  app.put('/api/alerts/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const recipientEmail =
        typeof body.recipientEmail === 'string'
          ? sanitizeHeaderText(body.recipientEmail)
          : req.user!.email ?? '';

      if (!isValidEmailAddress(recipientEmail)) {
        res.status(400).json({ error: 'Ange en giltig mottagaradress för e-post.' });
        return;
      }

      const rawThresholds = Array.isArray(body.thresholdDays)
        ? body.thresholdDays.map((n: unknown) => String(n)).join(',')
        : '30,14,3';
      const thresholdDays = parseThresholdDaysCsv(rawThresholds);

      const settings = await upsertUserAlertSettings(req.user!.uid, req.user!.email ?? '', {
        enabled: body.enabled !== false,
        recipientEmail,
        thresholdDays,
        includeActiveCredits: body.includeActiveCredits !== false,
        includeFavoriteDeadlines: body.includeFavoriteDeadlines !== false,
        includeCatalogDeadlines: Boolean(body.includeCatalogDeadlines),
      });
      res.json({ settings });
    } catch (error: unknown) {
      console.error('PUT /api/alerts/settings failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Kunde inte spara e-postinställningar.') });
    }
  });

  app.post('/api/alerts/log', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const recipientEmail =
        typeof body.recipientEmail === 'string'
          ? sanitizeHeaderText(body.recipientEmail)
          : '';
      const subject =
        typeof body.subject === 'string'
          ? sanitizeHeaderText(body.subject).slice(0, 240)
          : '';
      const itemCount =
        typeof body.itemCount === 'number' && Number.isFinite(body.itemCount) && body.itemCount >= 0
          ? Math.min(500, Math.round(body.itemCount))
          : 0;
      const gmailMessageId =
        typeof body.gmailMessageId === 'string' && body.gmailMessageId.trim()
          ? body.gmailMessageId.trim().slice(0, 128)
          : null;

      if (!isValidEmailAddress(recipientEmail) || !subject) {
        res.status(400).json({ error: 'Ogiltiga uppgifter för e-postlogg.' });
        return;
      }

      const delivery = await recordAlertDelivery(req.user!.uid, req.user!.email ?? '', {
        recipientEmail,
        subject,
        itemCount,
        gmailMessageId,
      });
      res.status(201).json({ delivery });
    } catch (error: unknown) {
      console.error('POST /api/alerts/log failed:', error);
      res
        .status(500)
        .json({ error: getErrorMessage(error, 'Kunde inte logga e-postutskicket.') });
    }
  });

  // =========================================================================
  // 8. Vite Middleware (Dev) or Static Dist (Prod) + Live Transcription WS
  // =========================================================================
  const server = http.createServer(app);

  // WebSocket bridge for Live Audio Transcription (gemini-3.5-transcribe-live)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/transcribe') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      session = await liveAi.live.connect({
        model: 'gemini-3.5-transcribe-live',
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes: [],
          },
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ status: 'ready' }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== clientWs.OPEN) return;
            const content = message.serverContent as
              | {
                  interimInputTranscription?: { text?: string };
                  inputTranscription?: { text?: string };
                }
              | undefined;
            if (content?.interimInputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  interimTranscript: content.interimInputTranscription.text,
                }),
              );
            }
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  transcript: content.inputTranscription.text,
                }),
              );
            }
          },
          onerror: (err: unknown) => {
            console.error('Gemini Live transcription error:', err);
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.send(
                JSON.stringify({
                  error: 'Anslutningsfel mot Gemini Live-transkribering.',
                }),
              );
            }
          },
          onclose: () => {
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ status: 'closed' }));
            }
          },
        },
      });
    } catch (error) {
      console.error('Failed to connect to gemini-3.5-transcribe-live:', error);
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(
          JSON.stringify({
            error: getErrorMessage(error, 'Kunde inte starta live-transkribering.'),
          }),
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (rawData) => {
      if (!session) return;
      try {
        const parsed = JSON.parse(rawData.toString()) as { audio?: string };
        if (parsed.audio && typeof parsed.audio === 'string') {
          session.sendRealtimeInput({
            audio: {
              data: parsed.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        }
      } catch (err) {
        console.error('Invalid WS audio payload:', err);
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // ignore close errors
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PEACE LOVE & CLOUD CREDIT server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PEACE LOVE & CLOUD CREDIT server:', err);
  process.exit(1);
});
