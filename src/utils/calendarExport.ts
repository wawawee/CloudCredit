import type { DealRecord, UserClaimRecord } from '../types/deals.ts';
import { isSafeHttpUrl, type FavoriteDealComparison } from './dealLogic.ts';

export interface CalendarEventInput {
  uid: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  description: string;
  url?: string | null;
  /** Reminder offsets in days before the event (e.g. [30, 14, 3]) */
  reminderDays?: number[];
}

/**
 * Escapes text per RFC 5545 (iCalendar) so special characters or line breaks
 * cannot break or inject fields into the generated .ics payload.
 */
export function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function parseIsoDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  const clean = dateStr.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatIcsDateValue(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`;
}

function addDaysToIsoDate(dateStr: string, daysToAdd: number): string | null {
  const parts = parseIsoDateParts(dateStr);
  if (!parts) return null;
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + daysToAdd));
  return formatIcsDateValue(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Generates an RFC 5545 compliant .ics calendar string with all-day events
 * and configurable VALARM reminder triggers (default: 30, 14, and 3 days prior).
 */
export function buildIcsCalendar(
  events: CalendarEventInput[],
  calendarName = 'PEACE LOVE & CLOUD CREDIT — Deadlines & Krediter',
  now: Date = new Date(),
): string {
  const dtStamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PEACE LOVE & CLOUD CREDIT//Jinderman Labs//SV',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const ev of events) {
    const startVal = addDaysToIsoDate(ev.date, 0);
    const endVal = addDaysToIsoDate(ev.date, 1);
    if (!startVal || !endVal) continue;

    const safeUid = ev.uid.replace(/[^a-zA-Z0-9._@-]/g, '-');
    const reminders = (ev.reminderDays ?? [30, 14, 3]).filter(
      (d) => Number.isFinite(d) && d > 0 && d <= 365,
    );

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${safeUid}@devdeal-radar.local`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${startVal}`);
    lines.push(`DTEND;VALUE=DATE:${endVal}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);

    if (ev.url && isSafeHttpUrl(ev.url)) {
      lines.push(`URL:${ev.url.replace(/[\r\n]/g, '')}`);
    }

    for (const daysBefore of reminders) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`TRIGGER:-P${Math.round(daysBefore)}D`);
      lines.push(
        `DESCRIPTION:${escapeIcsText(`Påminnelse (${Math.round(daysBefore)} dgr kvar): ${ev.title}`)}`,
      );
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function buildClaimCalendarEvent(claim: UserClaimRecord): CalendarEventInput {
  const vendor = claim.vendorName || 'Molnkredit';
  const autoBillNote = claim.autoBillsAfterExpiry
    ? 'VARNING: Slår över till automatisk kortdebitering (pay-as-you-go) vid utgång.'
    : 'Ingen automatisk kortdebitering markerad.';
  const amountLine =
    claim.creditAmountUsd !== null ? `Kreditbelopp: $${claim.creditAmountUsd}` : '';
  const desc = [
    `Kontoalias: ${claim.accountAlias}`,
    `Aktiverad: ${claim.activatedAt}`,
    amountLine,
    autoBillNote,
    claim.notes ? `Anteckning: ${claim.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    uid: `claim-${claim.id}-${claim.expiresAt}`,
    title: `Utgång molnkredit: ${vendor} (${claim.accountAlias})`,
    date: claim.expiresAt,
    description: desc,
    reminderDays: [30, 14, 3],
  };
}

export function buildFavoriteCalendarEvent(
  item: FavoriteDealComparison,
): CalendarEventInput | null {
  if (!item.effectiveExpiryDate) return null;
  const sourceText =
    item.expirySource === 'personal' ? 'Eget bevakat utgångsdatum' : 'Officiell ansökningsdeadline';
  const desc = [
    `${item.deal.vendorName}: ${item.deal.title}`,
    `Värde: ${item.deal.valueDisplay}`,
    `Typ: ${sourceText}`,
    item.deal.promoCode ? `Kampanjkod: ${item.deal.promoCode}` : '',
    item.deal.pitfallWarning ? `Fallgrop: ${item.deal.pitfallWarning}` : '',
    item.bookmark.notes ? `Din anteckning: ${item.bookmark.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    uid: `favorite-${item.deal.id}-${item.effectiveExpiryDate.slice(0, 10)}`,
    title: `Deadline / utgång: ${item.deal.vendorName} (${item.deal.valueDisplay})`,
    date: item.effectiveExpiryDate.slice(0, 10),
    description: desc,
    url: item.deal.redemptionUrl,
    reminderDays: [30, 14, 3],
  };
}

export function buildDealDeadlineCalendarEvent(deal: DealRecord): CalendarEventInput | null {
  if (!deal.offerDeadlineAt) return null;
  const desc = [
    `${deal.vendorName}: ${deal.title}`,
    `Värde: ${deal.valueDisplay}`,
    deal.conditionsSummary,
    deal.pitfallWarning ? `Fallgrop: ${deal.pitfallWarning}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    uid: `deal-deadline-${deal.id}-${deal.offerDeadlineAt.slice(0, 10)}`,
    title: `Ansökningsdeadline: ${deal.vendorName}`,
    date: deal.offerDeadlineAt.slice(0, 10),
    description: desc,
    url: deal.redemptionUrl,
    reminderDays: [30, 14, 3],
  };
}

export function downloadIcsFile(icsContent: string, filename: string): void {
  const safeName = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
