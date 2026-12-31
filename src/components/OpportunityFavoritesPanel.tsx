import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Columns2,
  MapPin,
  Trash2,
} from 'lucide-react';
import {
  PROCUREMENT_CONTRACT_KIND_LABELS,
  PROCUREMENT_VALUE_KIND_LABELS,
  type GrantRecord,
  type ProcurementRecord,
} from '../types/opportunities.ts';
import { daysUntilIsoDate } from '../utils/opportunityLogic.ts';
import { SpotlightCard } from './SpotlightCard.tsx';

interface OpportunityFavoritesPanelProps {
  mode: 'utlysningar' | 'upphandlingar';
  grants: GrantRecord[];
  procurements: ProcurementRecord[];
  onRemoveBookmark: (id: string, type: 'grant' | 'procurement') => void;
  onSelectGrant: (grant: GrantRecord) => void;
  onSelectProcurement: (proc: ProcurementRecord) => void;
  onBrowseTrack: (track: 'utlysningar' | 'upphandlingar') => void;
}

export function OpportunityFavoritesPanel({
  mode,
  grants,
  procurements,
  onRemoveBookmark,
  onSelectGrant,
  onSelectProcurement,
  onBrowseTrack,
}: OpportunityFavoritesPanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const items = mode === 'utlysningar' ? grants : procurements;

  const compareIds = useMemo(() => {
    const valid = selectedIds.filter((id) => items.some((i) => i.id === id));
    if (valid.length >= 2) return valid.slice(0, 2);
    if (valid.length === 1) {
      const other = items.find((i) => i.id !== valid[0]);
      return other ? [valid[0], other.id] : valid;
    }
    return items.slice(0, 2).map((i) => i.id);
  }, [items, selectedIds]);

  const toggleCompareId = (id: string) => {
    setSelectedIds((prev) => {
      const valid = prev.filter((x) => items.some((i) => i.id === x));
      if (valid.includes(id)) {
        return valid.filter((x) => x !== id);
      }
      if (valid.length >= 2) {
        return [valid[1], id];
      }
      return [...valid, id];
    });
  };

  if (items.length === 0) {
    return (
      <SpotlightCard className="p-10 text-center space-y-3">
        <Bookmark className="w-6 h-6 mx-auto text-slate-400 dark:text-slate-500" />
        <p className="text-sm font-medium text-slate-900 dark:text-white">
          {mode === 'utlysningar'
            ? 'Inga sparade utlysningar ännu'
            : 'Inga sparade upphandlingar ännu'}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Bokmärk två eller fler {mode === 'utlysningar' ? 'utlysningar' : 'upphandlingar'} i katalogen för att jämföra belopp, datum och krav sida vid sida. Sparas lokalt i webbläsaren.
        </p>
        <button
          type="button"
          onClick={() => onBrowseTrack(mode)}
          className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.1]"
        >
          {mode === 'utlysningar' ? 'Bläddra i Utlysningar' : 'Bläddra i Upphandlingar'}
        </button>
      </SpotlightCard>
    );
  }

  const compareGrants =
    mode === 'utlysningar'
      ? compareIds
          .map((id) => grants.find((g) => g.id === id))
          .filter((g): g is GrantRecord => Boolean(g))
      : [];

  const compareProcs =
    mode === 'upphandlingar'
      ? compareIds
          .map((id) => procurements.find((p) => p.id === id))
          .filter((p): p is ProcurementRecord => Boolean(p))
      : [];

  return (
    <div className="space-y-6">
      {/* Side-by-side comparison of 2 favorites of the same type */}
      {items.length >= 2 ? (
        <div className="specular-top bg-white dark:bg-[#0D121D]/90 border border-slate-200 dark:border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
              <Columns2 className="w-4 h-4 text-[#0369A1] dark:text-sky-400" />
              <span>
                Jämför två {mode === 'utlysningar' ? 'utlysningar' : 'upphandlingar'} sida vid sida
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Välj två i listan nedan för att byta par · Demodata (sparas lokalt)
            </span>
          </div>

          <div className="overflow-x-auto">
            {mode === 'utlysningar' && compareGrants.length === 2 ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/[0.08]">
                    <th className="py-3 pl-5 pr-3 w-40 text-slate-500 dark:text-slate-400 font-medium">
                      Jämförelsepunkt
                    </th>
                    {compareGrants.map((g) => (
                      <th
                        key={g.id}
                        className="py-3 px-4 font-semibold text-slate-950 dark:text-white align-top border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        <div className="text-[11px] font-medium text-[#0369A1] dark:text-sky-400">
                          {g.issuer}
                        </div>
                        <div className="text-sm mt-0.5">{g.title}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  <tr>
                    <td className="py-3 pl-5 pr-3 text-slate-500 dark:text-slate-400 font-medium">
                      Belopp för sökande
                    </td>
                    {compareGrants.map((g) => (
                      <td
                        key={g.id}
                        className="py-3 px-4 font-mono tabular-nums font-bold text-slate-950 dark:text-white border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        {g.amountDisplay}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pl-5 pr-3 text-slate-500 dark:text-slate-400 font-medium">
                      Stödandel
                    </td>
                    {compareGrants.map((g) => (
                      <td
                        key={g.id}
                        className="py-3 px-4 text-slate-700 dark:text-slate-300 border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        {g.supportRateDisplay}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pl-5 pr-3 text-slate-500 dark:text-slate-400 font-medium">
                      Sista ansökningsdag
                    </td>
                    {compareGrants.map((g) => {
                      const d = daysUntilIsoDate(g.closesAt);
                      return (
                        <td
                          key={g.id}
                          className="py-3 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100 border-l border-slate-200/80 dark:border-white/[0.07]"
                        >
                          {g.closesAt ?? '—'}
                          {d !== null && d >= 0 ? ` (${d} dgr kvar)` : ''}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-3 pl-5 pr-3 text-slate-500 dark:text-slate-400 font-medium">
                      Målgrupp &amp; geografi
                    </td>
                    {compareGrants.map((g) => (
                      <td
                        key={g.id}
                        className="py-3 px-4 text-slate-700 dark:text-slate-300 border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        <div>{g.targetAudienceLabel}</div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          {g.geography.label}
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pl-5 pr-3 text-slate-500 dark:text-slate-400 font-medium">
                      Viktigt villkor / risk
                    </td>
                    {compareGrants.map((g) => (
                      <td
                        key={g.id}
                        className="py-3 px-4 text-slate-700 dark:text-slate-300 border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        {g.pitfallWarning ?? g.conditionsSummary}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            ) : mode === 'upphandlingar' && compareProcs.length === 2 ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/[0.08]">
                    <th className="py-3 pl-5 pr-3 w-44 text-slate-500 dark:text-slate-400 font-medium">
                      Jämförelsepunkt
                    </th>
                    {compareProcs.map((p) => (
                      <th
                        key={p.id}
                        className="py-3 px-4 font-semibold text-slate-950 dark:text-white align-top border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        <div className="text-[11px] font-medium text-[#0369A1] dark:text-sky-400">
                          {p.issuer}
                        </div>
                        <div className="text-sm mt-0.5">{p.title}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  <tr>
                    <td className="py-3 pl-5 pr-3 text-slate-500 dark:text-slate-400 font-medium">
                      Kontraktsvärde &amp; form
                    </td>
                    {compareProcs.map((p) => (
                      <td
                        key={p.id}
                        className="py-3 px-4 border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        <div className="font-mono tabular-nums font-bold text-slate-950 dark:text-white">
                          {p.valueDisplay}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          {PROCUREMENT_VALUE_KIND_LABELS[p.valueKind]} ·{' '}
                          {PROCUREMENT_CONTRACT_KIND_LABELS[p.contractKind]}
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pl-5 pr-3 text-slate-500 dark:text-slate-400 font-medium">
                      Sista frågedag / anbudsdag
                    </td>
                    {compareProcs.map((p) => (
                      <td
                        key={p.id}
                        className="py-3 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100 border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        <div>Frågor: {p.questionsDeadlineAt ?? '—'}</div>
                        <div className="font-semibold mt-0.5">
                          Anbud: {p.submissionDeadlineAt ?? '—'}
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pl-5 pr-3 text-slate-500 dark:text-slate-400 font-medium">
                      Leveransort &amp; CPV
                    </td>
                    {compareProcs.map((p) => (
                      <td
                        key={p.id}
                        className="py-3 px-4 text-slate-700 dark:text-slate-300 border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        <div>{p.deliveryLocation.label}</div>
                        <div className="font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          {p.cpvCode} · {p.cpvLabel}
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pl-5 pr-3 text-slate-500 dark:text-slate-400 font-medium align-top">
                      Obligatoriska krav
                    </td>
                    {compareProcs.map((p) => (
                      <td
                        key={p.id}
                        className="py-3 px-4 text-slate-700 dark:text-slate-300 align-top border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        <ul className="space-y-1">
                          {p.mandatoryQualifications.slice(0, 3).map((q, i) => (
                            <li key={i}>• {q}</li>
                          ))}
                        </ul>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pl-5 pr-3 text-slate-500 dark:text-slate-400 font-medium align-top">
                      Ger poäng (utvärdering)
                    </td>
                    {compareProcs.map((p) => (
                      <td
                        key={p.id}
                        className="py-3 px-4 text-slate-700 dark:text-slate-300 align-top border-l border-slate-200/80 dark:border-white/[0.07]"
                      >
                        <ul className="space-y-1">
                          {p.awardCriteria.map((c, i) => (
                            <li key={i}>
                              <strong className="text-slate-900 dark:text-white">
                                {c.weightDisplay}:
                              </strong>{' '}
                              {c.label}
                            </li>
                          ))}
                        </ul>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="px-4 py-3 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] text-xs text-slate-600 dark:text-slate-400">
          Spara minst en {mode === 'utlysningar' ? 'utlysning' : 'upphandling'} till i katalogen för att jämföra två sida vid sida.
        </div>
      )}

      {/* List of saved favorites for this track */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {mode === 'utlysningar'
          ? grants.map((g) => {
              const isInCompare = compareIds.includes(g.id);
              return (
                <SpotlightCard key={g.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#0369A1] dark:text-sky-400">
                        {g.issuer} · {g.roundLabel}
                      </p>
                      <h3 className="text-sm font-semibold text-slate-950 dark:text-white mt-0.5">
                        {g.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveBookmark(g.id, 'grant')}
                      aria-label={`Ta bort ${g.title} från favoriter`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="font-mono tabular-nums font-bold text-slate-950 dark:text-white">
                      {g.amountDisplay}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      Deadline: {g.closesAt ?? '—'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-white/[0.06]">
                    {grants.length >= 2 ? (
                      <button
                        type="button"
                        onClick={() => toggleCompareId(g.id)}
                        aria-pressed={isInCompare}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                          isInCompare
                            ? 'border-[#0369A1] dark:border-sky-400/50 bg-sky-50 dark:bg-sky-500/15 text-[#0369A1] dark:text-sky-300'
                            : 'border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isInCompare ? 'Vald i jämförelse' : 'Välj till jämförelse'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <MapPin className="w-3 h-3" />
                        {g.geography.label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectGrant(g)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0369A1] dark:text-sky-400 hover:underline"
                    >
                      Granska
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </SpotlightCard>
              );
            })
          : procurements.map((p) => {
              const isInCompare = compareIds.includes(p.id);
              return (
                <SpotlightCard key={p.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#0369A1] dark:text-sky-400">
                        {p.issuer}
                      </p>
                      <h3 className="text-sm font-semibold text-slate-950 dark:text-white mt-0.5">
                        {p.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveBookmark(p.id, 'procurement')}
                      aria-label={`Ta bort ${p.title} från favoriter`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="font-mono tabular-nums font-bold text-slate-950 dark:text-white">
                      {p.valueDisplay}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      Anbud: {p.submissionDeadlineAt ?? '—'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-white/[0.06]">
                    {procurements.length >= 2 ? (
                      <button
                        type="button"
                        onClick={() => toggleCompareId(p.id)}
                        aria-pressed={isInCompare}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                          isInCompare
                            ? 'border-[#0369A1] dark:border-sky-400/50 bg-sky-50 dark:bg-sky-500/15 text-[#0369A1] dark:text-sky-300'
                            : 'border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isInCompare ? 'Vald i jämförelse' : 'Välj till jämförelse'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <MapPin className="w-3 h-3" />
                        {p.deliveryLocation.label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectProcurement(p)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0369A1] dark:text-sky-400 hover:underline"
                    >
                      Granska
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </SpotlightCard>
              );
            })}
      </div>
    </div>
  );
}
