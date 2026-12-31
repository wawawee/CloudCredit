import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  alertDeliveries,
  alertSettings,
  chatMessages,
  deals,
  researchReports,
  userBookmarks,
  userClaims,
  users,
} from './schema.ts';
import { INITIAL_DEALS, type SeedDealInput } from './seedData.ts';
import { buildBundledFallbackDeals } from '../utils/bundledDeals.ts';
import { parseThresholdDaysCsv } from '../utils/emailAlerts.ts';
import type {
  ChatMessageItem,
  ChatModelId,
  CloudProvider,
  DealCategory,
  DealRecord,
  DealStatus,
  DealType,
  EmailAlertDelivery,
  EmailAlertSettings,
  EntityType,
  FundingStage,
  GroundedSource,
  SavedResearchReport,
  UserBookmarkRecord,
  UserClaimRecord,
  UserProfile,
} from '../types/deals.ts';

function mapDealRow(row: typeof deals.$inferSelect): DealRecord {
  return {
    id: row.id,
    slug: row.slug,
    vendorName: row.vendorName,
    vendorDomain: row.vendorDomain,
    cloudProvider: (row.cloudProvider as CloudProvider) || 'other',
    title: row.title,
    category: row.category as DealCategory,
    dealType: row.dealType as DealType,
    status: row.status as DealStatus,
    canonicalUrl: row.canonicalUrl,
    redemptionUrl: row.redemptionUrl,
    isAffiliateOrCreatorLink: row.isAffiliateOrCreatorLink,
    promoCode: row.promoCode,
    valueUsdMin: row.valueUsdMin,
    valueUsdMax: row.valueUsdMax,
    valueDisplay: row.valueDisplay,
    validityMonths: row.validityMonths,
    bootstrappedOk: row.bootstrappedOk,
    requiresVc: row.requiresVc,
    requiresRegisteredCompany: row.requiresRegisteredCompany,
    requiresCreditCard: row.requiresCreditCard,
    studentOnly: row.studentOnly,
    euSwedenEligible: row.euSwedenEligible,
    dataTrainingOptInRequired: row.dataTrainingOptInRequired,
    conditionsSummary: row.conditionsSummary,
    pitfallWarning: row.pitfallWarning,
    evidenceQuote: row.evidenceQuote,
    sourceLabel: row.sourceLabel,
    confidenceScore: row.confidenceScore,
    sightingCount: row.sightingCount,
    offerDeadlineAt: row.offerDeadlineAt,
    lastVerifiedAt: row.lastVerifiedAt,
  };
}

let seededThisProcess = false;

export async function ensureDealsSeeded(): Promise<void> {
  if (seededThisProcess) return;
  try {
    await db
      .insert(deals)
      .values(
        INITIAL_DEALS.map((d) => ({
          ...d,
          createdByUid: null,
        })),
      )
      .onConflictDoNothing({ target: deals.slug });

    // Backfill cloudProvider on any previously seeded rows that defaulted to 'other'
    try {
      for (const seed of INITIAL_DEALS) {
        if (seed.cloudProvider !== 'other') {
          await db
            .update(deals)
            .set({ cloudProvider: seed.cloudProvider })
            .where(and(eq(deals.slug, seed.slug), eq(deals.cloudProvider, 'other')));
        }
      }
    } catch (backfillErr) {
      console.warn('Optional cloudProvider backfill skipped:', backfillErr);
    }
    seededThisProcess = true;
  } catch (error) {
    console.error('Database deal seed check failed:', error);
    throw new Error('Kunde inte initiera deal-katalogen i databasen.', { cause: error });
  }
}

export async function listAllDeals(): Promise<DealRecord[]> {
  try {
    await ensureDealsSeeded();
    const rows = await db.select().from(deals).orderBy(desc(deals.id));
    if (rows.length > 0) {
      return rows.map(mapDealRow);
    }
    console.warn('Deals table returned 0 rows after seed attempt; serving bundled catalog.');
    return buildBundledFallbackDeals();
  } catch (error) {
    console.error('Database listAllDeals failed; falling back to bundled catalog:', error);
    return buildBundledFallbackDeals();
  }
}

export async function getDealById(dealId: number): Promise<DealRecord | null> {
  try {
    await ensureDealsSeeded();
    const rows = await db.select().from(deals).where(eq(deals.id, dealId)).limit(1);
    return rows[0] ? mapDealRow(rows[0]) : null;
  } catch (error) {
    console.error('Database getDealById failed:', error);
    throw new Error('Kunde inte hämta erbjudandet.', { cause: error });
  }
}

