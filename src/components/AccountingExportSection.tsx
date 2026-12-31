import { useMemo, useState } from 'react';
import { Check, Download, FileJson, FileSpreadsheet } from 'lucide-react';
import type {
  DealRecord,
  UserBookmarkRecord,
  UserClaimRecord,
  UserProfile,
} from '../types/deals.ts';
import {
  buildAccountingCsv,
  buildAccountingJson,
  buildAccountingRows,
  downloadTextFile,
  type AccountingExportScope,
} from '../utils/accountingExport.ts';
import { formatUsd } from '../utils/dealLogic.ts';
import { SpotlightCard } from './SpotlightCard.tsx';

interface AccountingExportSectionProps {
  deals: DealRecord[];
  claims: UserClaimRecord[];
  bookmarks: UserBookmarkRecord[];
  profile: UserProfile;
}

const SCOPE_OPTIONS: Array<{ id: AccountingExportScope; label: string }> = [
  { id: 'all', label: 'Aktiva + sparade' },
  { id: 'claims', label: 'Endast aktiva krediter' },
  { id: 'bookmarks', label: 'Endast sparade favoriter' },
];

export function AccountingExportSection({
  deals,
  claims,
  bookmarks,
  profile,
}: AccountingExportSectionProps) {
  const [scope, setScope] = useState<AccountingExportScope>('all');
  const [lastExported, setLastExported] = useState<'csv' | 'json' | null>(null);

  const previewRows = useMemo(
    () => buildAccountingRows({ claims, bookmarks, deals, profile, scope }),
    [claims, bookmarks, deals, profile, scope],
  );

  const activeRowsCount = previewRows.filter((r) => r.recordType === 'Aktiv molnkredit').length;
  const savedRowsCount = previewRows.filter((r) => r.recordType === 'Sparat erbjudande').length;
  const totalDirectUsd = previewRows.reduce((sum, r) => sum + (r.creditAmountUsd ?? 0), 0);

  const handleDownloadCsv = () => {
    const csv = buildAccountingCsv({ claims, bookmarks, deals, profile, scope });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(csv, `molnkrediter-redovisning-${stamp}.csv`, 'text/csv;charset=utf-8');
    setLastExported('csv');
    setTimeout(() => setLastExported((prev) => (prev === 'csv' ? null : prev)), 3000);
  };

  const handleDownloadJson = () => {
    const json = buildAccountingJson({ claims, bookmarks, deals, profile, scope });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      json,
      `molnkrediter-redovisning-${stamp}.json`,
      'application/json;charset=utf-8',
    );
    setLastExported('json');
    setTimeout(() => setLastExported((prev) => (prev === 'json' ? null : prev)), 3000);
  };

  return (
    <SpotlightCard className="overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-[#0369A1] dark:text-sky-400 shrink-0" />
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Redovisningsexport (CSV &amp; JSON)
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Exportera aktiva molnkrediter och sparade erbjudanden med belopp, utgångsdatum och svensk momsnotering för bokföring.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.03] p-0.5 self-start md:self-auto max-w-full">
          {SCOPE_OPTIONS.map((opt) => {
            const active = scope === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-sky-500/[0.18] text-slate-950 dark:text-sky-200 font-semibold shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 flex-1">
          <div className="rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] px-3.5 py-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Aktiva krediter</p>
            <p className="font-mono tabular-nums text-base font-semibold text-slate-950 dark:text-white mt-0.5">
              {activeRowsCount}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] px-3.5 py-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Sparade erbjudanden</p>
            <p className="font-mono tabular-nums text-base font-semibold text-slate-950 dark:text-white mt-0.5">
              {savedRowsCount}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] px-3.5 py-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Summa i export</p>
            <p className="font-mono tabular-nums text-base font-semibold text-slate-950 dark:text-white mt-0.5">
              {formatUsd(totalDirectUsd)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={previewRows.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.1] disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            {lastExported === 'csv' ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
            {lastExported === 'csv' ? 'CSV nedladdad' : 'Exportera CSV (Excel)'}
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            disabled={previewRows.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-sky-200 dark:border-sky-400/25 bg-sky-50 dark:bg-sky-500/[0.12] text-[#0369A1] dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/[0.2] disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            {lastExported === 'json' ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <FileJson className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
            )}
            {lastExported === 'json' ? 'JSON nedladdad' : 'Exportera JSON'}
          </button>
        </div>
      </div>

      {previewRows.length === 0 && (
        <div className="px-5 pb-4 text-xs text-slate-500 dark:text-slate-400">
          Registrera en aktiv kredit ovan eller bokmärk ett erbjudande i katalogen för att skapa ett redovisningsunderlag.
        </div>
      )}
    </SpotlightCard>
  );
}
