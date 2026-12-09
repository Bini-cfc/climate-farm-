import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  amDayRangeLabel,
  amDroughtStatus,
  amDynamicSummary,
  amHorizonLabel,
  amMonthLabel,
  amProviderLabel,
  amTendencyLabel,
} from '../lib/amharicText';
import type { DatasetQualityReport } from '../lib/dataQuality';
import type {
  SeasonalOutlookSummary,
  ValidatedRainfallForecast,
} from '../lib/rainfallForecast';
import { CoordinatedLocationFetcher } from '../lib/requestScheduler';
import { CompactLocationBar } from './CompactLocationBar';
import { ExpandableSection } from './ExpandableSection';
import { PredictionExplanationPanel } from './PredictionExplanationPanel';
import type {
  SharedLocationState,
  SpatialBoundaryOption,
  VerifiedLocationInfo,
} from './SharedLocationBar';

type ForecastStatusState = 'success' | 'cached' | 'rate_limited' | 'service_unavailable';

interface RainfallApiResponse {
  unavailable: boolean;
  cached?: boolean;
  statusState?: ForecastStatusState;
  cachedAt?: string | null;
  retainedPreviousValid?: boolean;
  retryAfterSeconds?: number | null;
  statusMessage?: string;
  coordinates?: { lat: number; lon: number };
  location?: VerifiedLocationInfo | null;
  forecast?: ValidatedRainfallForecast;
  seasonalOutlook?: SeasonalOutlookSummary;
  dataQuality?: DatasetQualityReport[];
  error?: string;
  retrievedAt?: string;
}

interface RainfallForecastViewProps {
  location: SharedLocationState;
  onChangeLocation: (next: SharedLocationState) => void;
  boundaries: SpatialBoundaryOption[];
}

const rainfallClientScheduler = new CoordinatedLocationFetcher<RainfallApiResponse>({
  ttlMs: 10 * 60 * 1000,
  debounceMs: 380,
});

