import type {
  DealRecord,
  UserBookmarkRecord,
  UserClaimRecord,
  UserProfile,
} from '../types/deals.ts';
import { daysUntilDate, formatUsd, isSafeHttpUrl } from './dealLogic.ts';

export interface AlertSettingsLike {
  enabled: boolean;
  recipientEmail: string;
  thresholdDays: number[];
  includeActiveCredits: boolean;
  includeFavoriteDeadlines: boolean;
  includeCatalogDeadlines: boolean;
}

export interface DueAlertItem {
  id: string;
  source: 'active_credit' | 'favorite' | 'catalog_deadline';
  sourceLabel: string;
  vendorName: string;
  title: string;
  dueDate: string;
  daysRemaining: number;
  amountUsd: number | null;
  autoBillsAfterExpiry: boolean;
  accountAlias: string | null;
  url: string | null;
}

export interface AlertDigestEmail {
  to: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  rawMimeBase64Url: string;
}

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

/**
 * Validates a single recipient email strictly, blocking CR/LF and header injection.
 */
export function isValidEmailAddress(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  if (/[\r\n,<>;"\\]/.test(email)) return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return EMAIL_RE.test(trimmed);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHeaderText(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function parseThresholdDaysCsv(csv: string): number[] {
  const allowed = new Set([30, 14, 7, 3, 1]);
  const parsed = csv
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((n) => Number.isInteger(n) && allowed.has(n));
  const unique = Array.from(new Set(parsed)).sort((a, b) => b - a);
  return unique.length > 0 ? unique : [30, 14, 3];
}

export function collectDueAlerts(params: {
  claims: UserClaimRecord[];
  bookmarks: UserBookmarkRecord[];
  deals: DealRecord[];
  settings: AlertSettingsLike;
  now?: Date;
}): DueAlertItem[] {
  const { claims, bookmarks, deals, settings, now = new Date() } = params;
  const maxThreshold = Math.max(...(settings.thresholdDays.length > 0 ? settings.thresholdDays : [30]));
  const dealById = new Map<number, DealRecord>();
  for (const deal of deals) {
    dealById.set(deal.id, deal);
  }

  const items: DueAlertItem[] = [];
  const seenKeys = new Set<string>();

  if (settings.includeActiveCredits) {
    for (const claim of claims) {
      const days = daysUntilDate(claim.expiresAt, now.getTime());
      if (days === null || days > maxThreshold) continue;
      const deal = dealById.get(claim.dealId);
      const safeUrl = deal && isSafeHttpUrl(deal.redemptionUrl) ? deal.redemptionUrl : null;
      const key = `claim-${claim.id}`;
      seenKeys.add(key);
      items.push({
        id: key,
        source: 'active_credit',
        sourceLabel: 'Aktiv molnkredit',
        vendorName: claim.vendorName || deal?.vendorName || 'Molnkredit',
        title: claim.dealTitle || deal?.title || '',
        dueDate: claim.expiresAt,
        daysRemaining: days,
        amountUsd: claim.creditAmountUsd ?? deal?.valueUsdMin ?? null,
        autoBillsAfterExpiry: claim.autoBillsAfterExpiry,
        accountAlias: claim.accountAlias,
        url: safeUrl,
      });
    }
  }

  if (settings.includeFavoriteDeadlines) {
    for (const bookmark of bookmarks) {
      const deal = dealById.get(bookmark.dealId);
      if (!deal) continue;
      const dueDate = bookmark.personalExpiryDate || deal.offerDeadlineAt;
      if (!dueDate) continue;
      const days = daysUntilDate(dueDate, now.getTime());
      if (days === null || days > maxThreshold) continue;
      const key = `fav-${deal.id}`;
      seenKeys.add(key);
      items.push({
        id: key,
        source: 'favorite',
        sourceLabel: 'Sparad favorit',
        vendorName: deal.vendorName,
        title: deal.title,
        dueDate,
        daysRemaining: days,
        amountUsd: deal.valueUsdMin,
        autoBillsAfterExpiry: deal.requiresCreditCard,
        accountAlias: null,
        url: isSafeHttpUrl(deal.redemptionUrl) ? deal.redemptionUrl : null,
      });
    }
  }

  if (settings.includeCatalogDeadlines) {
    for (const deal of deals) {
      if (!deal.offerDeadlineAt) continue;
      if (seenKeys.has(`fav-${deal.id}`)) continue;
      const days = daysUntilDate(deal.offerDeadlineAt, now.getTime());
      if (days === null || days < 0 || days > maxThreshold) continue;
      items.push({
        id: `cat-${deal.id}`,
        source: 'catalog_deadline',
        sourceLabel: 'Katalogdeadline',
        vendorName: deal.vendorName,
        title: deal.title,
        dueDate: deal.offerDeadlineAt,
        daysRemaining: days,
        amountUsd: deal.valueUsdMin,
        autoBillsAfterExpiry: false,
        accountAlias: null,
        url: isSafeHttpUrl(deal.redemptionUrl) ? deal.redemptionUrl : null,
      });
    }
  }

  return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

function encodeBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeMimeHeaderUtf8(value: string): string {
  const cleaned = sanitizeHeaderText(value);
  if (/^[\x20-\x7E]*$/.test(cleaned)) {
    return cleaned;
  }
  const bytes = new TextEncoder().encode(cleaned);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return `=?UTF-8?B?${base64}?=`;
}

export function buildAlertDigestEmail(params: {
  recipientEmail: string;
  alerts: DueAlertItem[];
  totalActiveUsd: number;
  profile: UserProfile;
  now?: Date;
}): AlertDigestEmail {
  const { recipientEmail, alerts, totalActiveUsd, now = new Date() } = params;
  const safeTo = sanitizeHeaderText(recipientEmail);
  if (!isValidEmailAddress(safeTo)) {
    throw new Error('Ogiltig mottagaradress för e-post.');
  }

  const todayStr = now.toISOString().slice(0, 10);
  const urgentCount = alerts.filter((a) => a.daysRemaining <= 14).length;

  const subject =
    alerts.length > 0
      ? `PEACE LOVE & CLOUD CREDIT: ${alerts.length} kredit- & deadlinebevakning${alerts.length === 1 ? '' : 'ar'} (${urgentCount > 0 ? `${urgentCount} brådskande` : todayStr})`
      : `PEACE LOVE & CLOUD CREDIT: Bevakningsstatus (${todayStr}) — allt under kontroll`;

  const textLines: string[] = [
    'PEACE LOVE & CLOUD CREDIT — Bevakningsnotis (Jinderman Labs)',
    `Datum: ${todayStr}`,
    `Totalt aktiva bevakade molnkrediter: ${formatUsd(totalActiveUsd)}`,
    '',
  ];

  if (alerts.length === 0) {
    textLines.push(
      'Inga krediter eller sparade erbjudanden löper ut inom dina valda larmtrösklar just nu.',
    );
  } else {
    textLines.push(`Kommande utgångar och deadlines (${alerts.length} st):`, '');
    for (const item of alerts) {
      const timing =
        item.daysRemaining < 0
          ? `PASSERAT (${Math.abs(item.daysRemaining)} dgr sedan)`
          : item.daysRemaining === 0
            ? 'IDAG'
            : `om ${item.daysRemaining} dagar`;
      textLines.push(
        `- [${item.sourceLabel}] ${item.vendorName}: ${item.title}`,
        `  Datum: ${item.dueDate} (${timing})${item.amountUsd !== null ? ` · Värde: ${formatUsd(item.amountUsd)}` : ''}${item.accountAlias ? ` · Konto: ${item.accountAlias}` : ''}`,
      );
      if (item.autoBillsAfterExpiry) {
        textLines.push('  VARNING: Övergår till betald debitering (pay-as-you-go) efter utgång.');
      }
      if (item.url) {
        textLines.push(`  Länk: ${item.url}`);
      }
      textLines.push('');
    }
  }

  textLines.push('--', 'Skickat från PEACE LOVE & CLOUD CREDIT · Jinderman Labs');
  const textBody = textLines.join('\r\n');

  const rowsHtml =
    alerts.length === 0
      ? `<p style="color:#475569;font-size:14px;">Inga krediter eller sparade erbjudanden löper ut inom dina valda larmtrösklar just nu.</p>`
      : alerts
          .map((item) => {
            const timing =
              item.daysRemaining < 0
                ? `Passerat (${Math.abs(item.daysRemaining)} dgr sedan)`
                : item.daysRemaining === 0
                  ? 'Idag'
                  : `Om ${item.daysRemaining} dagar`;
            const badgeColor =
              item.daysRemaining <= 3
                ? '#b91c1c'
                : item.daysRemaining <= 14
                  ? '#b45309'
                  : '#0369a1';
            return `<tr>
              <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">
                <strong style="color:#0f172a;">${escapeHtml(item.vendorName)}</strong><br/>
                <span style="color:#475569;font-size:12px;">${escapeHtml(item.title)}</span>
                ${item.accountAlias ? `<br/><span style="color:#64748b;font-size:11px;">Konto: ${escapeHtml(item.accountAlias)}</span>` : ''}
                ${item.autoBillsAfterExpiry ? `<br/><span style="color:#b91c1c;font-size:11px;font-weight:600;">OBS: Auto-debitering efter utgång</span>` : ''}
              </td>
              <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;white-space:nowrap;color:#334155;font-size:12px;">${escapeHtml(item.sourceLabel)}</td>
              <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;white-space:nowrap;font-family:monospace;font-size:12px;">
                <span style="color:${badgeColor};font-weight:600;">${escapeHtml(item.dueDate)}</span><br/>
                <span style="color:#64748b;font-size:11px;">${escapeHtml(timing)}</span>
              </td>
              <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;white-space:nowrap;font-family:monospace;font-size:12px;color:#0f172a;">
                ${item.amountUsd !== null ? escapeHtml(formatUsd(item.amountUsd)) : '—'}
              </td>
            </tr>`;
          })
          .join('');

  const htmlBody = `<!doctype html>
<html lang="sv">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;">
    <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#090d16;padding:20px 24px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#38bdf8;font-weight:700;">PEACE LOVE &amp; CLOUD CREDIT</div>
        <h1 style="margin:6px 0 0;font-size:18px;font-weight:700;color:#ffffff;">Bevakningsnotis för molnkrediter &amp; deadlines</h1>
        <p style="margin:6px 0 0;font-size:12px;color:#94a3b8;">Datum: ${escapeHtml(todayStr)} · Totalt aktiva krediter: ${escapeHtml(formatUsd(totalActiveUsd))}</p>
      </div>
      <div style="padding:20px 24px;">
        ${
          alerts.length === 0
            ? rowsHtml
            : `<table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead>
                  <tr style="background:#f1f5f9;text-align:left;font-size:11px;text-transform:uppercase;color:#475569;">
                    <th style="padding:8px 12px;">Leverantör &amp; erbjudande</th>
                    <th style="padding:8px 12px;">Typ</th>
                    <th style="padding:8px 12px;">Datum</th>
                    <th style="padding:8px 12px;text-align:right;">Belopp</th>
                  </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
              </table>`
        }
        <p style="margin:20px 0 0;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px;">
          Skickat via Gmail från PEACE LOVE &amp; CLOUD CREDIT · Jinderman Labs
        </p>
      </div>
    </div>
  </body>
</html>`;

  const boundary = `plcc_alert_${Date.now().toString(36)}`;
  const mimeMessage = [
    `To: ${safeTo}`,
    `Subject: ${encodeMimeHeaderUtf8(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    textBody,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    htmlBody,
    '',
    `--${boundary}--`,
  ].join('\r\n');

  return {
    to: safeTo,
    subject,
    textBody,
    htmlBody,
    rawMimeBase64Url: encodeBase64UrlUtf8(mimeMessage),
  };
}
