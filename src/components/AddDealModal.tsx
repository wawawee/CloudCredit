import { useState, useEffect } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  CLOUD_PROVIDER_LABELS,
  CLOUD_PROVIDER_ORDER,
  DEAL_TYPE_LABELS,
  type CloudProvider,
  type DealCategory,
  type DealRecord,
  type DealType,
} from '../types/deals.ts';
import { inferCloudProvider } from '../utils/dealLogic.ts';
import { authFetch } from '../lib/firebase.ts';

interface AddDealModalProps {
  isOpen: boolean;
  isSignedIn: boolean;
  initialRawText?: string;
  initialSourceLabel?: string;
  onClose: () => void;
  onRequestSignIn: () => void;
  onDealCreated: (deal: DealRecord) => void;
}

export function AddDealModal({
  isOpen,
  isSignedIn,
  initialRawText = '',
  initialSourceLabel = 'Manuell inmatning',
  onClose,
  onRequestSignIn,
  onDealCreated,
}: AddDealModalProps) {
  const [rawText, setRawText] = useState(initialRawText);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [vendorName, setVendorName] = useState('');
  const [vendorDomain, setVendorDomain] = useState('');
  const [cloudProvider, setCloudProvider] = useState<CloudProvider>('other');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DealCategory>('cloud_infra');
  const [dealType, setDealType] = useState<DealType>('welcome_credit');
  const [redemptionUrl, setRedemptionUrl] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [valueUsdMin, setValueUsdMin] = useState('');
  const [valueUsdMax, setValueUsdMax] = useState('');
  const [valueDisplay, setValueDisplay] = useState('');
  const [conditionsSummary, setConditionsSummary] = useState('');
  const [pitfallWarning, setPitfallWarning] = useState('');
  const [sourceLabel, setSourceLabel] = useState(initialSourceLabel);
  const [bootstrappedOk, setBootstrappedOk] = useState(true);
  const [requiresVc, setRequiresVc] = useState(false);
  const [requiresRegisteredCompany, setRequiresRegisteredCompany] = useState(false);
  const [requiresCreditCard, setRequiresCreditCard] = useState(false);
  const [euSwedenEligible, setEuSwedenEligible] = useState(true);
  const [dataTrainingOptInRequired, setDataTrainingOptInRequired] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setRawText(initialRawText);
      setSourceLabel(initialSourceLabel || 'Manuell inmatning');
      setError(null);
    }
  }, [isOpen, initialRawText, initialSourceLabel]);

  if (!isOpen) return null;

  const handleExtract = async () => {
    if (rawText.trim().length < 10) {
      setError('Klistra in minst 10 tecken (t.ex. en YouTube-beskrivning, ett nyhetsbrev eller en prissida).');
      return;
    }
    setExtracting(true);
    setError(null);
    try {
      const response = await fetch('/api/deals/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText, sourceHint: sourceLabel }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'AI-extraktionen misslyckades.');
      }
      const c = data.candidate;
      setVendorName(c.vendorName || '');
      setVendorDomain(c.vendorDomain || '');
      setCloudProvider(
        inferCloudProvider(c.vendorName || '', c.vendorDomain || '', c.title || ''),
      );
      setTitle(c.title || '');
      setCategory(c.category || 'dev_tools');
      setDealType(c.dealType || 'welcome_credit');
      setRedemptionUrl(c.redemptionUrl || '');
      setPromoCode(c.promoCode || '');
      setValueUsdMin(c.valueUsdMin !== null && c.valueUsdMin !== undefined ? String(c.valueUsdMin) : '');
      setValueUsdMax(c.valueUsdMax !== null && c.valueUsdMax !== undefined ? String(c.valueUsdMax) : '');
      setValueDisplay(c.valueDisplay || '');
      setConditionsSummary(c.conditionsSummary || '');
      setPitfallWarning(c.pitfallWarning || '');
      setSourceLabel(c.sourceLabel || 'AI-extraherad källa');
      setBootstrappedOk(Boolean(c.bootstrappedOk));
      setRequiresVc(Boolean(c.requiresVc));
      setRequiresRegisteredCompany(Boolean(c.requiresRegisteredCompany));
      setRequiresCreditCard(Boolean(c.requiresCreditCard));
      setEuSwedenEligible(c.euSwedenEligible !== false);
      setDataTrainingOptInRequired(Boolean(c.dataTrainingOptInRequired));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte tolka texten.');
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    if (!vendorName.trim() || !title.trim() || !redemptionUrl.trim() || !valueDisplay.trim() || !conditionsSummary.trim()) {
      setError('Fyll i leverantör, titel, länk, värdebeskrivning och villkor.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await authFetch('/api/deals', {
        method: 'POST',
        body: JSON.stringify({
          vendorName,
          vendorDomain,
          cloudProvider,
          title,
          category,
          dealType,
          redemptionUrl,
          promoCode: promoCode || null,
          valueUsdMin: valueUsdMin !== '' ? Number(valueUsdMin) : null,
          valueUsdMax: valueUsdMax !== '' ? Number(valueUsdMax) : null,
          valueDisplay,
          conditionsSummary,
          pitfallWarning: pitfallWarning || null,
          sourceLabel,
          bootstrappedOk,
          requiresVc,
          requiresRegisteredCompany,
          requiresCreditCard,
          euSwedenEligible,
          dataTrainingOptInRequired,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Kunde inte spara erbjudandet.');
      }
      onDealCreated(data.deal);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sparandet misslyckades.');
    } finally {
      setSaving(false);
    }
  };

  const fieldClass =
    'w-full rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/25 dark:focus:ring-sky-400/25 focus:border-[#0369A1] dark:focus:border-sky-400';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 dark:bg-black/75 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Lägg till nytt erbjudande"
      onClick={onClose}
    >
      <div
        className="specular-top w-full max-w-2xl bg-white dark:bg-[#0A0F1A] rounded-xl border border-slate-200 dark:border-white/[0.09] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0D121D]/70 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              Lägg till välkomsterbjudande i katalogen
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Klistra in text från ett nyhetsbrev, en YouTube-beskrivning eller prissida — eller fyll i manuellt.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Stäng formulär"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* AI Extraction Assistant */}
          <div className="p-4 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] space-y-3">
            <label htmlFor="deal-raw-text" className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
              Automatisk extraktion från råtext eller transkript
            </label>
            <textarea
              id="deal-raw-text"
              rows={3}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Ex: 'Sponsor: Railway ger $50 gratis krediter med kod FIRESHIP på https://railway.app/...'"
              className={fieldClass}
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Råtext isoleras som data och struktureras automatiskt med behörighetsgrindar.
              </span>
              <button
                type="button"
                onClick={handleExtract}
                disabled={extracting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {extracting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {extracting ? 'Extraherar…' : 'Fyll i automatiskt'}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50 dark:bg-rose-950/40 text-xs text-red-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {/* Structured Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="deal-vendor" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Leverantör *
              </label>
              <input
                id="deal-vendor"
                type="text"
                required
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="t.ex. Exa AI"
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="deal-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Länk till erbjudande *
              </label>
              <input
                id="deal-url"
                type="url"
                required
                value={redemptionUrl}
                onChange={(e) => setRedemptionUrl(e.target.value)}
                placeholder="https://..."
                className={fieldClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="deal-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Titel *
            </label>
            <input
              id="deal-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="t.ex. $10/mån gratis API-krediter utan betalkort"
              className={fieldClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="deal-provider" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Molnleverantör
              </label>
              <select
                id="deal-provider"
                value={cloudProvider}
                onChange={(e) => setCloudProvider(e.target.value as CloudProvider)}
                className={fieldClass}
              >
                {CLOUD_PROVIDER_ORDER.map((key) => (
                  <option key={key} value={key}>
                    {CLOUD_PROVIDER_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="deal-category" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kategori
              </label>
              <select
                id="deal-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DealCategory)}
                className={fieldClass}
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="deal-type" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Skikt / Typ
              </label>
              <select
                id="deal-type"
                value={dealType}
                onChange={(e) => setDealType(e.target.value as DealType)}
                className={fieldClass}
              >
                {Object.entries(DEAL_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="deal-promo" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kampanjkod (valfri)
              </label>
              <input
                id="deal-promo"
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="t.ex. NETWORKCHUCK"
                className={`${fieldClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="deal-val-display" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Visningsvärde *
              </label>
              <input
                id="deal-val-display"
                type="text"
                required
                value={valueDisplay}
                onChange={(e) => setValueDisplay(e.target.value)}
                placeholder="t.ex. $2 000 i 12 mån"
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="deal-val-min" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Direkt utan VC (USD)
              </label>
              <input
                id="deal-val-min"
                type="number"
                min="0"
                value={valueUsdMin}
                onChange={(e) => setValueUsdMin(e.target.value)}
                placeholder="1000"
                className={`${fieldClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="deal-val-max" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Max villkorat (USD)
              </label>
              <input
                id="deal-val-max"
                type="number"
                min="0"
                value={valueUsdMax}
                onChange={(e) => setValueUsdMax(e.target.value)}
                placeholder="100000"
                className={`${fieldClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="deal-conditions" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Villkor och behörighet *
            </label>
            <textarea
              id="deal-conditions"
              rows={2}
              required
              value={conditionsSummary}
              onChange={(e) => setConditionsSummary(e.target.value)}
              placeholder="Beskriv vem som kvalificerar sig och hur krediterna fungerar."
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="deal-pitfall" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Fallgrop / kostnadsvarning (valfri)
            </label>
            <input
              id="deal-pitfall"
              type="text"
              value={pitfallWarning}
              onChange={(e) => setPitfallWarning(e.target.value)}
              placeholder="t.ex. Övergår till pay-as-you-go efter 12 månader"
              className={fieldClass}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={bootstrappedOk}
                onChange={(e) => setBootstrappedOk(e.target.checked)}
                className="rounded border-slate-300 dark:border-white/20 dark:bg-[#070B13] text-[#0369A1] dark:text-sky-400"
              />
              Bootstrapped OK
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={euSwedenEligible}
                onChange={(e) => setEuSwedenEligible(e.target.checked)}
                className="rounded border-slate-300 dark:border-white/20 dark:bg-[#070B13] text-[#0369A1] dark:text-sky-400"
              />
              Sverige / EU OK
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={requiresRegisteredCompany}
                onChange={(e) => setRequiresRegisteredCompany(e.target.checked)}
                className="rounded border-slate-300 dark:border-white/20 dark:bg-[#070B13] text-[#0369A1] dark:text-sky-400"
              />
              Kräver bolag (AB)
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={requiresCreditCard}
                onChange={(e) => setRequiresCreditCard(e.target.checked)}
                className="rounded border-slate-300 dark:border-white/20 dark:bg-[#070B13] text-[#0369A1] dark:text-sky-400"
              />
              Kräver kreditkort
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={requiresVc}
                onChange={(e) => setRequiresVc(e.target.checked)}
                className="rounded border-slate-300 dark:border-white/20 dark:bg-[#070B13] text-[#0369A1] dark:text-sky-400"
              />
              Kräver VC / partner
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={dataTrainingOptInRequired}
                onChange={(e) => setDataTrainingOptInRequired(e.target.checked)}
                className="rounded border-slate-300 dark:border-white/20 dark:bg-[#070B13] text-[#0369A1] dark:text-sky-400"
              />
              Dataträning opt-in
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-white/[0.08]">
            {!isSignedIn ? (
              <span className="text-xs text-amber-800 dark:text-amber-300">
                Logga in med Google för att spara nya erbjudanden i databasen.
              </span>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Sparas permanent i PostgreSQL-katalogen.
              </span>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.09] transition-colors"
              >
                Avbryt
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-luxe-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] disabled:opacity-60 transition-colors"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isSignedIn ? 'Spara erbjudande' : 'Logga in och spara'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