export function RainfallForecastView({
  location,
  onChangeLocation,
  boundaries,
}: RainfallForecastViewProps) {
  const [data, setData] = useState<RainfallApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorState, setErrorState] = useState<{
    state: 'rate_limited' | 'service_unavailable';
    message: string;
  } | null>(null);
  const [hourlyRange, setHourlyRange] = useState<24 | 48 | 120>(48);
  const [dailyWindow, setDailyWindow] = useState<'7d' | '14d'>('14d');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);
  const hasMountedRef = useRef(false);

  const loadForecast = useCallback(
    (lat: number, lon: number, opts?: { forceRefresh?: boolean; immediate?: boolean }) => {
      rainfallClientScheduler.scheduleFetch({
        lat,
        lon,
        forceRefresh: opts?.forceRefresh ?? false,
        immediate: opts?.immediate ?? false,
        fetcher: async (targetLat, targetLon, signal, force) => {
          const res = await fetch(
            `/api/rainfall/forecast?lat=${targetLat}&lon=${targetLon}${force ? '&refresh=1' : ''}`,
            { signal }
          );
          const json = (await res.json()) as RainfallApiResponse;
          if (!res.ok || json.unavailable || !json.forecast) {
            const err = new Error(
              json.error || `Open-Meteo የዝናብ ትንበያ HTTP ${res.status}`
            ) as Error & { statusCode?: number; statusState?: ForecastStatusState };
            err.statusCode = res.status;
            err.statusState =
              json.statusState ?? (res.status === 429 ? 'rate_limited' : 'service_unavailable');
            throw err;
          }
          return { okToCache: true, data: json };
        },
        onCacheHit: (cachedData) => {
          setLoading(false);
          setErrorState(null);
          setData({
            ...cachedData,
            cached: true,
            statusState: 'cached',
            statusMessage: 'ቀደም ሲል የተገኘ ትክክለኛ የዝናብ ትንበያ እየታየ ነው።',
          });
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
        onError: (err, previousValid) => {
          setLoading(false);
          const typedErr = err as Error & {
            statusCode?: number;
            statusState?: ForecastStatusState;
          };
          const errState: 'rate_limited' | 'service_unavailable' =
            typedErr.statusState === 'rate_limited' || typedErr.statusCode === 429
              ? 'rate_limited'
              : 'service_unavailable';
          const msg =
            typedErr instanceof Error
              ? typedErr.message
              : 'የዝናብ ትንበያውን ማግኘት አልተቻለም።';

          if (previousValid) {
            setErrorState(null);
            setData({
              ...previousValid,
              cached: true,
              statusState: 'cached',
              retainedPreviousValid: true,
              statusMessage: `ቀጥታ ማደስ ${errState === 'rate_limited' ? 'ተገድቧል' : 'አልተሳካም'}፤ ቀደም ሲል የተገኘው ትክክለኛ ትንበያ እየታየ ነው።`,
            });
            return;
          }

          setErrorState({ state: errState, message: msg });
          setData(null);
        },
      });
    },
    []
  );

  useEffect(() => {
    const isInitial = !hasMountedRef.current;
    hasMountedRef.current = true;
    loadForecast(location.lat, location.lon, { immediate: isInitial });
    return () => {
      rainfallClientScheduler.cancelPending();
    };
  }, [location.lat, location.lon, loadForecast]);

  const forecast = data?.forecast;
  const seasonal = data?.seasonalOutlook;
  const visibleHours = forecast ? forecast.hourlyForecast120h.slice(0, hourlyRange) : [];

  const fullDailySeries = forecast?.dailySeries ?? [];
  const dailySeries =
    dailyWindow === '7d'
      ? fullDailySeries.slice(Math.max(0, fullDailySeries.length - 14), fullDailySeries.length)
      : fullDailySeries;

  const shortTermWindow = forecast?.horizonWindows.find((w) => w.id === '1_3d') ?? null;
  const fiveDayTimeline = forecast ? forecast.forecastDaily5Day.slice(0, 5) : [];

  const maxDailyMm = Math.max(
    10,
    ...dailySeries.map((d) =>
      Math.max(
        d.precipitationSumMm ?? 0,
        d.ecmwfPrecipitationSumMm ?? 0,
        d.historicalSeasonalMeanMm ?? 0
      )
    )
  );
  const dailyChartW = 760;
  const dailyChartH = 210;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 38;
  const innerW = dailyChartW - padL - padR;
  const innerH = dailyChartH - padT - padB;

  const hourlyChartW = 720;
  const hourlyChartH = 200;
  const hPadL = 40;
  const hPadR = 40;
  const hPadT = 18;
  const hPadB = 34;
  const hInnerW = hourlyChartW - hPadL - hPadR;
  const hInnerH = hourlyChartH - hPadT - hPadB;
  const maxHourlyMm = Math.max(2, ...visibleHours.map((h) => h.precipitationMm ?? 0));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">የዝናብ ትንበያ</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            የሚጠበቅ ዝናብ (ሚሜ)፣ የዝናብ እድል (%) እና ከታሪካዊ መደበኛው ጋር ያለው ልዩነት።
          </p>
        </div>
        {forecast && (
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            ተሻሽሏል {forecast.retrievedAt.slice(0, 16).replace('T', ' ')} UTC · {amProviderLabel(forecast.provider)}
          </span>
        )}
      </div>

      <CompactLocationBar
        location={location}
        onChangeLocation={onChangeLocation}
        verifiedLocation={data?.location ?? null}
        boundaries={boundaries}
        loading={loading}
        onRefresh={() => loadForecast(location.lat, location.lon, { forceRefresh: true, immediate: true })}
      />

      {!loading && data?.retainedPreviousValid && data.statusMessage && (
        <div
          role="status"
          className="border border-amber-200 bg-amber-50/50 text-amber-900 rounded-md px-4 py-2 text-xs"
        >
          <span className="font-medium">የተቀመጠ ትንበያ:</span> {amDynamicSummary(data.statusMessage)}
        </div>
      )}

      {loading && (
        <div className="border border-slate-200 rounded-md p-6 space-y-4 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="h-16 bg-slate-100 rounded" />
            <div className="h-16 bg-slate-100 rounded" />
            <div className="h-16 bg-slate-100 rounded" />
          </div>
          <div className="h-60 bg-slate-100 rounded" />
        </div>
      )}

      {!loading && errorState && (
        <div
          role="alert"
          className={`border rounded-md p-5 flex flex-wrap items-center justify-between gap-4 ${
            errorState.state === 'rate_limited'
              ? 'border-amber-300 bg-amber-50/30'
              : 'border-red-200 bg-red-50/30'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                errorState.state === 'rate_limited' ? 'text-amber-700' : 'text-red-700'
              }`}
            />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {errorState.state === 'rate_limited'
                  ? 'ጥያቄ በጊዜያዊነት ተገድቧል: Open-Meteo'
                  : 'የዝናብ ትንበያ አይገኝም'}
              </h2>
              <p className="text-xs text-slate-600 mt-1">{amDynamicSummary(errorState.message)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadForecast(location.lat, location.lon, { forceRefresh: true, immediate: true })}
            className="px-3.5 py-1.5 rounded bg-emerald-800 text-white text-xs font-medium hover:bg-emerald-900"
          >
            እንደገና ሞክር
          </button>
        </div>
      )}

      {!loading && forecast && (
        <>
          {forecast.missingDataWarnings.length > 0 && (
            <div className="border border-amber-200 bg-amber-50/40 rounded-md px-4 py-2 text-xs text-amber-900">
              የጎደለ መረጃ ማስታወቂያ: {forecast.missingDataWarnings.map((w) => amDynamicSummary(w)).join(' ')}
            </div>
          )}

          {/* 3 Primary Supporting Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-3 border border-slate-200 rounded-md divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-white">
            <div className="p-4 space-y-1">
              <div className="text-xs text-slate-500">ዛሬ የሚጠበቅ · እድል</div>
              <div className="flex items-baseline gap-3 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-slate-900">
                  {forecast.todayExpectedRainfallMm !== null
                    ? `${forecast.todayExpectedRainfallMm.toFixed(1)} ሚሜ`
                    : 'አይገኝም'}
                </span>
                <span className="text-sm font-medium text-emerald-800">
                  {forecast.todayProbabilityPct !== null
                    ? `${forecast.todayProbabilityPct}% እድል`
                    : 'አይገኝም'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                ዝናብ ብቻ: {forecast.todayRainOnlyMm !== null ? `${forecast.todayRainOnlyMm} ሚሜ` : 'አይገኝም'} · መጠን ≠ እድል
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-xs text-slate-500">የ5 ቀን የሚጠበቅ ድምር</div>
              <div className="flex items-baseline gap-3 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-slate-900">
                  {forecast.fiveDayExpectedTotalMm !== null
                    ? `${forecast.fiveDayExpectedTotalMm.toFixed(1)} ሚሜ`
                    : 'አይገኝም'}
                </span>
                <span className="text-sm font-medium text-emerald-800">
                  {forecast.fiveDayMaxProbabilityPct !== null
                    ? `ከፍተኛ ${forecast.fiveDayMaxProbabilityPct}%`
                    : ''}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                የ5 ቀን ድምር የአየር ትንበያ
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-xs text-slate-500">የ1–3 ቀን ልዩነት እና መደበኛ</div>
              <div className="flex items-baseline gap-3 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-slate-900">
                  {shortTermWindow?.uncertaintyMm !== null && shortTermWindow?.uncertaintyMm !== undefined
                    ? `±${shortTermWindow.uncertaintyMm.toFixed(1)} ሚሜ`
                    : '± አይገኝም'}
                </span>
                <span className="text-xs text-slate-600">
                  {shortTermWindow?.uncertaintyLevel
                    ? amDroughtStatus(shortTermWindow.uncertaintyLevel)
                    : 'የሞዴል ልዩነት'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                {shortTermWindow?.anomalyMm !== null && shortTermWindow?.anomalyMm !== undefined
                  ? `ከታሪካዊ መደበኛው ጋር: ${shortTermWindow.anomalyMm >= 0 ? '+' : ''}${shortTermWindow.anomalyMm.toFixed(1)} ሚሜ`
                  : 'ከታሪካዊ መደበኛ ጋር ንጽጽር'}
              </div>
            </div>
          </div>

          {/* Primary Large Rainfall Forecast Chart */}
          <section className="border border-slate-200 rounded-md bg-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  ዕለታዊ የዝናብ ትንበያ ከቅርብ ጊዜ መለኪያ እና ታሪካዊ መደበኛ ጋር
                </h2>
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 mt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-slate-400 inline-block rounded-xs" />
                    ያለፈው መለኪያ
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-emerald-700 inline-block rounded-xs" />
                    ትንበያ (ሚሜ)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-0.5 bg-slate-900 inline-block" />
                    ታሪካዊ መደበኛ
                  </span>
                  {forecast.ecmwfAvailable && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-0.5 border-t-2 border-dashed border-emerald-900 inline-block" />
                      ECMWF IFS 0.25°
                    </span>
                  )}
                </div>
              </div>

              <div className="inline-flex items-center border border-slate-200 rounded p-0.5">
                {(['7d', '14d'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setDailyWindow(w)}
                    className={`px-2.5 py-1 text-xs rounded ${
                      dailyWindow === w
                        ? 'bg-emerald-800 text-white font-medium'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {w === '7d' ? 'አጭር' : 'ሙሉ ጊዜ'}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <svg
                viewBox={`0 0 ${dailyChartW} ${dailyChartH}`}
                className="w-full h-auto min-w-[500px]"
                role="img"
                aria-label="ዕለታዊ የዝናብ ትንበያ እና ታሪካዊ መደበኛ ግራፍ"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = padT + innerH * (1 - frac);
                  const tickVal = Math.round(maxDailyMm * frac * 10) / 10;
                  return (
                    <g key={frac}>
                      <line x1={padL} y1={y} x2={dailyChartW - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                      <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#64748b" fontFamily="monospace">
                        {tickVal}
                      </text>
                    </g>
                  );
                })}
                <text x={8} y={12} fontSize="10" fill="#475569">ሚሜ</text>

                {dailySeries.map((day, idx) => {
                  const slotW = innerW / Math.max(1, dailySeries.length);
                  const barW = Math.max(8, slotW * 0.6);
                  const x = padL + idx * slotW + (slotW - barW) / 2;
                  const val = day.precipitationSumMm ?? 0;
                  const barH = (val / maxDailyMm) * innerH;
                  const y = padT + innerH - barH;
                  const isToday = day.date === forecast.todayDate;
                  const showDateTick = dailySeries.length <= 15 || idx % 2 === 0 || isToday;

                  return (
                    <g
                      key={day.date}
                      onMouseEnter={() => setHoveredDayIdx(idx)}
                      onMouseLeave={() => setHoveredDayIdx(null)}
                      className="cursor-pointer"
                    >
                      {isToday && (
                        <line
                          x1={padL + idx * slotW}
                          y1={padT}
                          x2={padL + idx * slotW}
                          y2={padT + innerH}
                          stroke="#0f172a"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                      )}
                      <rect
                        x={x}
                        y={day.precipitationSumMm === null ? padT + innerH - 2 : y}
                        width={barW}
                        height={day.precipitationSumMm === null ? 2 : Math.max(2, barH)}
                        rx="1.5"
                        fill={day.isForecast ? '#15803d' : '#94a3b8'}
                        opacity={hoveredDayIdx === idx ? 1 : 0.88}
                      />
                      {showDateTick && (
                        <text
                          x={x + barW / 2}
                          y={dailyChartH - 16}
                          textAnchor="middle"
                          fontSize="9"
                          fill={isToday ? '#0f172a' : '#64748b'}
                          fontWeight={isToday ? '700' : '400'}
                          fontFamily="monospace"
                        >
                          {day.date.slice(5)}
                        </text>
                      )}
                      {isToday && (
                        <text
                          x={x + barW / 2}
                          y={dailyChartH - 4}
                          textAnchor="middle"
                          fontSize="8.5"
                          fill="#15803d"
                          fontWeight="600"
                        >
                          ዛሬ
                        </text>
                      )}
                    </g>
                  );
                })}

                {dailySeries.some((d) => d.historicalSeasonalMeanMm !== null) && (
                  <polyline
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="1.75"
                    points={dailySeries
                      .map((day, idx) => {
                        const slotW = innerW / Math.max(1, dailySeries.length);
                        const x = padL + idx * slotW + slotW / 2;
                        const val = day.historicalSeasonalMeanMm ?? 0;
                        const y = padT + innerH - (val / maxDailyMm) * innerH;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />
                )}

                {forecast.ecmwfAvailable && (
                  <polyline
                    fill="none"
                    stroke="#064e3b"
                    strokeWidth="1.5"
                    strokeDasharray="4 2"
                    points={dailySeries
                      .map((day, idx) => {
                        const slotW = innerW / Math.max(1, dailySeries.length);
                        const x = padL + idx * slotW + slotW / 2;
                        const val = day.ecmwfPrecipitationSumMm ?? day.precipitationSumMm ?? 0;
                        const y = padT + innerH - (val / maxDailyMm) * innerH;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />
                )}
              </svg>
            </div>

            <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap justify-between gap-2 font-mono tabular-nums">
              {hoveredDayIdx !== null && dailySeries[hoveredDayIdx] ? (
                <>
                  <span>
                    {dailySeries[hoveredDayIdx].date} (
                    {dailySeries[hoveredDayIdx].isForecast ? 'ትንበያ' : 'ያለፈው መለኪያ'})
                  </span>
                  <span>
                    የሚጠበቅ: {dailySeries[hoveredDayIdx].precipitationSumMm ?? 'አይገኝም'} ሚሜ · እድል:{' '}
                    {dailySeries[hoveredDayIdx].precipitationProbabilityMaxPct !== null
                      ? `${dailySeries[hoveredDayIdx].precipitationProbabilityMaxPct}%`
                      : 'አይገኝም'}{' '}
                    · መደበኛ: {dailySeries[hoveredDayIdx].historicalSeasonalMeanMm ?? 'አይገኝም'} ሚሜ
                  </span>
                </>
              ) : (
                <span className="font-sans text-slate-500">
                  ዕለታዊ የሚጠበቅ ዝናብ (ሚሜ)፣ እድል (%) እና ታሪካዊ መደበኛን ለማየት ጠቋሚውን በቀናቱ ላይ ያሳርፉ።
                </span>
              )}
            </div>
          </section>

          {/* Simple 5-Day Forecast Timeline */}
          {fiveDayTimeline.length > 0 && (
            <section className="border border-slate-200 rounded-md bg-white overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">የ5 ቀን የዝናብ ትንበያ</span>
                <span className="text-slate-500">ዕለታዊ ድምር (ሚሜ) እና እድል (%)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                {fiveDayTimeline.map((day) => {
                  const isToday = day.date === forecast.todayDate;
                  return (
                    <div key={day.date} className="p-3.5 space-y-1">
                      <div className="text-xs font-medium text-slate-900">
                        {isToday ? 'ዛሬ' : day.date.slice(5)}
                      </div>
                      <div className="text-lg font-semibold font-mono tabular-nums text-emerald-800">
                        {day.precipitationSumMm !== null ? `${day.precipitationSumMm.toFixed(1)} ሚሜ` : 'አይገኝም'}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-600">
                        {day.precipitationProbabilityMaxPct !== null
                          ? `${day.precipitationProbabilityMaxPct}% እድል`
                          : 'እድል አይገኝም'}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
                        {day.tempMinC !== null && day.tempMaxC !== null
                          ? `${day.tempMinC}° / ${day.tempMaxC}°C`
                          : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Expandable Secondary Details */}
          <div className="border border-slate-200 rounded-md overflow-hidden">
            <ExpandableSection
              title="በሰዓት የተከፋፈለ የዝናብ ትንበያ እና እድል"
              summary={`ቀጣይ ${hourlyRange === 120 ? '5 ቀናት' : `${hourlyRange} ሰዓታት`} · የሰዓት መጠን (ሚሜ/ሰ) እና እድል (%)`}
            >
              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">
                    አረንጓዴ አሞሌዎች የዝናብ መጠንን (ሚሜ/ሰ)፤ የተቆራረጠው መስመር የዝናብ እድልን (%) ያሳያሉ።
                  </span>
                  <div className="inline-flex items-center border border-slate-200 rounded p-0.5">
                    {([24, 48, 120] as const).map((hrs) => (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => setHourlyRange(hrs)}
                        className={`px-2.5 py-1 text-xs rounded ${
                          hourlyRange === hrs
                            ? 'bg-emerald-800 text-white font-medium'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {hrs === 120 ? '5 ቀናት' : `${hrs}ሰ`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${hourlyChartW} ${hourlyChartH}`}
                    className="w-full h-auto min-w-[460px]"
                    role="img"
                    aria-label="በሰዓት የተከፋፈለ የዝናብ መጠን እና እድል"
                  >
                    {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                      const y = hPadT + hInnerH * (1 - frac);
                      const mmTick = Math.round(maxHourlyMm * frac * 10) / 10;
                      const pctTick = Math.round(100 * frac);
                      return (
                        <g key={frac}>
                          <line x1={hPadL} y1={y} x2={hourlyChartW - hPadR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                          <text x={hPadL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="#15803d" fontFamily="monospace">
                            {mmTick}
                          </text>
                          <text x={hourlyChartW - hPadR + 6} y={y + 3} textAnchor="start" fontSize="9.5" fill="#475569" fontFamily="monospace">
                            {pctTick}%
                          </text>
                        </g>
                      );
                    })}
                    <text x={8} y={12} fontSize="9.5" fill="#15803d">ሚሜ/ሰ</text>
                    <text x={hourlyChartW - 38} y={12} fontSize="9.5" fill="#475569">እድል%</text>

                    {visibleHours.map((hr, idx) => {
                      const slotW = hInnerW / Math.max(1, visibleHours.length);
                      const barW = Math.max(2, slotW * 0.75);
                      const x = hPadL + idx * slotW;
                      const mm = hr.precipitationMm ?? 0;
                      const barH = (mm / maxHourlyMm) * hInnerH;
                      const y = hPadT + hInnerH - barH;
                      const showTick = idx % Math.max(4, Math.floor(visibleHours.length / 6)) === 0;
                      return (
                        <g
                          key={hr.timeIso}
                          onMouseEnter={() => setHoveredHourIdx(idx)}
                          onMouseLeave={() => setHoveredHourIdx(null)}
                          className="cursor-pointer"
                        >
                          <rect x={x} y={hPadT} width={slotW} height={hInnerH} fill="transparent" />
                          {mm > 0 && (
                            <rect
                              x={x}
                              y={y}
                              width={barW}
                              height={Math.max(1.5, barH)}
                              fill="#15803d"
                              opacity={hoveredHourIdx === idx ? 1 : 0.8}
                            />
                          )}
                          {showTick && (
                            <text
                              x={x + barW / 2}
                              y={hourlyChartH - 12}
                              textAnchor="middle"
                              fontSize="9"
                              fill="#64748b"
                              fontFamily="monospace"
                            >
                              {hr.timeIso.slice(5, 10)} {hr.timeIso.slice(11, 13)}ሰ
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {visibleHours.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#334155"
                        strokeWidth="1.6"
                        strokeDasharray="4 2"
                        points={visibleHours
                          .map((hr, idx) => {
                            const slotW = hInnerW / visibleHours.length;
                            const x = hPadL + idx * slotW + slotW / 2;
                            const pct = hr.precipitationProbabilityPct ?? 0;
                            const y = hPadT + hInnerH * (1 - pct / 100);
                            return `${x.toFixed(1)},${y.toFixed(1)}`;
                          })
                          .join(' ')}
                      />
                    )}
                  </svg>
                </div>

                {hoveredHourIdx !== null && visibleHours[hoveredHourIdx] && (
                  <div className="text-xs font-mono tabular-nums text-slate-700 pt-1 border-t border-slate-100 flex flex-wrap justify-between gap-2">
                    <span>{visibleHours[hoveredHourIdx].timeIso.replace('T', ' ')}</span>
                    <span>
                      ዝናብ: {visibleHours[hoveredHourIdx].precipitationMm ?? 'አይገኝም'} ሚሜ · እድል:{' '}
                      {visibleHours[hoveredHourIdx].precipitationProbabilityPct ?? 'አይገኝም'}% ·{' '}
                      {visibleHours[hoveredHourIdx].temperature2mC ?? 'አይገኝም'}°C · እርጥበት{' '}
                      {visibleHours[hoveredHourIdx].relativeHumidity2mPct ?? 'አይገኝም'}%
                    </span>
                  </div>
                )}
              </div>
            </ExpandableSection>

            <ExpandableSection
              title="የ14 ቀን ሰንጠረዥ፣ የትንበያ ክፍሎች እና የ92 ቀን ወቅታዊ አዝማሚያ"
              summary="1–3 ቀን፣ 4–7 ቀን፣ 8–14 ቀን · የECMWF ንጽጽር · ወርሃዊ ስብስብ ትንበያ"
            >
              <div className="space-y-5 pt-2">
                {forecast.horizonWindows.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    {forecast.horizonWindows.map((win) => (
                      <div key={win.id} className="border border-slate-200 rounded p-3 space-y-1">
                        <div className="font-medium text-slate-900">{amHorizonLabel(win.label)}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {amDayRangeLabel(win.dayRangeLabel)}
                        </div>
                        <div className="text-base font-semibold font-mono tabular-nums text-slate-900 pt-1">
                          {win.expectedRainfallMm !== null ? `${win.expectedRainfallMm.toFixed(1)} ሚሜ` : 'አይገኝም'}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ± {win.uncertaintyMm !== null ? `${win.uncertaintyMm.toFixed(1)} ሚሜ` : 'አይገኝም'}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-600">
                          ECMWF: {win.ecmwfRainfallMm !== null ? `${win.ecmwfRainfallMm.toFixed(1)} ሚሜ` : 'አይገኝም'} · መደበኛ:{' '}
                          {win.historicalSeasonalMeanMm !== null ? `${win.historicalSeasonalMeanMm.toFixed(1)} ሚሜ` : 'አይገኝም'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {seasonal?.available && seasonal.months.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-900">
                        የ92 ቀን ወቅታዊ ወርሃዊ አዝማሚያ ({amMonthLabel(seasonal.forecastWindowLabel)})
                      </span>
                      <span className="text-slate-500">{amProviderLabel(seasonal.provider)}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      {seasonal.months.map((m) => (
                        <div key={m.monthKey} className="border border-slate-200 rounded p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-900">{amMonthLabel(m.label)}</span>
                            <span
                              className={
                                m.tendencyLabel.includes('Below')
                                  ? 'text-amber-700 font-medium'
                                  : m.tendencyLabel.includes('Above')
                                    ? 'text-emerald-700 font-medium'
                                    : 'text-slate-600'
                              }
                            >
                              {amTendencyLabel(m.tendencyLabel)}
                            </span>
                          </div>
                          <div className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                            {m.ensembleMeanMm !== null ? `${m.ensembleMeanMm} ሚሜ` : 'አይገኝም'}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            P10–P90: {m.ensembleP10Mm ?? '—'}–{m.ensembleP90Mm ?? '—'} ሚሜ ({m.ensembleMembersCount} አባላት)
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500">{amDynamicSummary(seasonal.limitationNote)}</p>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-medium">ቀን</th>
                        <th className="py-2 px-2 font-medium text-right">ትንበያ (ሚሜ)</th>
                        <th className="py-2 px-2 font-medium text-right">ECMWF IFS (ሚሜ)</th>
                        <th className="py-2 px-2 font-medium text-right">መደበኛ (ሚሜ)</th>
                        <th className="py-2 px-2 font-medium text-right">ልዩነት</th>
                        <th className="py-2 px-2 font-medium text-right">እድል (%)</th>
                        <th className="py-2 pl-2 font-medium text-right">ሙቀት (°C)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {forecast.forecastDaily14Day.map((row) => (
                        <tr key={row.date} className="hover:bg-slate-50">
                          <td className="py-2 pr-3 text-slate-900">
                            {row.date}
                            {row.date === forecast.todayDate ? ' (ዛሬ)' : ''}
                          </td>
                          <td className="py-2 px-2 text-right font-semibold text-emerald-800">
                            {row.precipitationSumMm !== null ? row.precipitationSumMm.toFixed(1) : '—'}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-700">
                            {row.ecmwfPrecipitationSumMm !== null ? row.ecmwfPrecipitationSumMm.toFixed(1) : '—'}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-500">
                            {row.historicalSeasonalMeanMm !== null ? row.historicalSeasonalMeanMm.toFixed(1) : '—'}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-700">
                            {row.anomalyMm !== null
                              ? `${row.anomalyMm >= 0 ? '+' : ''}${row.anomalyMm.toFixed(1)}`
                              : '—'}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-700">
                            {row.precipitationProbabilityMaxPct !== null
                              ? `${row.precipitationProbabilityMaxPct}%`
                              : '—'}
                          </td>
                          <td className="py-2 pl-2 text-right text-slate-600">
                            {row.tempMinC !== null && row.tempMaxC !== null
                              ? `${row.tempMinC}° / ${row.tempMaxC}°`
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </ExpandableSection>

            <ExpandableSection
              title="ሳይንሳዊ ዘዴ፣ የመረጃ ምንጮች እና የጥራት ፍተሻ"
              summary="የNWP ጥራት፣ ታሪካዊ መነሻ እና የመረጃ ፍተሻ"
            >
              <div className="space-y-4 pt-2">
                {data?.dataQuality && data.dataQuality.length > 0 && (
                  <div className="divide-y divide-slate-100 text-xs">
                    {data.dataQuality.map((qc) => (
                      <div key={qc.id} className="py-2 grid grid-cols-1 lg:grid-cols-12 gap-2">
                        <div className="lg:col-span-4 font-medium text-slate-900">
                          {amProviderLabel(qc.source)}{' '}
                          <span
                            className={
                              qc.qcStatus === 'pass'
                                ? 'text-emerald-700'
                                : qc.qcStatus === 'warn'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }
                          >
                            ({qc.qcStatus === 'pass' ? 'አልፏል' : qc.qcStatus === 'warn' ? 'ማስጠንቀቂያ' : 'ያልተሟላ'})
                          </span>
                        </div>
                        <div className="lg:col-span-3 font-mono text-[11px] text-slate-600">
                          {qc.spatialResolution}
                        </div>
                        <div className="lg:col-span-5 text-[11px] text-slate-600">
                          የጎደለ: {qc.missingObservations}/{qc.totalObservations} ·{' '}
                          {qc.qcNotes.map((n) => amDynamicSummary(n)).join(' ')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <PredictionExplanationPanel
                  whatPredicted="ዕለታዊ እና የሰዓት ዝናብ መጠን (ሚሜ)፣ የዝናብ እድል (%)፣ የ1–14 ቀን ልዩነት ከታሪካዊ መደበኛ ጋር እና ወርሃዊ ወቅታዊ አዝማሚያ።"
                  supportingData={`${amProviderLabel(forecast.provider)}፤ Copernicus ERA5-Land ታሪካዊ አማካይ እና ${amProviderLabel(seasonal?.provider)}።`}
                  scientificMethod="የቁጥር የአየር ሁኔታ ትንበያ (NWP) ከERA5-Land የወቅቱ ታሪካዊ አማካይ ጋር፤ ወቅታዊ ትንበያ የወርሃዊ ስብስብ (P10–P90) ዘዴን ይጠቀማል።"
                  forecastPeriod={`1–14 ቀናት (ከ${forecast.todayDate}) + ${seasonal?.forecastWindowLabel ? amMonthLabel(seasonal.forecastWindowLabel) : 'ወቅታዊ አይገኝም'}`}
                  uncertaintyNote="የእርግጠኛነት መጠን የSeamless እና ECMWF IFS ሞዴሎች ልዩነትን እና የቀናት መራቅን ያሳያል፤ ወቅታዊ ትንበያ የወር ድምርን ብቻ ይገልጻል።"
                  lastUpdated={`${forecast.retrievedAt.slice(0, 19).replace('T', ' ')} UTC`}
                  independentPerformance="የNWP ትክክለኛነት እና የታሪክ ወራት MAE/RMSE ውጤቶች በ«ማረጋገጫ» ገጽ ውስጥ ቀርበዋል።"
                />
              </div>
            </ExpandableSection>
          </div>
        </>
      )}
    </div>
  );
}