export async function createDealRecord(
  input: SeedDealInput,
  createdByUid: string,
): Promise<DealRecord> {
  try {
    const inserted = await db
      .insert(deals)
      .values({
        ...input,
        createdByUid,
      })
      .returning();
    return mapDealRow(inserted[0]);
  } catch (error) {
    console.error('Database createDealRecord failed:', error);
    throw new Error('Kunde inte spara nytt erbjudande i databasen.', { cause: error });
  }
}

export async function markDealVerified(dealId: number, verifiedDate: string): Promise<void> {
  try {
    await db
      .update(deals)
      .set({ lastVerifiedAt: verifiedDate })
      .where(eq(deals.id, dealId));
  } catch (error) {
    console.error('Database markDealVerified failed:', error);
    throw new Error('Kunde inte uppdatera verifieringsdatum.', { cause: error });
  }
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string | null) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName ? { displayName } : {}),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database getOrCreateUser failed:', error);
    throw new Error('Kunde inte synkronisera användarprofilen.', { cause: error });
  }
}

export async function getUserProfile(uid: string, email: string): Promise<UserProfile> {
  const user = await getOrCreateUser(uid, email);
  return {
    entityType: user.entityType as EntityType,
    fundingStage: user.fundingStage as FundingStage,
    euSwedenOnly: user.euSwedenOnly,
    hasCorporateCard: user.hasCorporateCard,
    excludeDataTraining: user.excludeDataTraining,
    onlyNoCreditCard: user.onlyNoCreditCard,
  };
}

export async function updateUserProfile(
  uid: string,
  email: string,
  profile: UserProfile,
): Promise<UserProfile> {
  try {
    await getOrCreateUser(uid, email);
    const updated = await db
      .update(users)
      .set({
        entityType: profile.entityType,
        fundingStage: profile.fundingStage,
        euSwedenOnly: profile.euSwedenOnly,
        hasCorporateCard: profile.hasCorporateCard,
        excludeDataTraining: profile.excludeDataTraining,
        onlyNoCreditCard: profile.onlyNoCreditCard,
      })
      .where(eq(users.uid, uid))
      .returning();
    const row = updated[0];
    return {
      entityType: row.entityType as EntityType,
      fundingStage: row.fundingStage as FundingStage,
      euSwedenOnly: row.euSwedenOnly,
      hasCorporateCard: row.hasCorporateCard,
      excludeDataTraining: row.excludeDataTraining,
      onlyNoCreditCard: row.onlyNoCreditCard,
    };
  } catch (error) {
    console.error('Database updateUserProfile failed:', error);
    throw new Error('Kunde inte spara profilinställningarna.', { cause: error });
  }
}

