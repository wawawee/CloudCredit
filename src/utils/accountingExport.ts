import {
  CATEGORY_LABELS,
  CLOUD_PROVIDER_LABELS,
  DEAL_TYPE_LABELS,
  type DealRecord,
  type UserBookmarkRecord,
  type UserClaimRecord,
  type UserProfile,
} from '../types/deals.ts';
import { daysUntilDate, isSafeHttpUrl } from './dealLogic.ts';

export type AccountingExportScope = 'all' | 'claims' | 'bookmarks';

export interface AccountingExportRow {
  recordType: 'Aktiv molnkredit' | 'Sparat erbjudande';
  vendorName: string;
  cloudProvider: string;
  title: string;
  category: string;
  dealType: string;
  accountAlias: string;
  activatedAt: string;
  expiresOrDeadlineAt: string;
  daysRemaining: number | null;
  creditAmountUsd: number | null;
  maxConditionalUsd: number | null;
  valueDisplay: string;
  autoBillsAfterExpiry: boolean | null;
  vatAccountingHint: string;
  promoCode: string;
  url: string;
  notes: string;
}

export interface AccountingExportInput {
  claims: UserClaimRecord[];
  bookmarks: UserBookmarkRecord[];
  deals: DealRecord[];
  profile: UserProfile;
  scope?: AccountingExportScope;
  now?: Date;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes CSV formula injection (Excel/Sheets) and applies RFC 4180 quoting.
 */
export function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getVatHint(deal: DealRecord | undefined): string {
  if (!deal) return 'Kontrollera omvänd skattskyldighet (utländsk SaaS/moln)';
  if (deal.dealType === 'eu_public_grant' || deal.category === 'public_grant') {
    return 'Offentligt bidrag / EU-stöd (ej momspliktig omsättning)';
  }
  return 'Omvänd skattskyldighet vid utländsk SaaS/moln (bokför inköp & moms)';
}

export function buildAccountingRows(input: AccountingExportInput): AccountingExportRow[] {
  const { claims, bookmarks, deals, scope = 'all', now = new Date() } = input;
  const dealById = new Map<number, DealRecord>();
  for (const deal of deals) {
    dealById.set(deal.id, deal);
  }

  const rows: AccountingExportRow[] = [];

  if (scope === 'all' || scope === 'claims') {
    for (const claim of claims) {
      const deal = dealById.get(claim.dealId);
      const safeUrl = deal && isSafeHttpUrl(deal.redemptionUrl) ? deal.redemptionUrl : '';
      rows.push({
        recordType: 'Aktiv molnkredit',
        vendorName: claim.vendorName || deal?.vendorName || 'Okänd leverantör',
        cloudProvider: deal ? CLOUD_PROVIDER_LABELS[deal.cloudProvider] : 'Övriga & AI',
        title: claim.dealTitle || deal?.title || '',
        category: deal ? CATEGORY_LABELS[deal.category] : '',
        dealType: deal ? DEAL_TYPE_LABELS[deal.dealType] : '',
        accountAlias: claim.accountAlias,
        activatedAt: claim.activatedAt,
        expiresOrDeadlineAt: claim.expiresAt,
        daysRemaining: daysUntilDate(claim.expiresAt, now.getTime()),
        creditAmountUsd: claim.creditAmountUsd ?? deal?.valueUsdMin ?? null,
        maxConditionalUsd: deal?.valueUsdMax ?? null,
        valueDisplay: deal?.valueDisplay ?? '',
        autoBillsAfterExpiry: claim.autoBillsAfterExpiry,
        vatAccountingHint: getVatHint(deal),
        promoCode: deal?.promoCode ?? '',
        url: safeUrl,
        notes: claim.notes ?? '',
      });
    }
  }

  if (scope === 'all' || scope === 'bookmarks') {
    for (const bookmark of bookmarks) {
      const deal = dealById.get(bookmark.dealId);
      if (!deal) continue;
      const effectiveDate = bookmark.personalExpiryDate || deal.offerDeadlineAt || '';
      const safeUrl = isSafeHttpUrl(deal.redemptionUrl) ? deal.redemptionUrl : '';
      rows.push({
        recordType: 'Sparat erbjudande',
        vendorName: deal.vendorName,
        cloudProvider: CLOUD_PROVIDER_LABELS[deal.cloudProvider],
        title: deal.title,
        category: CATEGORY_LABELS[deal.category],
        dealType: DEAL_TYPE_LABELS[deal.dealType],
        accountAlias: '',
        activatedAt: '',
        expiresOrDeadlineAt: effectiveDate,
        daysRemaining: effectiveDate ? daysUntilDate(effectiveDate, now.getTime()) : null,
        creditAmountUsd: deal.valueUsdMin,
        maxConditionalUsd: deal.valueUsdMax,
        valueDisplay: deal.valueDisplay,
        autoBillsAfterExpiry: deal.requiresCreditCard ? true : false,
        vatAccountingHint: getVatHint(deal),
        promoCode: deal.promoCode ?? '',
        url: safeUrl,
        notes: bookmark.notes ?? '',
      });
    }
  }

  return rows;
}

const CSV_HEADERS = [
  'Posttyp',
  'Leverantör',
  'Molnleverantör',
  'Erbjudande',
  'Kategori',
  'Typ',
  'Kontoalias / Referens',
  'Aktiverad',
  'Utgångsdatum / Deadline',
  'Dagar kvar',
  'Kreditbelopp (USD)',
  'Max villkorat (USD)',
  'Visningsvärde',
  'Auto-debitering efter utgång',
  'Momsnotering (SE/EU)',
  'Kampanjkod',
  'Länk',
  'Anteckningar',
];

/**
 * Generates an Excel-friendly UTF-8 CSV (with BOM) for Swedish accounting workflows.
 */
export function buildAccountingCsv(input: AccountingExportInput): string {
  const rows = buildAccountingRows(input);
  const lines: string[] = [CSV_HEADERS.map(sanitizeCsvCell).join(',')];

  for (const row of rows) {
    lines.push(
      [
        row.recordType,
        row.vendorName,
        row.cloudProvider,
        row.title,
        row.category,
        row.dealType,
        row.accountAlias,
        row.activatedAt,
        row.expiresOrDeadlineAt,
        row.daysRemaining ?? '',
        row.creditAmountUsd ?? '',
        row.maxConditionalUsd ?? '',
        row.valueDisplay,
        row.autoBillsAfterExpiry === null ? '' : row.autoBillsAfterExpiry ? 'Ja' : 'Nej',
        row.vatAccountingHint,
        row.promoCode,
        row.url,
        row.notes,
      ]
        .map(sanitizeCsvCell)
        .join(','),
    );
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/**
 * Generates a structured JSON accounting snapshot with totals, VAT hints, and company profile.
 */
export function buildAccountingJson(input: AccountingExportInput): string {
  const now = input.now ?? new Date();
  const rows = buildAccountingRows({ ...input, now });
  const activeCredits = rows.filter((r) => r.recordType === 'Aktiv molnkredit');
  const savedOffers = rows.filter((r) => r.recordType === 'Sparat erbjudande');

  const totalActiveCreditUsd = activeCredits.reduce((acc, r) => acc + (r.creditAmountUsd ?? 0), 0);
  const totalSavedDirectUsd = savedOffers.reduce((acc, r) => acc + (r.creditAmountUsd ?? 0), 0);
  const autoBillingExposureCount = activeCredits.filter((r) => r.autoBillsAfterExpiry).length;
  const expiringWithin30DaysCount = rows.filter(
    (r) => r.daysRemaining !== null && r.daysRemaining >= 0 && r.daysRemaining <= 30,
  ).length;

  const payload = {
    schemaVersion: '1.0',
    application: 'PEACE LOVE & CLOUD CREDIT',
    publisher: 'Jinderman Labs',
    exportedAt: now.toISOString(),
    scope: input.scope ?? 'all',
    currency: 'USD',
    companyProfile: input.profile,
    summary: {
      totalRows: rows.length,
      activeCreditsCount: activeCredits.length,
      savedOffersCount: savedOffers.length,
      totalActiveCreditUsd,
      totalSavedDirectUsd,
      autoBillingExposureCount,
      expiringWithin30DaysCount,
    },
    activeCredits,
    savedOffers,
  };

  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
