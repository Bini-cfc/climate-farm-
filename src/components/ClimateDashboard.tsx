import { useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import {
  ETHIOPIA_CROPS,
  ETHIOPIA_REGIONS,
  ETHIOPIA_SOILS,
  calculateCropSuitability,
  type DailyWeatherPoint,
  type EthiopianSeason,
  type LanguageCode,
  type RegionProfile,
  type WaterBalanceSummary,
} from '../lib/agronomy';
import type { TranslationBundle } from '../lib/i18n';
import { EthiopiaMap } from './EthiopiaMap';
import { WeeklyHydrologyChart } from './TelemetryCharts';

interface ClimateDashboardProps {
  region: RegionProfile;
  onSelectRegion: (regionId: string) => void;
  language: LanguageCode;
  t: TranslationBundle;
  daily: DailyWeatherPoint[];
  summary: WaterBalanceSummary;
  season: { season: EthiopianSeason; monthsLabel: string };
  source: 'open-meteo-live' | 'climatology-baseline';
  notice: string | null;
  loading: boolean;
  onRefresh: () => void;
}

export function ClimateDashboard({
  region,
  onSelectRegion,
  language,
  t,
  daily,
  summary,
  season,
  source,
  notice,
  loading,
  onRefresh,
}: ClimateDashboardProps) {
  const [question, setQuestion] = useState('');
  const [qaAnswer, setQaAnswer] = useState<string | null>(null);
  const [qaError, setQaError] = useState<string | null>(null);
  const [qaLoading, setQaLoading] = useState(false);

  const dominantSoil =
    ETHIOPIA_SOILS.find((s) => s.id === region.dominantSoil) ?? ETHIOPIA_SOILS[0];

  const statusGlyph =
    summary.status === 'Nominal'
      ? '●'
      : summary.status === 'Watch'
        ? '▲'
        : '✖';

  const statusClass =
    summary.status === 'Nominal'
      ? 'text-emerald-700'
      : summary.status === 'Watch'
        ? 'text-amber-700'
        : 'text-rose-700';

  async function handleAskExtension(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setQaLoading(true);
    setQaError(null);

    try {
      const res = await fetch('/api/ai/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.trim(),
          regionId: region.id,
          cropId: region.primaryCrops[0] ?? 'teff',
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to get agronomist answer');
      }
      setQaAnswer(data.answer);
    } catch (err) {
      setQaError(err instanceof Error ? err.message : 'Unable to reach AI advisor');
    } finally {
      setQaLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Station Metadata & Source Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            {region.localNames[language]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {region.adminRegion} · {t.elevation} {region.elevationM}m · {t.agroZone}:{' '}
            {region.agroZone} · {t.seasonLabel}: {t.seasons[season.season]}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs font-mono text-slate-500">
            {source === 'open-meteo-live' ? t.liveSourceLabel : t.baselineSourceLabel}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {t.refreshTelemetry}
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900">
          {notice}
        </div>
      )}

      {/* 4-Column Telemetry Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">{t.precip7d}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {loading ? '--' : summary.totalPrecip7dMm.toFixed(1)}
            </span>
            <span className="text-xs font-mono uppercase text-slate-400">mm</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {t.annualRain}: {region.annualRainfallMm} mm
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">{t.et07d}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {loading ? '--' : summary.totalEt07dMm.toFixed(1)}
            </span>
            <span className="text-xs font-mono uppercase text-slate-400">mm</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {t.netBalance}: {summary.netBalanceMm >= 0 ? '+' : ''}
            {summary.netBalanceMm.toFixed(1)} mm
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">{t.tempRange}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {loading ? '--' : `${summary.avgTempMaxC.toFixed(1)} / ${summary.avgTempMinC.toFixed(1)}`}
            </span>
            <span className="text-xs font-mono uppercase text-slate-400">°C</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {t.humidityMean}: {summary.avgHumidityPct}% · GDD {summary.growingDegreeDays7d}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">{t.climateStatus}</div>
          <div className={`mt-1.5 text-xl font-semibold ${statusClass}`}>
            {statusGlyph} {t.statusLabels[summary.status]}
          </div>
          <div className="mt-1 text-xs text-slate-600 line-clamp-2">
            {summary.statusReason}
          </div>
        </div>
      </div>

      {/* Interactive Ethiopia Map + 7-Day Hydrology Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="mb-3">
            <h3 className="text-base font-semibold text-slate-900">{t.mapTitle}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{t.mapSubtitle}</p>
          </div>
          <div className="flex-1">
            <EthiopiaMap
              regions={ETHIOPIA_REGIONS}
              selectedRegionId={region.id}
              onSelectRegion={onSelectRegion}
              language={language}
            />
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="mb-3">
              <h3 className="text-base font-semibold text-slate-900">{t.chartTitle}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t.chartSubtitle}</p>
            </div>
            <WeeklyHydrologyChart
              daily={daily}
              rainfallLabel={t.rainfallMm}
              et0Label={t.et0Mm}
            />
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-slate-500">{t.soilDominant}</div>
              <div className="font-medium text-slate-900 mt-0.5">{t.soils[dominantSoil.id]}</div>
              <div className="text-slate-500 mt-0.5">{dominantSoil.managementNote}</div>
            </div>
            <div>
              <div className="text-slate-500">{t.regionalCropsTitle}</div>
              <div className="font-medium text-slate-900 mt-0.5">
                {region.primaryCrops.map((c) => t.crops[c]).join(' · ')}
              </div>
              <div className="text-slate-500 mt-0.5 font-mono tabular-nums">
                {t.meanTemp}: {region.meanTempC}°C
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Crop Suitability Matrix Table + Quick Agronomist Q&A */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-3">
            {t.cropCalendarTitle} — {region.localNames[language]}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 text-left font-medium">{t.cropSelectLabel}</th>
                  <th className="py-2 text-right font-medium">{t.elevation} (m)</th>
                  <th className="py-2 text-right font-medium">{t.waterNeedHeader}</th>
                  <th className="py-2 text-right font-medium">{t.suitabilityScore}</th>
                  <th className="py-2 text-right font-medium">{t.statusHeader}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ETHIOPIA_CROPS.map((crop) => {
                  const evalResult = calculateCropSuitability(
                    region,
                    crop,
                    dominantSoil,
                    summary
                  );
                  const ratingColor =
                    evalResult.rating === 'Optimal'
                      ? 'text-emerald-700'
                      : evalResult.rating === 'Suitable'
                        ? 'text-sky-700'
                        : evalResult.rating === 'Marginal'
                          ? 'text-amber-700'
                          : 'text-rose-700';

                  return (
                    <tr key={crop.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{t.crops[crop.id]}</div>
                        <div className="text-xs text-slate-400">{crop.varieties}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-xs text-slate-600">
                        {crop.minElevationM}–{crop.maxElevationM}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-xs text-slate-600">
                        {crop.seasonalWaterNeedMm} mm
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {evalResult.score}/100
                      </td>
                      <td className={`py-2.5 pl-2 text-right text-xs font-medium ${ratingColor}`}>
                        {t.ratings[evalResult.rating]}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{t.askExtensionTitle}</h3>
            <p className="text-xs text-slate-500 mt-1">
              {region.localNames[language]} · {t.seasons[season.season]}
            </p>
            <form onSubmit={handleAskExtension} className="mt-3 space-y-2.5">
              <textarea
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={t.askExtensionPlaceholder}
                aria-label={t.askExtensionTitle}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
              <button
                type="submit"
                disabled={qaLoading || !question.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {qaLoading ? t.generatingAdvisory : t.askExtensionBtn}
              </button>
            </form>

            {qaError && (
              <div className="mt-3 p-3 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {qaError}
              </div>
            )}

            {qaAnswer && (
              <div className="mt-4 pt-4 border-t border-slate-200 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {qaAnswer}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
