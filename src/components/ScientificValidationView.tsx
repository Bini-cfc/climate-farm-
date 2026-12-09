import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import {
  bi,
  txDynamicSummary,
  txModelName,
  txMonthLabel,
  txPlaceName,
  txProviderLabel,
  type SiteLanguage,
} from '../lib/bilingualText';
import { CoordinatedLocationFetcher } from '../lib/requestScheduler';
import type { ScientificValidationReport } from '../lib/scientificValidation';
import type { SpatialAggregationResult } from '../lib/spatialAggregation';
import { CompactLocationBar } from './CompactLocationBar';
import { ExpandableSection } from './ExpandableSection';
import { PredictionExplanationPanel } from './PredictionExplanationPanel';
import type {
  SharedLocationState,
  SpatialBoundaryOption,
  VerifiedLocationInfo,
} from './SharedLocationBar';

interface GeographicBenchmarkRow {
  station: string;
  elevationM: number;
  recent3mRainMm: number | null;
  climatologyTestRmseMm: number | null;
  ridgeTestRmseMm: number | null;
  ridgeTestSkill: number | null;
  evaluatedMonths: number;
}

interface ValidationBenchmarkResponse {
  unavailable: boolean;
  cached?: boolean;
  statusState?: string;
  retrievedAt?: string;
  coordinates?: { lat: number; lon: number };
  location?: VerifiedLocationInfo | null;
  validation?: ScientificValidationReport;
  spatialAggregation?: SpatialAggregationResult;
  geographicPerformance?: GeographicBenchmarkRow[];
  error?: string;
}

interface ScientificValidationViewProps {
  language: SiteLanguage;
  location: SharedLocationState;
  onChangeLocation: (next: SharedLocationState) => void;
  boundaries: SpatialBoundaryOption[];
}

const validationScheduler = new CoordinatedLocationFetcher<ValidationBenchmarkResponse>({
  ttlMs: 30 * 60 * 1000,
  debounceMs: 420,
});

