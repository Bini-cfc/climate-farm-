import { useEffect, useState } from 'react';
import { BookmarkPlus, Check, Sprout } from 'lucide-react';
import {
  ETHIOPIA_CROPS,
  ETHIOPIA_SOILS,
  calculateCropSuitability,
  simulateSeasonalScenario,
  type CropId,
  type LanguageCode,
  type RegionProfile,
  type SoilTypeId,
  type WaterBalanceSummary,
} from '../lib/agronomy';
import type { TranslationBundle } from '../lib/i18n';

interface AdvisoryPayload {
  executiveBrief: string;
  sowingWindow: string;
  soilNutrientPlan: string;
  waterManagement: string;
  pestAndClimateWatch: string;
  expectedYieldRange: string;
  actionChecklist: string[];
}

interface CropAdvisorProps {
  region: RegionProfile;
  language: LanguageCode;
  t: TranslationBundle;
  summary: WaterBalanceSummary;
  onSavePlot: (payload: {
    regionId: string;
    regionName: string;
    cropId: CropId;
    soilId: SoilTypeId;
    hectares: number;
    suitabilityScore: number;
    suitabilityRating: string;
    projectedYieldTonsPerHa: number;
    notes: string;
  }) => Promise<void>;
}

export function CropAdvisor({
  region,
  language,
  t,
  summary,
  onSavePlot,
}: CropAdvisorProps) {
  const [cropId, setCropId] = useState<CropId>(region.primaryCrops[0] ?? 'teff');
  const [soilId, setSoilId] = useState<SoilTypeId>(region.dominantSoil);
  const [hectares, setHectares] = useState<number>(2.0);
  const [goal, setGoal] = useState<string>('Maximize resilient yield under variable rainfall');

  const [advisory, setAdvisory] = useState<AdvisoryPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setCropId(region.primaryCrops[0] ?? 'teff');
    setSoilId(region.dominantSoil);
    setAdvisory(null);
    setSavedNotice(false);
  }, [region.id, region.primaryCrops, region.dominantSoil]);

  const selectedCrop = ETHIOPIA_CROPS.find((c) => c.id === cropId) ?? ETHIOPIA_CROPS[0];
  const selectedSoil = ETHIOPIA_SOILS.find((s) => s.id === soilId) ?? ETHIOPIA_SOILS[0];
  const suitability = calculateCropSuitability(region, selectedCrop, selectedSoil, summary);
  const scenarioPreview = simulateSeasonalScenario({
    region,
    crop: selectedCrop,
    soil: selectedSoil,
    hectares,
    rainfallAnomalyPct: 0,
    tempShiftC: 0.5,
    irrigationEfficiencyPct: 25,
  });

  async function handleGenerateAdvisory(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSavedNotice(false);

    try {
      const res = await fetch('/api/ai/advisory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          regionId: region.id,
          cropId,
          soilId,
          hectares,
          goal,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI advisory');
      }
      setAdvisory(data.advisory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate advisory');
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      await onSavePlot({
        regionId: region.id,
        regionName: region.name,
        cropId,
        soilId,
        hectares,
        suitabilityScore: suitability.score,
        suitabilityRating: suitability.rating,
        projectedYieldTonsPerHa: scenarioPreview.projectedYieldTonsPerHa,
        notes: advisory
          ? advisory.executiveBrief.slice(0, 180)
          : suitability.recommendedAction,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Configuration Column */}
      <form
        onSubmit={handleGenerateAdvisory}
        className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
      >
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.navAdvisor}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {region.localNames[language]} · {region.elevationM}m ({region.agroZone})
          </p>
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="advisor-crop" className="block text-xs font-medium text-slate-700 mb-1">
              {t.cropSelectLabel}
            </label>
            <select
              id="advisor-crop"
              value={cropId}
              onChange={(e) => {
                setCropId(e.target.value as CropId);
                setSavedNotice(false);
              }}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            >
              {ETHIOPIA_CROPS.map((c) => (
                <option key={c.id} value={c.id}>
                  {t.crops[c.id]} ({c.varieties.split('·')[0].trim()})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="advisor-soil" className="block text-xs font-medium text-slate-700 mb-1">
              {t.soilSelectLabel}
            </label>
            <select
              id="advisor-soil"
              value={soilId}
              onChange={(e) => {
                setSoilId(e.target.value as SoilTypeId);
                setSavedNotice(false);
              }}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            >
              {ETHIOPIA_SOILS.map((s) => (
                <option key={s.id} value={s.id}>
                  {t.soils[s.id]}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              pH {selectedSoil.phRange} · Drainage: {selectedSoil.drainage}
            </p>
          </div>

          <div>
            <label htmlFor="advisor-hectares" className="block text-xs font-medium text-slate-700 mb-1">
              {t.hectaresLabel}
            </label>
            <input
              id="advisor-hectares"
              type="number"
              min={0.25}
              max={500}
              step={0.25}
              value={hectares}
              onChange={(e) => setHectares(Math.max(0.25, Number(e.target.value) || 0.25))}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="advisor-goal" className="block text-xs font-medium text-slate-700 mb-1">
              {t.farmGoalLabel}
            </label>
            <input
              id="advisor-goal"
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>
        </div>

        <div className="pt-2 space-y-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors disabled:opacity-60"
          >
            <Sprout className="w-4 h-4" />
            {loading ? t.generatingAdvisory : t.generateAdvisoryBtn}
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors disabled:opacity-60"
          >
            {savedNotice ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
            {savedNotice ? t.plotSavedMsg : t.savePlotBtn}
          </button>
        </div>
      </form>

      {/* Right Quantitative & AI Advisory Viewport */}
      <div className="lg:col-span-8 space-y-6">
        {/* Quantitative Suitability Summary */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h3 className="text-base font-semibold text-slate-900">{t.suitabilityTitle}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t.crops[selectedCrop.id]} · {t.soils[selectedSoil.id]} · {hectares} ha
              </p>
            </div>
            <div className="text-right">
              <span className="text-3xl font-mono font-bold tabular-nums text-slate-900">
                {suitability.score}
              </span>
              <span className="text-sm font-mono text-slate-400 ml-1">/100</span>
              <span
                className={`ml-3 text-sm font-semibold ${
                  suitability.rating === 'Optimal'
                    ? 'text-emerald-700'
                    : suitability.rating === 'Suitable'
                      ? 'text-sky-700'
                      : suitability.rating === 'Marginal'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                }`}
              >
                {t.ratings[suitability.rating]}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 text-xs">
            <div>
              <span className="text-slate-500 block">Elevation Fit</span>
              <span className="font-medium text-slate-900 mt-0.5 block">
                {suitability.elevationMatch ? '● Within optimal altitude band' : '▲ Outside optimal altitude band'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Thermal Fit</span>
              <span className="font-medium text-slate-900 mt-0.5 block">
                {suitability.thermalMatch ? '● Optimal growing temperature' : '▲ Thermal stress window'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">7-Day Moisture Status</span>
              <span className="font-medium text-slate-900 mt-0.5 block">
                {suitability.moistureStatus} ({summary.netBalanceMm >= 0 ? '+' : ''}
                {summary.netBalanceMm} mm)
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-700 space-y-1.5">
            <div className="font-medium text-slate-900">{suitability.recommendedAction}</div>
            {suitability.riskFlags.length > 0 && (
              <ul className="space-y-1 text-amber-800">
                {suitability.riskFlags.map((flag, i) => (
                  <li key={i}>▲ {flag}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* AI Advisory Result Container */}
        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-800">
            {error}
          </div>
        )}

        {loading && (
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 animate-pulse">
            <div className="h-5 bg-slate-200 rounded w-1/3" />
            <div className="h-4 bg-slate-100 rounded w-full" />
            <div className="h-4 bg-slate-100 rounded w-5/6" />
            <div className="grid grid-cols-2 gap-4 pt-2">
              <div className="h-20 bg-slate-100 rounded" />
              <div className="h-20 bg-slate-100 rounded" />
            </div>
          </div>
        )}

        {!loading && !advisory && !error && (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
            <p className="text-sm text-slate-600 max-w-lg mx-auto">
              Select your target crop, soil class, and farm size, then click{' '}
              <span className="font-semibold text-slate-900">{t.generateAdvisoryBtn}</span> to
              generate a localized Ethiopian agronomic and climate-adaptation plan in{' '}
              <span className="font-semibold text-slate-900">{language.toUpperCase()}</span>.
            </p>
          </div>
        )}

        {!loading && advisory && (
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="pb-4 border-b border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900">{t.advisorySummaryTitle}</h3>
                <span className="text-xs font-mono tabular-nums text-emerald-700 font-semibold">
                  {t.expectedYieldLabel}: {advisory.expectedYieldRange}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                {advisory.executiveBrief}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-1">
                  {t.sowingWindowTitle}
                </h4>
                <p className="text-slate-800 leading-relaxed">{advisory.sowingWindow}</p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-1">
                  {t.soilFertilizerTitle}
                </h4>
                <p className="text-slate-800 leading-relaxed">{advisory.soilNutrientPlan}</p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-1">
                  {t.waterPlanTitle}
                </h4>
                <p className="text-slate-800 leading-relaxed">{advisory.waterManagement}</p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-1">
                  {t.pestWatchTitle}
                </h4>
                <p className="text-slate-800 leading-relaxed">{advisory.pestAndClimateWatch}</p>
              </div>
            </div>

            {advisory.actionChecklist?.length > 0 && (
              <div className="pt-4 border-t border-slate-200">
                <h4 className="text-xs font-semibold text-slate-500 mb-2">
                  Field Action Checklist
                </h4>
                <ol className="space-y-1.5 text-sm text-slate-800 list-decimal list-inside">
                  {advisory.actionChecklist.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