export async function listUserClaims(uid: string, email: string): Promise<UserClaimRecord[]> {
  try {
    const user = await getOrCreateUser(uid, email);
    const rows = await db
      .select({
        id: userClaims.id,
        dealId: userClaims.dealId,
        accountAlias: userClaims.accountAlias,
        activatedAt: userClaims.activatedAt,
        expiresAt: userClaims.expiresAt,
        creditAmountUsd: userClaims.creditAmountUsd,
        autoBillsAfterExpiry: userClaims.autoBillsAfterExpiry,
        notes: userClaims.notes,
        createdAt: userClaims.createdAt,
        dealTitle: deals.title,
        vendorName: deals.vendorName,
        vendorDomain: deals.vendorDomain,
        redemptionUrl: deals.redemptionUrl,
      })
      .from(userClaims)
      .innerJoin(deals, eq(userClaims.dealId, deals.id))
      .where(eq(userClaims.userId, user.id))
      .orderBy(userClaims.expiresAt);

    return rows.map((r) => ({
      id: r.id,
      dealId: r.dealId,
      dealTitle: r.dealTitle,
      vendorName: r.vendorName,
      vendorDomain: r.vendorDomain,
      redemptionUrl: r.redemptionUrl,
      accountAlias: r.accountAlias,
      activatedAt: r.activatedAt,
      expiresAt: r.expiresAt,
      creditAmountUsd: r.creditAmountUsd,
      autoBillsAfterExpiry: r.autoBillsAfterExpiry,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database listUserClaims failed:', error);
    throw new Error('Kunde inte hämta dina aktiverade krediter.', { cause: error });
  }
}

export async function createUserClaim(
  uid: string,
  email: string,
  payload: {
    dealId: number;
    accountAlias: string;
    activatedAt: string;
    expiresAt: string;
    creditAmountUsd: number | null;
    autoBillsAfterExpiry: boolean;
    notes: string | null;
  },
): Promise<UserClaimRecord> {
  try {
    const user = await getOrCreateUser(uid, email);
    const deal = await getDealById(payload.dealId);
    if (!deal) {
      throw new Error('Valt erbjudande hittades inte.');
    }

    const inserted = await db
      .insert(userClaims)
      .values({
        userId: user.id,
        dealId: payload.dealId,
        accountAlias: payload.accountAlias,
        activatedAt: payload.activatedAt,
        expiresAt: payload.expiresAt,
        creditAmountUsd: payload.creditAmountUsd,
        autoBillsAfterExpiry: payload.autoBillsAfterExpiry,
        notes: payload.notes,
      })
      .returning();

    const row = inserted[0];
    return {
      id: row.id,
      dealId: row.dealId,
      dealTitle: deal.title,
      vendorName: deal.vendorName,
      vendorDomain: deal.vendorDomain,
      redemptionUrl: deal.redemptionUrl,
      accountAlias: row.accountAlias,
      activatedAt: row.activatedAt,
      expiresAt: row.expiresAt,
      creditAmountUsd: row.creditAmountUsd,
      autoBillsAfterExpiry: row.autoBillsAfterExpiry,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Database createUserClaim failed:', error);
    throw new Error('Kunde inte registrera aktiverad kredit.', { cause: error });
  }
}

export async function deleteUserClaim(
  uid: string,
  email: string,
  claimId: number,
): Promise<boolean> {
  try {
    const user = await getOrCreateUser(uid, email);
    const deleted = await db
      .delete(userClaims)
      .where(and(eq(userClaims.id, claimId), eq(userClaims.userId, user.id)))
      .returning({ id: userClaims.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database deleteUserClaim failed:', error);
    throw new Error('Kunde inte ta bort kreditposten.', { cause: error });
  }
}

export async function listSavedResearchReports(
  uid: string,
  email: string,
): Promise<SavedResearchReport[]> {
  try {
    const user = await getOrCreateUser(uid, email);
    const rows = await db
      .select()
      .from(researchReports)
      .where(eq(researchReports.userId, user.id))
      .orderBy(desc(researchReports.createdAt))
      .limit(20);

    return rows.map((r) => {
      let citations: GroundedSource[] = [];
      try {
        citations = JSON.parse(r.citationsJson) as GroundedSource[];
      } catch {
        citations = [];
      }
      return {
        id: r.id,
        query: r.query,
        interactionId: r.interactionId,
        status: r.status,
        reportMarkdown: r.reportMarkdown,
        citations,
        createdAt: r.createdAt.toISOString(),
      };
    });
  } catch (error) {
    console.error('Database listSavedResearchReports failed:', error);
    throw new Error('Kunde inte hämta sparade djupanalyser.', { cause: error });
  }
}

export async function saveResearchReport(
  uid: string,
  email: string,
  payload: {
    query: string;
    interactionId: string;
    status: string;
    reportMarkdown: string;
    citations: GroundedSource[];
  },
): Promise<SavedResearchReport> {
  try {
    const user = await getOrCreateUser(uid, email);
    const inserted = await db
      .insert(researchReports)
      .values({
        userId: user.id,
        query: payload.query,
        interactionId: payload.interactionId,
        status: payload.status,
        reportMarkdown: payload.reportMarkdown,
        citationsJson: JSON.stringify(payload.citations ?? []),
      })
      .returning();

    const row = inserted[0];
    return {
      id: row.id,
      query: row.query,
      interactionId: row.interactionId,
      status: row.status,
      reportMarkdown: row.reportMarkdown,
      citations: payload.citations ?? [],
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Database saveResearchReport failed:', error);
    throw new Error('Kunde inte spara djupanalysen.', { cause: error });
  }
}

export async function listUserChatMessages(
  uid: string,
  email: string,
): Promise<ChatMessageItem[]> {
  try {
    const user = await getOrCreateUser(uid, email);
    const rows = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.userId, user.id))
      .orderBy(chatMessages.id)
      .limit(100);

    return rows.map((r) => ({
      id: String(r.id),
      role: r.role === 'user' ? 'user' : 'assistant',
      model: (r.model as ChatModelId | null) ?? undefined,
      content: r.content,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database listUserChatMessages failed:', error);
    throw new Error('Kunde inte hämta chatthistorik.', { cause: error });
  }
}

export async function appendUserChatMessage(
  uid: string,
  email: string,
  role: 'user' | 'assistant',
  content: string,
  model?: ChatModelId,
): Promise<void> {
  try {
    const user = await getOrCreateUser(uid, email);
    await db.insert(chatMessages).values({
      userId: user.id,
      role,
      model: model ?? null,
      content,
    });
  } catch (error) {
    console.error('Database appendUserChatMessage failed:', error);
    throw new Error('Kunde inte spara chattmeddelande.', { cause: error });
  }
}

export async function clearUserChatMessages(uid: string, email: string): Promise<void> {
  try {
    const user = await getOrCreateUser(uid, email);
    await db.delete(chatMessages).where(eq(chatMessages.userId, user.id));
  } catch (error) {
    console.error('Database clearUserChatMessages failed:', error);
    throw new Error('Kunde inte rensa chatthistorik.', { cause: error });
  }
}

export async function listUserBookmarks(
  uid: string,
  email: string,
): Promise<UserBookmarkRecord[]> {
  try {
    const user = await getOrCreateUser(uid, email);
    const rows = await db
      .select()
      .from(userBookmarks)
      .where(eq(userBookmarks.userId, user.id))
      .orderBy(desc(userBookmarks.createdAt));

    return rows.map((r) => ({
      dealId: r.dealId,
      personalExpiryDate: r.personalExpiryDate,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database listUserBookmarks failed:', error);
    throw new Error('Kunde inte hämta dina sparade favoriter.', { cause: error });
  }
}

export async function upsertUserBookmark(
  uid: string,
  email: string,
  payload: {
    dealId: number;
    personalExpiryDate: string | null;
    notes: string | null;
  },
): Promise<UserBookmarkRecord> {
  try {
    const user = await getOrCreateUser(uid, email);
    const deal = await getDealById(payload.dealId);
    if (!deal) {
      throw new Error('Valt erbjudande hittades inte.');
    }

    const result = await db
      .insert(userBookmarks)
      .values({
        userId: user.id,
        dealId: payload.dealId,
        personalExpiryDate: payload.personalExpiryDate,
        notes: payload.notes,
      })
      .onConflictDoUpdate({
        target: [userBookmarks.userId, userBookmarks.dealId],
        set: {
          personalExpiryDate: payload.personalExpiryDate,
          notes: payload.notes,
        },
      })
      .returning();

    const row = result[0];
    return {
      dealId: row.dealId,
      personalExpiryDate: row.personalExpiryDate,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Database upsertUserBookmark failed:', error);
    throw new Error('Kunde inte spara favoriten.', { cause: error });
  }
}

export async function deleteUserBookmark(
  uid: string,
  email: string,
  dealId: number,
): Promise<boolean> {
  try {
    const user = await getOrCreateUser(uid, email);
    const deleted = await db
      .delete(userBookmarks)
      .where(and(eq(userBookmarks.userId, user.id), eq(userBookmarks.dealId, dealId)))
      .returning({ id: userBookmarks.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database deleteUserBookmark failed:', error);
    throw new Error('Kunde inte ta bort favoriten.', { cause: error });
  }
}

export async function getUserAlertSettings(
  uid: string,
  email: string,
): Promise<EmailAlertSettings> {
  try {
    const user = await getOrCreateUser(uid, email);
    const rows = await db
      .select()
      .from(alertSettings)
      .where(eq(alertSettings.userId, user.id))
      .limit(1);

    const row = rows[0];
    if (!row) {
      return {
        enabled: true,
        recipientEmail: email,
        thresholdDays: [30, 14, 3],
        includeActiveCredits: true,
        includeFavoriteDeadlines: true,
        includeCatalogDeadlines: false,
        lastSentAt: null,
      };
    }

    return {
      enabled: row.enabled,
      recipientEmail: row.recipientEmail,
      thresholdDays: parseThresholdDaysCsv(row.thresholdDaysCsv),
      includeActiveCredits: row.includeActiveCredits,
      includeFavoriteDeadlines: row.includeFavoriteDeadlines,
      includeCatalogDeadlines: row.includeCatalogDeadlines,
      lastSentAt: row.lastSentAt ? row.lastSentAt.toISOString() : null,
    };
  } catch (error) {
    console.error('Database getUserAlertSettings failed:', error);
    throw new Error('Kunde inte hämta e-postinställningar.', { cause: error });
  }
}

export async function upsertUserAlertSettings(
  uid: string,
  email: string,
  payload: {
    enabled: boolean;
    recipientEmail: string;
    thresholdDays: number[];
    includeActiveCredits: boolean;
    includeFavoriteDeadlines: boolean;
    includeCatalogDeadlines: boolean;
  },
): Promise<EmailAlertSettings> {
  try {
    const user = await getOrCreateUser(uid, email);
    const thresholdCsv = parseThresholdDaysCsv(payload.thresholdDays.join(',')).join(',');

    const inserted = await db
      .insert(alertSettings)
      .values({
        userId: user.id,
        enabled: payload.enabled,
        recipientEmail: payload.recipientEmail,
        thresholdDaysCsv: thresholdCsv,
        includeActiveCredits: payload.includeActiveCredits,
        includeFavoriteDeadlines: payload.includeFavoriteDeadlines,
        includeCatalogDeadlines: payload.includeCatalogDeadlines,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: alertSettings.userId,
        set: {
          enabled: payload.enabled,
          recipientEmail: payload.recipientEmail,
          thresholdDaysCsv: thresholdCsv,
          includeActiveCredits: payload.includeActiveCredits,
          includeFavoriteDeadlines: payload.includeFavoriteDeadlines,
          includeCatalogDeadlines: payload.includeCatalogDeadlines,
          updatedAt: new Date(),
        },
      })
      .returning();

    const row = inserted[0];
    return {
      enabled: row.enabled,
      recipientEmail: row.recipientEmail,
      thresholdDays: parseThresholdDaysCsv(row.thresholdDaysCsv),
      includeActiveCredits: row.includeActiveCredits,
      includeFavoriteDeadlines: row.includeFavoriteDeadlines,
      includeCatalogDeadlines: row.includeCatalogDeadlines,
      lastSentAt: row.lastSentAt ? row.lastSentAt.toISOString() : null,
    };
  } catch (error) {
    console.error('Database upsertUserAlertSettings failed:', error);
    throw new Error('Kunde inte spara e-postinställningar.', { cause: error });
  }
}

export async function listUserAlertDeliveries(
  uid: string,
  email: string,
): Promise<EmailAlertDelivery[]> {
  try {
    const user = await getOrCreateUser(uid, email);
    const rows = await db
      .select()
      .from(alertDeliveries)
      .where(eq(alertDeliveries.userId, user.id))
      .orderBy(desc(alertDeliveries.sentAt))
      .limit(10);

    return rows.map((r) => ({
      id: r.id,
      recipientEmail: r.recipientEmail,
      subject: r.subject,
      itemCount: r.itemCount,
      gmailMessageId: r.gmailMessageId,
      sentAt: r.sentAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database listUserAlertDeliveries failed:', error);
    throw new Error('Kunde inte hämta utskickshistorik.', { cause: error });
  }
}

export async function recordAlertDelivery(
  uid: string,
  email: string,
  payload: {
    recipientEmail: string;
    subject: string;
    itemCount: number;
    gmailMessageId: string | null;
  },
): Promise<EmailAlertDelivery> {
  try {
    const user = await getOrCreateUser(uid, email);
    const now = new Date();
    const inserted = await db
      .insert(alertDeliveries)
      .values({
        userId: user.id,
        recipientEmail: payload.recipientEmail,
        subject: payload.subject,
        itemCount: payload.itemCount,
        gmailMessageId: payload.gmailMessageId,
        sentAt: now,
      })
      .returning();

    await db
      .insert(alertSettings)
      .values({
        userId: user.id,
        enabled: true,
        recipientEmail: payload.recipientEmail,
        thresholdDaysCsv: '30,14,3',
        includeActiveCredits: true,
        includeFavoriteDeadlines: true,
        includeCatalogDeadlines: false,
        lastSentAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: alertSettings.userId,
        set: {
          lastSentAt: now,
          updatedAt: now,
        },
      });

    const row = inserted[0];
    return {
      id: row.id,
      recipientEmail: row.recipientEmail,
      subject: row.subject,
      itemCount: row.itemCount,
      gmailMessageId: row.gmailMessageId,
      sentAt: row.sentAt.toISOString(),
    };
  } catch (error) {
    console.error('Database recordAlertDelivery failed:', error);
    throw new Error('Kunde inte logga e-postutskicket.', { cause: error });
  }
}