export function ScientificValidationView({
  language,
  location,
  onChangeLocation,
  boundaries,
}: ScientificValidationViewProps) {
  const [data, setData] = useState<ValidationBenchmarkResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorState, setErrorState] = useState<{ state: string; message: string } | null>(null);
  const [selectedTimescale, setSelectedTimescale] = useState<'SPI-1' | 'SPI-3' | 'SPI-6' | 'SPI-12'>('SPI-3');
  const hasMountedRef = useRef(false);

  const loadBenchmark = useCallback(
    (lat: number, lon: number, opts?: { forceRefresh?: boolean; immediate?: boolean }) => {
      validationScheduler.scheduleFetch({
        lat,
        lon,
        forceRefresh: opts?.forceRefresh ?? false,
        immediate: opts?.immediate ?? false,
        fetcher: async (targetLat, targetLon, signal, force) => {
          const res = await fetch(
            `/api/validation/benchmark?lat=${targetLat}&lon=${targetLon}${force ? '&refresh=1' : ''}`,
            { signal }
          );
          const json = (await res.json()) as ValidationBenchmarkResponse;
          if (!res.ok || json.unavailable || !json.validation) {
            const err = new Error(json.error || `Validation Benchmark HTTP ${res.status}`) as Error & {
              statusCode?: number;
              statusState?: string;
            };
            err.statusCode = res.status;
            err.statusState = json.statusState ?? (res.status === 429 ? 'rate_limited' : 'service_unavailable');
            throw err;
          }
          return { okToCache: true, data: json };
        },
        onCacheHit: (cached) => {
          setLoading(false);
          setErrorState(null);
          setData({ ...cached, cached: true });
        },
        onStartNetwork: () => {
          setLoading(true);
          setErrorState(null);
        },
        onSuccess: (json) => {
          setLoading(false);
          setErrorState(null);
          setData(json);
        },
        onError: (err, prev) => {
          setLoading(false);
          const typed = err as Error & { statusCode?: number; statusState?: string };
          const msg = typed.message || 'Unable to compute validation benchmark.';
          if (prev) {
            setErrorState(null);
            setData({ ...prev, cached: true });
            return;
          }
          setErrorState({
            state: typed.statusState ?? (typed.statusCode === 429 ? 'rate_limited' : 'service_unavailable'),
            message: msg,
          });
          setData(null);
        },
      });
    },
    []
  );

  useEffect(() => {
    const isInitial = !hasMountedRef.current;
    hasMountedRef.current = true;
    loadBenchmark(location.lat, location.lon, { immediate: isInitial });
    return () => {
      validationScheduler.cancelPending();
    };
  }, [location.lat, location.lon, loadBenchmark]);

  const val = data?.validation;
  const series = val?.predictedVsObservedSeries ?? [];
  const maxY = Math.max(
    40,
    ...series.map((p) => Math.max(p.observedMm, p.climatologyMm, p.linearMm, p.gbdtMm))
  );
  const chartW = 760;
  const chartH = 240;
  const pL = 44;
  const pR = 16;
  const pT = 20;
  const pB = 34;
  const iW = chartW - pL - pR;
  const iH = chartH - pT - pB;

  const filteredDroughtRows =
    val?.droughtDetection.filter((r) => r.timescale === selectedTimescale) ?? [];

  const nwpHorizon =
    val?.horizonSummary.find((h) => h.horizon.includes('NWP') || h.horizon.includes('1-Day')) ?? null;
  const oneMonthHorizon =
    val?.horizonSummary.find((h) => h.horizon.includes('1-Month')) ?? val?.horizonSummary[0] ?? null;

  const bestSpi3Classifier =
    val?.droughtDetection
      .filter((d) => d.timescale === 'SPI-3')
      .sort((a, b) => b.testMetrics.f1Score - a.testMetrics.f1Score)[0] ?? null;

  const mmUnit = bi(language, 'mm', 'ሚሜ');
  const unavailLabel = bi(language, 'Unavailable', 'አይገኝም');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {bi(language, 'Model Validation & Benchmarks', 'የሞዴል ትክክለኛነት ማረጋገጫ')}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {bi(
              language,
              'Chronological out-of-sample evaluation with strict future-data leakage protection.',
              'ከወደፊት መረጃ ምንም ፍሰት የሌለበት ነፃ የታሪክ ሙከራ።'
            )}
          </p>
        </div>
        {data?.retrievedAt && (
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {bi(language, 'Evaluated', 'ተገምግሟል')} {data.retrievedAt.slice(0, 16).replace('T', ' ')} UTC
          </span>
        )}
      </div>

      <CompactLocationBar
        language={language}
        location={location}
        onChangeLocation={onChangeLocation}
        verifiedLocation={data?.location ?? null}
        boundaries={boundaries}
        loading={loading}
        onRefresh={() => loadBenchmark(location.lat, location.lon, { forceRefresh: true, immediate: true })}
      />

      {loading && (
        <div className="border border-slate-200 rounded-md p-6 space-y-4 animate-pulse">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-20 bg-slate-100 rounded" />
            <div className="h-20 bg-slate-100 rounded" />
            <div className="h-20 bg-slate-100 rounded" />
          </div>
          <div className="h-60 bg-slate-100 rounded" />
        </div>
      )}

      {!loading && errorState && (
        <div
          role="alert"
          className="border border-red-200 bg-red-50/30 rounded-md p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {bi(language, 'Validation Benchmark Unavailable', 'የማረጋገጫ መረጃ አይገኝም')}
              </h2>
              <p className="text-xs text-slate-600 mt-1">{txDynamicSummary(language, errorState.message)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadBenchmark(location.lat, location.lon, { forceRefresh: true, immediate: true })}
            className="px-3.5 py-1.5 rounded bg-emerald-800 text-white text-xs font-medium hover:bg-emerald-900"
          >
            {bi(language, 'Retry', 'እንደገና ሞክር')}
          </button>
        </div>
      )}

      {!loading && val && (
        <>
          {/* Concise Chronological Leakage & Gate Line */}
          <div className="border border-slate-200 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white">
            <div className="flex items-center gap-2 text-slate-700">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                <strong className="text-slate-900">
                  {bi(language, 'No future data leakage', 'ከወደፊት መረጃ ፍሰት የለም')}
                </strong>{' '}
                ·{' '}
                {val.mlTrainingGatePassed
                  ? bi(language, 'Gate passed (≥180 months)', 'መስፈርቱን አልፏል (≥180 ወራት)')
                  : bi(language, 'ML training gate incomplete', 'የML መስፈርት አልተሟላም')}{' '}
                ·{' '}
                <span className="font-mono text-slate-500">
                  {txMonthLabel(language, val.trainingWindow)} → {txMonthLabel(language, val.testWindow)}
                </span>
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {val.evaluatedMonthlyObservations} {bi(language, 'consecutive months', 'ተከታታይ ወራት')}
            </span>
          </div>

          {!val.available ? (
            <div className="border border-amber-200 bg-amber-50/40 rounded-md p-4 text-xs text-amber-900">
              <strong>{bi(language, 'ML validation paused:', 'የML ስልጠና ታግዷል:')}</strong>{' '}
              {txDynamicSummary(language, val.mlGateReason)}
            </div>
          ) : (
            <>
              {/* Top 3 Primary Out-of-Sample Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-3 border border-slate-200 rounded-md divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-white">
                <div className="p-4 space-y-1">
                  <div className="text-xs text-slate-500">
                    {bi(language, '1-Day Operational NWP Archive', 'የ1-ቀን ኦፕሬሽናል NWP ማህደር')}
                  </div>
                  {val.nwpVerification.available && val.nwpVerification.metrics ? (
                    <>
                      <div className="flex items-baseline justify-between font-mono tabular-nums">
                        <span className="text-2xl font-semibold text-slate-900">
                          {val.nwpVerification.metrics.maeMm} {mmUnit}
                        </span>
                        <span className="text-xs font-semibold text-emerald-800">
                          {bi(language, 'Skill', 'ብቃት')}{' '}
                          {val.nwpVerification.metrics.skillScoreVsClimatology > 0
                            ? `+${val.nwpVerification.metrics.skillScoreVsClimatology}`
                            : val.nwpVerification.metrics.skillScoreVsClimatology}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        ECMWF IFS 0.25° MAE · RMSE {val.nwpVerification.metrics.rmseMm} {mmUnit} (
                        {val.nwpVerification.evaluatedDays} {bi(language, 'days', 'ቀን')})
                      </div>
                    </>
                  ) : nwpHorizon ? (
                    <>
                      <div className="flex items-baseline justify-between font-mono tabular-nums">
                        <span className="text-2xl font-semibold text-slate-900">
                          {nwpHorizon.testMaeMm} {mmUnit}
                        </span>
                        <span className="text-xs font-semibold text-emerald-800">
                          {bi(language, 'Skill', 'ብቃት')}{' '}
                          {nwpHorizon.testSkillVsClimatology > 0
                            ? `+${nwpHorizon.testSkillVsClimatology}`
                            : nwpHorizon.testSkillVsClimatology}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {txModelName(language, nwpHorizon.bestModelName)}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500 pt-1">
                      {val.nwpVerification.unavailableReason
                        ? txDynamicSummary(language, val.nwpVerification.unavailableReason)
                        : bi(language, 'Historical NWP archive unavailable.', 'ያለፈው NWP መረጃ አይገኝም።')}
                    </p>
                  )}
                </div>

                <div className="p-4 space-y-1">
                  <div className="text-xs text-slate-500">
                    {bi(language, '1-Month Rainfall Skill (Test Set)', 'የ1-ወር የዝናብ ትንበያ ብቃት (የሙከራ ወቅት)')}
                  </div>
                  {oneMonthHorizon ? (
                    <>
                      <div className="flex items-baseline justify-between font-mono tabular-nums">
                        <span className="text-2xl font-semibold text-slate-900">
                          {oneMonthHorizon.testMaeMm} {mmUnit}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            oneMonthHorizon.testSkillVsClimatology > 0 ? 'text-emerald-800' : 'text-amber-700'
                          }`}
                        >
                          {bi(language, 'Skill', 'ብቃት')}{' '}
                          {oneMonthHorizon.testSkillVsClimatology > 0
                            ? `+${oneMonthHorizon.testSkillVsClimatology}`
                            : oneMonthHorizon.testSkillVsClimatology}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {txModelName(language, oneMonthHorizon.bestModelName)} · RMSE{' '}
                        {oneMonthHorizon.testRmseMm} {mmUnit}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">{unavailLabel}</p>
                  )}
                </div>

                <div className="p-4 space-y-1">
                  <div className="text-xs text-slate-500">
                    {bi(language, '3-Month Drought Classifier (SPI-3)', 'የ3-ወር የድርቅ መለያ ሞዴል (SPI-3)')}
                  </div>
                  {bestSpi3Classifier ? (
                    <>
                      <div className="flex items-baseline justify-between font-mono tabular-nums">
                        <span className="text-2xl font-semibold text-slate-900">
                          F1 {bestSpi3Classifier.testMetrics.f1Score.toFixed(3)}
                        </span>
                        <span className="text-xs font-semibold text-emerald-800">
                          Brier {bestSpi3Classifier.testMetrics.brierScore.toFixed(3)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {txModelName(language, bestSpi3Classifier.modelName)} · Recall{' '}
                        {bestSpi3Classifier.testMetrics.recall.toFixed(2)}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">
                      {bi(language, 'SPI-3 classifier metrics unavailable.', 'የSPI-3 ምደባ አይገኝም')}
                    </p>
                  )}
                </div>
              </div>

              {/* Primary Visualization: Predicted vs Observed Out-of-Sample Chart */}
              {series.length > 2 && (
                <section className="border border-slate-200 rounded-md bg-white p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        {bi(
                          language,
                          `Predicted vs. Observed Monthly Rainfall (${series.length} Test Months)`,
                          `በሙከራ ወቅት የተተነበየ እና የተመዘገበ ወርሃዊ ዝናብ (${series.length} የሙከራ ወራት)`
                        )}
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {bi(
                          language,
                          'Each test month was predicted strictly prior to observation using past records only.',
                          'እያንዳንዱ ወር ከመድረሱ በፊት በታሪካዊ መረጃ ብቻ የተተነበየ።'
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 bg-slate-300 inline-block rounded-xs" />
                        {bi(language, 'Observed (mm)', 'የተመዘገበ (ሚሜ)')}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3.5 h-0.5 border-t border-dashed border-slate-500 inline-block" />
                        {bi(language, 'Climatology', 'ታሪካዊ አማካይ')}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3.5 h-0.5 bg-emerald-600 inline-block" />
                        {bi(language, 'Ridge Linear', 'Ridge ሊኒየር')}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3.5 h-0.5 bg-emerald-950 inline-block" />
                        GBDT
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${chartW} ${chartH}`}
                      className="w-full h-auto min-w-[500px]"
                      role="img"
                      aria-label={bi(
                        language,
                        'Out-of-sample predicted vs observed monthly rainfall',
                        'በሙከራ ወቅት የተተነበየ እና የተመዘገበ ወርሃዊ ዝናብ'
                      )}
                    >
                      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                        const y = pT + iH * (1 - frac);
                        const tick = Math.round(maxY * frac);
                        return (
                          <g key={frac}>
                            <line x1={pL} y1={y} x2={chartW - pR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                            <text x={pL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="#64748b" fontFamily="monospace">
                              {tick}
                            </text>
                          </g>
                        );
                      })}
                      <text x={8} y={13} fontSize="9.5" fill="#475569">{mmUnit}</text>

                      {series.map((pt, idx) => {
                        const slotW = iW / series.length;
                        const barW = Math.max(8, slotW * 0.45);
                        const x = pL + idx * slotW + (slotW - barW) / 2;
                        const barH = (pt.observedMm / maxY) * iH;
                        const showLabel = idx % Math.max(2, Math.floor(series.length / 8)) === 0;
                        return (
                          <g key={pt.periodLabel}>
                            <rect
                              x={x}
                              y={pT + iH - barH}
                              width={barW}
                              height={Math.max(1.5, barH)}
                              rx="1.5"
                              fill="#94a3b8"
                              opacity="0.35"
                            />
                            {showLabel && (
                              <text
                                x={x + barW / 2}
                                y={chartH - 12}
                                textAnchor="middle"
                                fontSize="8.5"
                                fill="#64748b"
                              >
                                {txMonthLabel(language, pt.periodLabel)}
                              </text>
                            )}
                          </g>
                        );
                      })}

                      {[
                        { key: 'climatologyMm' as const, color: '#64748b', dash: '3 3' },
                        { key: 'linearMm' as const, color: '#16a34a', dash: undefined },
                        { key: 'gbdtMm' as const, color: '#064e3b', dash: undefined },
                      ].map((line) => (
                        <polyline
                          key={line.key}
                          fill="none"
                          stroke={line.color}
                          strokeWidth="1.85"
                          strokeDasharray={line.dash}
                          points={series
                            .map((pt, idx) => {
                              const slotW = iW / series.length;
                              const x = pL + idx * slotW + slotW / 2;
                              const y = pT + iH * (1 - pt[line.key] / maxY);
                              return `${x.toFixed(1)},${y.toFixed(1)}`;
                            })
                            .join(' ')}
                        />
                      ))}
                    </svg>
                  </div>
                </section>
              )}

              {/* Expandable Detailed Evaluations */}
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <ExpandableSection
                  language={language}
                  title={bi(
                    language,
                    'Full Rainfall Model Comparison (Train vs. Test)',
                    'ሙሉ የዝናብ ሞዴሎች ንጽጽር (ስልጠና እና የሙከራ ውጤት)'
                  )}
                  summary={
                    language === 'am'
                      ? `${val.rainfallModels.length} ሞዴሎች · MAE፣ RMSE፣ R²፣ ትስስር (r)፣ Brier እና ከአማካይ ብልጫ`
                      : `${val.rainfallModels.length} models · MAE, RMSE, R², Correlation (r), Brier, and Skill Score`
                  }
                >
                  <div className="overflow-x-auto pt-2">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3 font-medium">{bi(language, 'Model', 'ሞዴል')}</th>
                          <th className="py-2 px-2 font-medium">{bi(language, 'Horizon', 'ጊዜ')}</th>
                          <th className="py-2 px-2 font-medium text-right">
                            {bi(language, 'Train RMSE', 'የስልጠና RMSE')}
                          </th>
                          <th className="py-2 px-2 font-medium text-right">
                            {bi(language, 'Test MAE', 'የሙከራ MAE')}
                          </th>
                          <th className="py-2 px-2 font-medium text-right">
                            {bi(language, 'Test RMSE', 'የሙከራ RMSE')}
                          </th>
                          <th className="py-2 px-2 font-medium text-right">
                            {bi(language, 'Test R²', 'የሙከራ R²')}
                          </th>
                          <th className="py-2 px-2 font-medium text-right">
                            {bi(language, 'Corr (r)', 'ትስስር (r)')}
                          </th>
                          <th className="py-2 px-2 font-medium text-right">Brier</th>
                          <th className="py-2 pl-2 font-medium text-right">
                            {bi(language, 'Skill vs. Mean', 'ከአማካይ ብልጫ')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {val.rainfallModels.map((row) => (
                          <tr key={row.modelId} className="hover:bg-slate-50">
                            <td className="py-2 pr-3 font-sans">
                              <div className="font-medium text-slate-900">
                                {txModelName(language, row.modelName)}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {txModelName(language, row.category)}
                              </div>
                            </td>
                            <td className="py-2 px-2 font-sans text-slate-600">
                              {txModelName(language, row.horizonLabel)}
                            </td>
                            <td className="py-2 px-2 text-right text-slate-500">
                              {row.trainMetrics.rmseMm} {mmUnit}
                            </td>
                            <td className="py-2 px-2 text-right text-slate-800">
                              {row.testMetrics.maeMm} {mmUnit}
                            </td>
                            <td className="py-2 px-2 text-right font-semibold text-slate-900">
                              {row.testMetrics.rmseMm} {mmUnit}
                            </td>
                            <td className="py-2 px-2 text-right text-slate-700">
                              {row.testMetrics.rSquared.toFixed(3)}
                            </td>
                            <td className="py-2 px-2 text-right text-slate-700">
                              {row.testMetrics.correlation.toFixed(3)}
                            </td>
                            <td className="py-2 px-2 text-right text-slate-700">
                              {row.testMetrics.brierScore !== null
                                ? row.testMetrics.brierScore.toFixed(3)
                                : '—'}
                            </td>
                            <td className="py-2 pl-2 text-right font-semibold">
                              <span
                                className={
                                  row.improvesOverClimatology ? 'text-emerald-700' : 'text-slate-600'
                                }
                              >
                                {row.testMetrics.skillScoreVsClimatology > 0
                                  ? `+${row.testMetrics.skillScoreVsClimatology.toFixed(3)}`
                                  : row.testMetrics.skillScoreVsClimatology.toFixed(3)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </ExpandableSection>

                <ExpandableSection
                  language={language}
                  title={bi(
                    language,
                    'Drought Classifiers & Confusion Matrices (SPI-1, SPI-3, SPI-6, SPI-12)',
                    'የድርቅ መለያ ሞዴሎች እና የትክክለኛነት ሰንጠረዥ (SPI-1፣ SPI-3፣ SPI-6፣ SPI-12)'
                  )}
                  summary={bi(
                    language,
                    'Precision, Recall, F1, Brier Score, and TP/FP/TN/FN across out-of-sample test months',
                    'Precision፣ Recall፣ F1፣ Brier Score እና TP/FP/TN/FN በሙከራ ወራት'
                  )}
                >
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">
                        {bi(
                          language,
                          'Out-of-sample drought event detection (SPI ≤ −1.0)',
                          'የድርቅ ክስተት መለያ ሙከራ (SPI ≤ −1.0)'
                        )}
                      </span>
                      <div className="inline-flex items-center border border-slate-200 rounded p-0.5">
                        {(['SPI-1', 'SPI-3', 'SPI-6', 'SPI-12'] as const).map((ts) => (
                          <button
                            key={ts}
                            type="button"
                            onClick={() => setSelectedTimescale(ts)}
                            className={`px-2.5 py-1 text-xs rounded ${
                              selectedTimescale === ts
                                ? 'bg-emerald-800 text-white font-medium'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {ts}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="py-2 pr-3 font-medium">
                              {bi(language, 'Classifier', 'መለያ ሞዴል')}
                            </th>
                            <th className="py-2 px-2 font-medium text-right">Precision</th>
                            <th className="py-2 px-2 font-medium text-right">Recall</th>
                            <th className="py-2 px-2 font-medium text-right">
                              {bi(language, 'Test F1', 'የሙከራ F1')}
                            </th>
                            <th className="py-2 px-2 font-medium text-right">Brier</th>
                            <th className="py-2 px-2 font-medium text-right">TP / FP / TN / FN</th>
                            <th className="py-2 pl-2 font-medium text-right">
                              {bi(language, 'Train F1', 'የስልጠና F1')}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {filteredDroughtRows.map((row) => (
                            <tr key={`${row.timescale}-${row.modelName}`} className="hover:bg-slate-50">
                              <td className="py-2 pr-3 font-sans font-medium text-slate-900">
                                {txModelName(language, row.modelName)}
                              </td>
                              <td className="py-2 px-2 text-right">{row.testMetrics.precision.toFixed(3)}</td>
                              <td className="py-2 px-2 text-right">{row.testMetrics.recall.toFixed(3)}</td>
                              <td className="py-2 px-2 text-right font-semibold text-emerald-700">
                                {row.testMetrics.f1Score.toFixed(3)}
                              </td>
                              <td className="py-2 px-2 text-right">{row.testMetrics.brierScore.toFixed(3)}</td>
                              <td className="py-2 px-2 text-right text-slate-700">
                                {row.testMetrics.confusionMatrix.tp} / {row.testMetrics.confusionMatrix.fp} /{' '}
                                {row.testMetrics.confusionMatrix.tn} / {row.testMetrics.confusionMatrix.fn}
                              </td>
                              <td className="py-2 pl-2 text-right text-slate-500">
                                {row.trainMetrics.f1Score.toFixed(3)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </ExpandableSection>

                <ExpandableSection
                  language={language}
                  title={bi(
                    language,
                    'Operational NWP & 4-Station Ethiopia Benchmark',
                    'ኦፕሬሽናል NWP እና የኢትዮጵያ 4-ጣቢያዎች ንጽጽር'
                  )}
                  summary={bi(
                    language,
                    'ECMWF IFS 0.25° daily archive and cross-zone highland-to-lowland RMSE comparison',
                    'የECMWF IFS 0.25° ዕለታዊ ማህደር እና ከደጋ እስከ ቆላ የጣቢያዎች RMSE'
                  )}
                >
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 text-xs">
                    <div className="space-y-2">
                      <h3 className="font-semibold text-slate-900">
                        {bi(language, 'Operational NWP Forecast Archive', 'ኦፕሬሽናል NWP ትንበያ ማህደር')}
                      </h3>
                      {val.nwpVerification.available && val.nwpVerification.metrics ? (
                        <div className="space-y-2">
                          <p className="text-slate-600">
                            {txProviderLabel(language, val.nwpVerification.provider)} —{' '}
                            {val.nwpVerification.evaluatedDays}{' '}
                            {bi(language, 'paired daily runs', 'ዕለታዊ ጥንዶች')} (
                            {txMonthLabel(language, val.nwpVerification.periodLabel)}).
                          </p>
                          <div className="grid grid-cols-4 gap-2 font-mono tabular-nums border border-slate-200 rounded p-3">
                            <div>
                              <span className="text-[10px] text-slate-500 block">MAE</span>
                              <span className="font-semibold text-slate-900">
                                {val.nwpVerification.metrics.maeMm} {mmUnit}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 block">RMSE</span>
                              <span className="font-semibold text-slate-900">
                                {val.nwpVerification.metrics.rmseMm} {mmUnit}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 block">
                                {bi(language, 'Corr', 'ትስስር')}
                              </span>
                              <span className="font-semibold text-slate-900">
                                {val.nwpVerification.metrics.correlation.toFixed(3)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 block">Brier</span>
                              <span className="font-semibold text-slate-900">
                                {val.nwpVerification.metrics.brierScore?.toFixed(3) ?? '—'}
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-600">
                          {val.nwpVerification.unavailableReason
                            ? txDynamicSummary(language, val.nwpVerification.unavailableReason)
                            : bi(language, 'NWP verification unavailable.', 'የNWP ማረጋገጫ አይገኝም።')}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h3 className="font-semibold text-slate-900">
                        {bi(language, 'Multi-Station Ethiopia Benchmark', 'የኢትዮጵያ የበርካታ ጣቢያዎች ንጽጽር')}
                      </h3>
                      {data?.spatialAggregation && (
                        <p className="text-slate-600">
                          {bi(language, '4-station mean (3-month):', 'የ4-ጣቢያ አማካይ (3-ወር):')}{' '}
                          {data.spatialAggregation.meanMm ?? '—'} {mmUnit} ·{' '}
                          {bi(language, 'Spread:', 'ልዩነት:')}{' '}
                          {data.spatialAggregation.minMm ?? '—'}–{data.spatialAggregation.maxMm ?? '—'}{' '}
                          {mmUnit}. {txDynamicSummary(language, data.spatialAggregation.representativenessWarning)}
                        </p>
                      )}
                      {data?.geographicPerformance && data.geographicPerformance.length > 0 && (
                        <table className="w-full text-left text-[11px] border-collapse font-mono tabular-nums">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500 font-sans">
                              <th className="py-1.5 pr-2 font-medium">{bi(language, 'Station', 'ጣቢያ')}</th>
                              <th className="py-1.5 px-2 text-right font-medium">
                                {bi(language, 'Elev', 'ከፍታ')}
                              </th>
                              <th className="py-1.5 px-2 text-right font-medium">
                                {bi(language, 'Clim RMSE', 'አማካይ RMSE')}
                              </th>
                              <th className="py-1.5 px-2 text-right font-medium">Ridge RMSE</th>
                              <th className="py-1.5 pl-2 text-right font-medium">
                                {bi(language, 'Skill', 'ብቃት')}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.geographicPerformance.map((g) => (
                              <tr key={g.station}>
                                <td className="py-1.5 pr-2 font-sans text-slate-900">
                                  {txPlaceName(language, g.station, boundaries)}
                                </td>
                                <td className="py-1.5 px-2 text-right text-slate-600">
                                  {g.elevationM}
                                  {bi(language, 'm', 'ሜ')}
                                </td>
                                <td className="py-1.5 px-2 text-right text-slate-600">
                                  {g.climatologyTestRmseMm ?? '—'}
                                </td>
                                <td className="py-1.5 px-2 text-right font-semibold text-slate-900">
                                  {g.ridgeTestRmseMm ?? '—'}
                                </td>
                                <td className="py-1.5 pl-2 text-right">
                                  <span
                                    className={(g.ridgeTestSkill ?? 0) > 0 ? 'text-emerald-700' : 'text-slate-600'}
                                  >
                                    {g.ridgeTestSkill !== null ? g.ridgeTestSkill.toFixed(3) : '—'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                </ExpandableSection>

                <ExpandableSection
                  language={language}
                  title={bi(
                    language,
                    'Validation Protocol, Rules & Scientific Limitations',
                    'የማረጋገጫ ዘዴ፣ ደንቦች እና ሳይንሳዊ ገደቦች'
                  )}
                  summary={bi(
                    language,
                    'Chronological split protocol, record length gates, and error interpretation',
                    'በጊዜ ቅደም ተከተል የተለየ ሙከራ፣ የታሪክ ገደብ እና የስህተት ትርጓሜ'
                  )}
                >
                  <div className="space-y-3 pt-2">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {txDynamicSummary(language, val.leakageGuaranteeNote)}
                    </p>
                    <PredictionExplanationPanel
                      language={language}
                      whatPredicted={bi(
                        language,
                        '1-month and 3-month rainfall error metrics, daily operational NWP forecast verification, and drought classification accuracy (SPI ≤ −1.0).',
                        'የ1-ወር/3-ወር የዝናብ መጠን ስህተት፣ የዕለታዊ NWP ትክክለኛነት እና የድርቅ መለያ (SPI ≤ −1.0) ውጤቶች።'
                      )}
                      supportingData={bi(
                        language,
                        'Copernicus ERA5-Land daily water balance (2001–present), NASA POWER PRECTOTCORR monthly series (1995–present), and Open-Meteo NWP archive.',
                        'Copernicus ERA5-Land ዕለታዊ የውሃ ሚዛን (2001–አሁን)፣ NASA POWER PRECTOTCORR ወርሃዊ መረጃ (1995–አሁን) እና Open-Meteo NWP ማህደር።'
                      )}
                      scientificMethod={bi(
                        language,
                        'Strict chronological train/test split (initial 60% training, final 40% rolling 12-month walk-forward out-of-sample evaluation).',
                        'ጥብቅ የጊዜ ቅደም ተከተል ክፍፍል (የመጀመሪያ 60% ስልጠና፣ የመጨረሻ 40% በየ12 ወሩ እየታደሰ የሚፈተሽ የሙከራ ወቅት)።'
                      )}
                      forecastPeriod={
                        language === 'am'
                          ? `${txMonthLabel('am', val.trainingWindow)} (ስልጠና) → ${txMonthLabel('am', val.testWindow)} (የሙከራ ወቅት)`
                          : `${val.trainingWindow} (Train) → ${val.testWindow} (Test)`
                      }
                      uncertaintyNote={bi(
                        language,
                        'Metrics report genuine out-of-sample forecast errors; localized convective storms across Ethiopian highlands show higher sub-grid variance than monthly totals.',
                        'የቀረቡት ውጤቶች ትክክለኛ የሙከራ ወቅት ስህተቶች ናቸው፤ በኢትዮጵያ ደጋ አካባቢዎች አካባቢያዊ ዝናብ ከወርሃዊ ድምር ይልቅ ከፍተኛ ልዩነት አለው።'
                      )}
                      lastUpdated={`${(data?.retrievedAt ?? new Date().toISOString()).slice(0, 19).replace('T', ' ')} UTC`}
                      independentPerformance={bi(
                        language,
                        `All MAE, RMSE, R², F1, and Brier scores are measured strictly on the held-out test window (${val.testWindow}).`,
                        `ሁሉም MAE፣ RMSE፣ R²፣ F1 እና Brier Score ውጤቶች በ(${txMonthLabel('am', val.testWindow)}) ሙከራ ወቅት ብቻ የተሰሉ ናቸው።`
                      )}
                    />
                  </div>
                </ExpandableSection>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
