import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  entityType: text('entity_type').notNull().default('swedish_ab'),
  fundingStage: text('funding_stage').notNull().default('bootstrapped'),
  euSwedenOnly: boolean('eu_sweden_only').notNull().default(true),
  hasCorporateCard: boolean('has_corporate_card').notNull().default(true),
  excludeDataTraining: boolean('exclude_data_training').notNull().default(false),
  onlyNoCreditCard: boolean('only_no_credit_card').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const deals = pgTable('deals', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  vendorName: text('vendor_name').notNull(),
  vendorDomain: text('vendor_domain').notNull(),
  cloudProvider: text('cloud_provider').notNull().default('other'),
  title: text('title').notNull(),
  category: text('category').notNull(),
  dealType: text('deal_type').notNull(),
  status: text('status').notNull().default('ACTIVE'),
  canonicalUrl: text('canonical_url').notNull(),
  redemptionUrl: text('redemption_url').notNull(),
  isAffiliateOrCreatorLink: boolean('is_affiliate_or_creator_link').notNull().default(false),
  promoCode: text('promo_code'),
  valueUsdMin: doublePrecision('value_usd_min'),
  valueUsdMax: doublePrecision('value_usd_max'),
  valueDisplay: text('value_display').notNull(),
  validityMonths: integer('validity_months'),
  bootstrappedOk: boolean('bootstrapped_ok').notNull().default(true),
  requiresVc: boolean('requires_vc').notNull().default(false),
  requiresRegisteredCompany: boolean('requires_registered_company').notNull().default(false),
  requiresCreditCard: boolean('requires_credit_card').notNull().default(false),
  studentOnly: boolean('student_only').notNull().default(false),
  euSwedenEligible: boolean('eu_sweden_eligible').notNull().default(true),
  dataTrainingOptInRequired: boolean('data_training_opt_in_required').notNull().default(false),
  conditionsSummary: text('conditions_summary').notNull(),
  pitfallWarning: text('pitfall_warning'),
  evidenceQuote: text('evidence_quote').notNull(),
  sourceLabel: text('source_label').notNull(),
  confidenceScore: doublePrecision('confidence_score').notNull().default(0.95),
  sightingCount: integer('sighting_count').notNull().default(1),
  offerDeadlineAt: text('offer_deadline_at'),
  lastVerifiedAt: text('last_verified_at').notNull(),
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userClaims = pgTable('user_claims', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  dealId: integer('deal_id')
    .references(() => deals.id, { onDelete: 'cascade' })
    .notNull(),
  accountAlias: text('account_alias').notNull(),
  activatedAt: text('activated_at').notNull(),
  expiresAt: text('expires_at').notNull(),
  creditAmountUsd: doublePrecision('credit_amount_usd'),
  autoBillsAfterExpiry: boolean('auto_bills_after_expiry').notNull().default(true),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const researchReports = pgTable('research_reports', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  query: text('query').notNull(),
  interactionId: text('interaction_id').notNull(),
  status: text('status').notNull().default('completed'),
  reportMarkdown: text('report_markdown').notNull(),
  citationsJson: text('citations_json').notNull().default('[]'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  model: text('model'),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userBookmarks = pgTable(
  'user_bookmarks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    dealId: integer('deal_id')
      .references(() => deals.id, { onDelete: 'cascade' })
      .notNull(),
    personalExpiryDate: text('personal_expiry_date'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_bookmarks_user_deal_idx').on(table.userId, table.dealId)],
);

export const alertSettings = pgTable('alert_settings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  enabled: boolean('enabled').notNull().default(true),
  recipientEmail: text('recipient_email').notNull(),
  thresholdDaysCsv: text('threshold_days_csv').notNull().default('30,14,3'),
  includeActiveCredits: boolean('include_active_credits').notNull().default(true),
  includeFavoriteDeadlines: boolean('include_favorite_deadlines').notNull().default(true),
  includeCatalogDeadlines: boolean('include_catalog_deadlines').notNull().default(false),
  lastSentAt: timestamp('last_sent_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const alertDeliveries = pgTable('alert_deliveries', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  recipientEmail: text('recipient_email').notNull(),
  subject: text('subject').notNull(),
  itemCount: integer('item_count').notNull().default(0),
  gmailMessageId: text('gmail_message_id'),
  sentAt: timestamp('sent_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  claims: many(userClaims),
  bookmarks: many(userBookmarks),
  researchReports: many(researchReports),
  chatMessages: many(chatMessages),
  alertSettings: many(alertSettings),
  alertDeliveries: many(alertDeliveries),
}));

export const dealsRelations = relations(deals, ({ many }) => ({
  claims: many(userClaims),
  bookmarks: many(userBookmarks),
}));

export const userBookmarksRelations = relations(userBookmarks, ({ one }) => ({
  user: one(users, {
    fields: [userBookmarks.userId],
    references: [users.id],
  }),
  deal: one(deals, {
    fields: [userBookmarks.dealId],
    references: [deals.id],
  }),
}));

export const userClaimsRelations = relations(userClaims, ({ one }) => ({
  user: one(users, {
    fields: [userClaims.userId],
    references: [users.id],
  }),
  deal: one(deals, {
    fields: [userClaims.dealId],
    references: [deals.id],
  }),
}));

export const researchReportsRelations = relations(researchReports, ({ one }) => ({
  user: one(users, {
    fields: [researchReports.userId],
    references: [users.id],
  }),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  user: one(users, {
    fields: [chatMessages.userId],
    references: [users.id],
  }),
}));

export const alertSettingsRelations = relations(alertSettings, ({ one }) => ({
  user: one(users, {
    fields: [alertSettings.userId],
    references: [users.id],
  }),
}));

export const alertDeliveriesRelations = relations(alertDeliveries, ({ one }) => ({
  user: one(users, {
    fields: [alertDeliveries.userId],
    references: [users.id],
  }),
}));
