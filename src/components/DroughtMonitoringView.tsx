import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import type { DatasetQualityReport } from '../lib/dataQuality';
import type {
  DailyArchivePoint,
  DroughtDataState,
  ModisNdviObservation,
  MultiTypeDroughtAssessment,
  SoilMoistureAnomalyResult,
  SpeiIndicatorResult,
  SpiIndicatorResult,
  VegetationAnomalyResult,
} from '../lib/droughtMath';
import { CoordinatedLocationFetcher } from '../lib/requestScheduler';
import { PredictionExplanationPanel } from './PredictionExplanationPanel';
import {
  SharedLocationBar,
  type SharedLocationState,
  type SpatialBoundaryOption,
  type VerifiedLocationInfo,
} from './SharedLocationBar';

interface MonthlyComparisonItem {
  year: number;
  month: number;
  label: string;
  observedMm: number;
  baselineMeanMm: number | null;
  baselineMinMm: number | null;
  baselineMaxMm: number | null;
}

interface DatasetMeta {
  available: boolean;
  provider: string;
  variable: string;
  unit: string;
  referencePeriod: string;
  retrievedAt: string;
  note: string;
}

interface DroughtStatusSummary {
  overallState: DroughtDataState;
  statusMessage: string;
  retryAfterSeconds: number | null;
  cachedAt: string | null;
  retainedPreviousValid: boolean;
  providerStates: {
    nasaPower: DroughtDataState;
    era5Land: DroughtDataState;
    modis: DroughtDataState;
  };
  datasetCompleteness?: {
    totalDailySteps: number;
    validWaterBalanceDays: number;
    missingWaterBalanceDays: number;
    validSoilRootDays: number;
    missingSoilRootDays: number;
    completeMonthsCount: number;
    excludedPartialMonthsCount: number;
    completenessState: 'complete' | 'partial' | 'empty';
    summaryNote: string;
  };
}

interface DroughtApiResponse {
  unavailable: boolean;
  cached?: boolean;
  statusState?: DroughtDataState;
  retryAfterSeconds?: number | null;
  retrievedAt: string;
  status?: DroughtStatusSummary;
  coordinates: { lat: number; lon: number };
  location: VerifiedLocationInfo | null;
  assessment: MultiTypeDroughtAssessment;
  indicators: {
    spi: SpiIndicatorResult[];
    spei: SpeiIndicatorResult[];
    soilMoisture: {
      topsoil: SoilMoistureAnomalyResult;
      rootZone: SoilMoistureAnomalyResult;
    };
    vegetation: VegetationAnomalyResult;
  };
  comparisons: {
    monthlyRainfall12m: MonthlyComparisonItem[];
    spiBaselineSource: string;
    recentDaily90d: DailyArchivePoint[];
    recentModisComposites: ModisNdviObservation[];
  };
  datasets: {
    nasaPower: DatasetMeta;
    era5Land: DatasetMeta & { state?: DroughtDataState };
    modis: DatasetMeta;
    chirps: DatasetMeta;
    copernicusCds: DatasetMeta;
  };
  dataQuality?: DatasetQualityReport[];
  error?: string;
}

interface DroughtMonitoringViewProps {
  location: SharedLocationState;
  onChangeLocation: (next: SharedLocationState) => void;
  boundaries: SpatialBoundaryOption[];
}

const droughtClientScheduler = new CoordinatedLocationFetcher<DroughtApiResponse>({
  ttlMs: 30 * 60 * 1000,
  debounceMs: 420,
});

function statusTextTone(status: string): string {
  const s = status.toLowerCase();
  if (
    s.includes('extremely dry') ||
    s.includes('severely dry') ||
    s.includes('extreme drought') ||
    s.includes('severe drought') ||
    s.includes('stressed') ||
    s.includes('service unavailable')
  ) {
    return 'text-rose-700';
  }
  if (
    s.includes('moderately dry') ||
    s.includes('moderate drought') ||
    s.includes('abnormally dry') ||
    s.includes('watch') ||
    s.includes('below') ||
    s.includes('rate limited')
  ) {
    return 'text-amber-700';
  }
  if (s.includes('insufficient')) {
    return 'text-slate-500';
  }
  if (s.includes('wet') || s.includes('above') || s.includes('no drought') || s.includes('normal')) {
    return 'text-emerald-700';
  }
  return 'text-slate-800';
}

function statusDisplayBanner(
  loading: boolean,
  data: DroughtApiResponse | null,
  errorState: { state: DroughtDataState; message: string; retryAfterSeconds: number | null } | null
): {
  label: string;
  detail: string;
  toneClass: string;
} {
  if (loading) {
    return {
      label: 'Loading',
      detail: 'Retrieving climate observations from NASA POWER, Copernicus ERA5-Land, and NASA MODIS...',
      toneClass: 'border-slate-200 bg-white text-slate-700',
    };
  }
  if (errorState) {
    if (errorState.state === 'rate_limited') {
      return {
        label: 'Rate Limited',
        detail: `${errorState.message}${errorState.retryAfterSeconds ? ` (Retry in ~${errorState.retryAfterSeconds}s)` : ''}`,
        toneClass: 'border-amber-200 bg-amber-50/70 text-amber-900',
      };
    }
    return {
      label: 'Service Unavailable',
      detail: errorState.message,
      toneClass: 'border-rose-200 bg-rose-50/70 text-rose-900',
    };
  }
  const overall = data?.status?.overallState ?? (data?.cached ? 'cached' : 'success');
  const msg = data?.status?.statusMessage;
  if (overall === 'rate_limited') {
    return {
      label: 'Rate Limited',
      detail: msg ?? 'External API temporarily restricting requests.',
      toneClass: 'border-amber-200 bg-amber-50/70 text-amber-900',
    };
  }
  if (overall === 'service_unavailable') {
    return {
      label: 'Service Unavailable',
      detail: msg ?? 'External data provider is temporarily unavailable.',
      toneClass: 'border-rose-200 bg-rose-50/70 text-rose-900',
    };
  }
  if (overall === 'insufficient_data') {
    return {
      label: 'Insufficient Data',
      detail: msg ?? 'Required historical observations are genuinely unavailable at these coordinates.',
      toneClass: 'border-slate-200 bg-slate-50 text-slate-800',
    };
  }
  if (overall === 'cached') {
    return {
      label: 'Cached Data',
      detail: msg ?? 'Showing previously retrieved valid observations.',
      toneClass: 'border-sky-200 bg-sky-50/60 text-sky-900',
    };
  }
  return {
    label: 'Success',
    detail: msg ?? 'Climate observations and drought indices successfully retrieved.',
    toneClass: 'border-emerald-200 bg-emerald-50/50 text-emerald-900',
  };
}

function StandardizedGaugeBar({ value }: { value: number | null }) {
  const clamped = value !== null ? Math.max(-2.5, Math.min(2.5, value)) : 0;
  const pct = ((clamped + 2.5) / 5.0) * 100;
  const markerColor =
    value === null
      ? 'bg-slate-400'
      : value <= -1.5
        ? 'bg-rose-700'
        : value <= -1.0
          ? 'bg-amber-600'
          : value >= 1.0
            ? 'bg-sky-700'
            : 'bg-emerald-700';

  return (
    <div className="space-y-1">
      <div className="relative h-2 bg-slate-100 rounded overflow-hidden border border-slate-200">
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-300" />
        {value !== null && (
          <div
            className={`absolute top-0 bottom-0 w-2 -ml-1 rounded-xs ${markerColor}`}
            style={{ left: `${pct}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[10px] font-mono text-slate-400 tabular-nums">
        <span>-2.5 Dry</span>
        <span>0.0</span>
        <span>+2.5 Wet</span>
      </div>
    </div>
  );
}

const WMO_SPI_TABLE = [
  { range: '2.0 or higher', label: 'Extremely wet' },
  { range: '1.5 to 1.99', label: 'Severely wet' },
  { range: '1.0 to 1.49', label: 'Moderately wet' },
  { range: '-0.99 to 0.99', label: 'Near normal' },
  { range: '-1.0 to -1.49', label: 'Moderate drought' },
  { range: '-1.5 to -1.99', label: 'Severe drought' },
  { range: '-2.0 or lower', label: 'Extreme drought' },
];

export function DroughtMonitoringView({
  location,
  onChangeLocation,
  boundaries,
}: DroughtMonitoringViewProps) {
  const [data, setData] = useState<DroughtApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorState, setErrorState] = useState<{
    state: DroughtDataState;
    message: string;
    retryAfterSeconds: number | null;
  } | null>(null);
  const [showReferenceTable, setShowReferenceTable] = useState<boolean>(false);
  const [showDatasetsDrawer, setShowDatasetsDrawer] = useState<boolean>(false);
  const hasMountedRef = useRef(false);

  const loadDrought = useCallback(
    (lat: number, lon: number, opts?: { forceRefresh?: boolean; immediate?: boolean }) => {
      droughtClientScheduler.scheduleFetch({
        lat,
        lon,
        forceRefresh: opts?.forceRefresh ?? false,
        immediate: opts?.immediate ?? false,
        fetcher: async (targetLat, targetLon, signal, force) => {
          const url = `/api/drought/monitor?lat=${targetLat}&lon=${targetLon}${force ? '&refresh=1' : ''}`;
          const res = await fetch(url, { signal });
          const json = (await res.json()) as DroughtApiResponse;
          if (!res.ok || json.unavailable) {
            const err = new Error(json.error || `Drought pipeline HTTP ${res.status}`) as Error & {
              statusCode?: number;
              statusState?: DroughtDataState;
              retryAfterSeconds?: number | null;
            };
            err.statusCode = res.status;
            err.statusState =
              json.statusState ?? (res.status === 429 ? 'rate_limited' : 'service_unavailable');
            err.retryAfterSeconds = json.retryAfterSeconds ?? null;
            throw err;
          }
          const complete =
            json.status?.overallState === 'success' || json.status?.overallState === 'cached';
          return { okToCache: complete, data: json };
        },
        onCacheHit: (cachedData, cachedAtMs) => {
          setLoading(false);
          setErrorState(null);
          setData({
            ...cachedData,
            cached: true,
            status: cachedData.status
              ? {
                  ...cachedData.status,
                  overallState: 'cached',
                  cachedAt: new Date(cachedAtMs).toISOString(),
                  statusMessage:
                    'Showing previously retrieved valid climate and drought observations.',
                }
              : undefined,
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
            statusState?: DroughtDataState;
            retryAfterSeconds?: number | null;
          };
          const errState: DroughtDataState =
            typedErr.statusState ??
            (typedErr.statusCode === 429 ? 'rate_limited' : 'service_unavailable');
          const msg =
            typedErr instanceof Error
              ? typedErr.message
              : 'External data provider is temporarily unavailable.';

          if (previousValid) {
            setErrorState(null);
            setData({
              ...previousValid,
              cached: true,
              status: previousValid.status
                ? {
                    ...previousValid.status,
                    overallState: 'cached',
                    retainedPreviousValid: true,
                    retryAfterSeconds: typedErr.retryAfterSeconds ?? null,
                    statusMessage: `${errState === 'rate_limited' ? 'Live refresh rate-limited' : 'Live refresh failed'} (${msg}); showing previously retrieved valid observations.`,
                  }
                : undefined,
            });
            return;
          }

          setErrorState({
            state: errState,
            message: msg,
            retryAfterSeconds: typedErr.retryAfterSeconds ?? null,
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
    loadDrought(location.lat, location.lon, { immediate: isInitial });
    return () => {
      droughtClientScheduler.cancelPending();
    };
  }, [location.lat, location.lon, loadDrought]);

  // 12-Month Comparison SVG geometry
  const rain12 = data?.comparisons.monthlyRainfall12m ?? [];
  const maxRainMm = Math.max(
    50,
    ...rain12.map((m) => Math.max(m.observedMm, m.baselineMeanMm ?? 0))
  );
  const rainChartW = 660;
  const rainChartH = 220;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const innerW = rainChartW - padL - padR;
  const innerH = rainChartH - padT - padB;

  // 90-day Soil Moisture SVG geometry
  const daily90 = (data?.comparisons.recentDaily90d ?? []).filter(
    (d) => d.soilMoisture7To28 !== null
  );
  const soilVals = daily90.map((d) => d.soilMoisture7To28!);
  const soilMin = soilVals.length ? Math.max(0, Math.min(...soilVals) - 0.04) : 0.1;
  const soilMax = soilVals.length ? Math.min(0.65, Math.max(...soilVals) + 0.04) : 0.5;
  const soilW = 540;
  const soilH = 140;
  const sPadL = 42;
  const sPadR = 12;
  const sPadT = 14;
  const sPadB = 26;
  const sInnerW = soilW - sPadL - sPadR;
  const sInnerH = soilH - sPadT - sPadB;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            Drought Monitoring
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Multi-timescale SPI/SPEI, Copernicus ERA5-Land soil moisture anomalies, and 250m MODIS vegetation health.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowReferenceTable((p) => !p)}
            aria-expanded={showReferenceTable}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {showReferenceTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            WMO SPI Thresholds
          </button>
          <button
            type="button"
            onClick={() => setShowDatasetsDrawer((p) => !p)}
            aria-expanded={showDatasetsDrawer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {showDatasetsDrawer ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            Datasets &amp; Provenance
          </button>
        </div>
      </div>

      {/* Shared Location Selector */}
      <SharedLocationBar
        location={location}
        onChangeLocation={onChangeLocation}
        verifiedLocation={data?.location ?? null}
        boundaries={boundaries}
        loading={loading}
        onRefresh={() => loadDrought(location.lat, location.lon, { forceRefresh: true, immediate: true })}
      />

      {/* Truthful Pipeline Status Strip */}
      {(() => {
        const banner = statusDisplayBanner(loading, data, errorState);
        return (
          <div
            role="status"
            aria-live="polite"
            className={`border rounded-lg px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${banner.toneClass}`}
          >
            <div>
              <span className="font-semibold">{banner.label}:</span>{' '}
              <span>{banner.detail}</span>
            </div>
            {data?.status?.datasetCompleteness && !loading && (
              <span className="text-[11px] font-mono opacity-80 tabular-nums">
                ERA5-Land: {data.status.datasetCompleteness.completeMonthsCount} months ·{' '}
                {data.status.datasetCompleteness.validSoilRootDays} soil days
              </span>
            )}
          </div>
        );
      })()}

      {/* Optional WMO Reference Table */}
      {showReferenceTable && (
        <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <h3 className="text-xs font-semibold text-slate-900">
            Established WMO Standardized Precipitation Index (SPI) &amp; SPEI Classification Table
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
            {WMO_SPI_TABLE.map((row) => (
              <div key={row.label} className="p-2 bg-slate-50 border border-slate-200 rounded">
                <div className="font-mono text-[11px] text-slate-600 tabular-nums">{row.range}</div>
                <div className="font-semibold text-slate-900 mt-0.5">{row.label}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Optional Datasets & Provenance Registry */}
      {showDatasetsDrawer && data && (
        <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900">
              Data Source Transparency &amp; Limitations
            </h3>
            <span className="text-[11px] font-mono text-slate-500">
              Retrieved: {data.retrievedAt.slice(0, 19).replace('T', ' ')} UTC
            </span>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {Object.entries(data.datasets).map(([key, ds]) => {
              const dsState = 'state' in ds ? ds.state : undefined;
              const statusLabel =
                dsState === 'rate_limited'
                  ? 'Rate Limited'
                  : ds.available
                    ? dsState === 'cached'
                      ? 'Cached'
                      : 'Active'
                    : 'Unavailable';
              const statusColor =
                dsState === 'rate_limited'
                  ? 'text-amber-700'
                  : ds.available
                    ? 'text-emerald-700'
                    : 'text-amber-700';
              return (
                <div key={key} className="py-2 grid grid-cols-1 lg:grid-cols-12 gap-2">
                  <div className="lg:col-span-4 font-medium text-slate-900">
                    {ds.provider}{' '}
                    <span className={statusColor}>({statusLabel})</span>
                  </div>
                  <div className="lg:col-span-3 font-mono text-[11px] text-slate-600">
                    {ds.referencePeriod} · {ds.unit}
                  </div>
                  <div className="lg:col-span-5 text-[11px] text-slate-600">
                    {ds.note}
                  </div>
                </div>
              );
            })}
          </div>
          {data.dataQuality && data.dataQuality.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <h4 className="text-xs font-semibold text-slate-900">
                Dataset Quality Control &amp; Spatial Resolution Checks
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
                {data.dataQuality.map((qc) => (
                  <div key={qc.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-1">
                    <div className="font-semibold text-slate-900">
                      {qc.source} · <span className="uppercase">{qc.qcStatus}</span>
                    </div>
                    <div className="font-mono text-slate-600">
                      {qc.spatialResolution} · Missing: {qc.missingObservations}/{qc.totalObservations}
                    </div>
                    <div className="text-slate-600">{qc.qcNotes[0]}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Loading State */}
      {loading && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 animate-pulse">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-24 bg-slate-100 rounded" />
            <div className="h-24 bg-slate-100 rounded" />
            <div className="h-24 bg-slate-100 rounded" />
          </div>
          <div className="h-44 bg-slate-100 rounded" />
        </div>
      )}

      {/* Honest Rate Limit / Service Unavailable State */}
      {!loading && errorState && (
        <div
          role="alert"
          className={`bg-white border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4 ${
            errorState.state === 'rate_limited' ? 'border-amber-300' : 'border-rose-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                errorState.state === 'rate_limited' ? 'text-amber-700' : 'text-rose-700'
              }`}
            />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {errorState.state === 'rate_limited'
                  ? 'Rate Limited: External API Temporarily Restricting Requests'
                  : 'Service Unavailable: Climate Data Provider Unavailable'}
              </h3>
              <p className="text-xs text-slate-600 mt-1">{errorState.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadDrought(location.lat, location.lon, { forceRefresh: true, immediate: true })}
            className="px-3.5 py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap"
          >
            Retry Request
          </button>
        </div>
      )}

      {/* Populated Scientific Drought Workspace */}
      {!loading && data && (
        <>
          {/* 3-Tier Drought Assessment Summary */}
          <section aria-label="Drought classification by category" className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                title: 'Meteorological Drought',
                subtitle: 'Multi-month rainfall deficit (SPI-3 & SPEI-3)',
                item: data.assessment.meteorological,
              },
              {
                title: 'Agricultural Drought',
                subtitle: 'Root-zone soil moisture & MODIS NDVI canopy stress',
                item: data.assessment.agricultural,
              },
              {
                title: 'Hydrological Drought',
                subtitle: 'Longer-term 6-month accumulation (SPI-6 & SPEI-6)',
                item: data.assessment.hydrological,
              },
            ].map((card) => (
              <div key={card.title} className="bg-white border border-slate-200 rounded-lg p-4 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">{card.title}</div>
                <div className={`text-lg font-semibold ${statusTextTone(card.item.status)}`}>
                  {card.item.status}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{card.item.summary}</p>
                <div className="pt-1.5 border-t border-slate-100 text-[11px] font-mono text-slate-500">
                  Basis: {card.item.basis} · Calculated Indicator
                </div>
              </div>
            ))}
          </section>

          {/* Standardized Indicators Grid: SPI (1,3,6) & SPEI (1,3,6) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* SPI Panel */}
            <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Standardized Precipitation Index (SPI-1, SPI-3, SPI-6, SPI-12)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Source: {data.comparisons.spiBaselineSource} · Methodology: WMO 2-Parameter Gamma MLE
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                {data.indicators.spi.map((spi) => (
                  <div key={spi.timescaleMonths} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-slate-900">
                          SPI-{spi.timescaleMonths} ({spi.timescaleMonths}-Month)
                        </span>
                        <span className="ml-2 text-[11px] font-mono text-slate-500">
                          {spi.targetPeriodLabel}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-2 font-mono tabular-nums">
                        <span className="text-base font-bold text-slate-900">
                          {spi.available && spi.value !== null ? spi.value.toFixed(2) : 'N/A'}
                        </span>
                        <span className={`text-xs font-sans font-semibold ${statusTextTone(spi.droughtCategory ?? spi.classification)}`}>
                          {spi.droughtCategory ?? spi.classification}
                        </span>
                      </div>
                    </div>

                    {spi.available ? (
                      <>
                        <StandardizedGaugeBar value={spi.value} />
                        <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                          <span>
                            Observed: {spi.observedAccumulatedMm ?? 'N/A'} mm vs. Baseline Mean:{' '}
                            {spi.baselineMeanMm ?? 'N/A'} mm (
                            {spi.anomalyPct !== null
                              ? `${spi.anomalyPct >= 0 ? '+' : ''}${spi.anomalyPct}%`
                              : 'N/A'}
                            )
                          </span>
                          <span>Ref: {spi.referencePeriod}</span>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">{spi.reason}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* SPEI Panel */}
            <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Standardized Precipitation Evapotranspiration Index (SPEI-1, 3, 6, 12)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Source: Copernicus ERA5-Land (via Open-Meteo Archive) · Methodology: Vicente-Serrano Log-Logistic PWM on (P − FAO-56 ET₀)
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                {data.indicators.spei.map((spei) => (
                  <div key={spei.timescaleMonths} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-slate-900">
                          SPEI-{spei.timescaleMonths} ({spei.timescaleMonths}-Month)
                        </span>
                        <span className="ml-2 text-[11px] font-mono text-slate-500">
                          {spei.targetPeriodLabel}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-2 font-mono tabular-nums">
                        <span className="text-base font-bold text-slate-900">
                          {spei.available && spei.value !== null ? spei.value.toFixed(2) : 'N/A'}
                        </span>
                        <span className={`text-xs font-sans font-semibold ${statusTextTone(spei.droughtCategory ?? spei.classification)}`}>
                          {spei.droughtCategory ?? spei.classification}
                        </span>
                      </div>
                    </div>

                    {spei.available ? (
                      <>
                        <StandardizedGaugeBar value={spei.value} />
                        <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                          <span>
                            Water Balance (P−ET₀): {spei.observedBalanceMm ?? 'N/A'} mm vs. Mean:{' '}
                            {spei.baselineMeanBalanceMm ?? 'N/A'} mm
                          </span>
                          <span>Ref: {spei.referencePeriod}</span>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">{spei.reason}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* 12-Month Observed Rainfall vs Historical Baseline Chart */}
          <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  12-Month Rainfall Anomaly Comparison vs. Historical Baseline
                </h3>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Provider: {data.comparisons.spiBaselineSource} · Unit: mm/month · Retrieved:{' '}
                  {data.retrievedAt.slice(0, 19).replace('T', ' ')}Z · Historical Observation vs Multi-Year Mean
                </div>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-emerald-700 inline-block rounded-xs" />
                  Observed Month
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-0.5 bg-slate-900 inline-block" />
                  Historical Mean
                </span>
              </div>
            </div>

            {rain12.length > 0 ? (
              <div className="overflow-x-auto">
                <svg
                  viewBox={`0 0 ${rainChartW} ${rainChartH}`}
                  className="w-full h-auto min-w-[480px]"
                  role="img"
                  aria-label="12-month precipitation compared against multi-year monthly historical mean"
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const y = padT + innerH * (1 - frac);
                    const val = Math.round(maxRainMm * frac);
                    return (
                      <g key={frac}>
                        <line x1={padL} y1={y} x2={rainChartW - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                        <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="#64748b" fontFamily="monospace">
                          {val}
                        </text>
                      </g>
                    );
                  })}
                  <text x={8} y={12} fontSize="9.5" fill="#475569" fontFamily="monospace">mm</text>

                  {rain12.map((m, idx) => {
                    const slotW = innerW / rain12.length;
                    const barW = Math.max(12, slotW * 0.55);
                    const x = padL + idx * slotW + (slotW - barW) / 2;
                    const barH = (m.observedMm / maxRainMm) * innerH;
                    const y = padT + innerH - barH;
                    const belowMean = m.baselineMeanMm !== null && m.observedMm < m.baselineMeanMm * 0.75;
                    return (
                      <g key={m.label}>
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={Math.max(2, barH)}
                          rx="2"
                          fill={belowMean ? '#d97706' : '#047857'}
                          opacity="0.85"
                        />
                        <text
                          x={x + barW / 2}
                          y={rainChartH - 12}
                          textAnchor="middle"
                          fontSize="9"
                          fill="#64748b"
                          fontFamily="monospace"
                        >
                          {m.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Baseline Mean Polyline */}
                  {rain12.some((m) => m.baselineMeanMm !== null) && (
                    <polyline
                      fill="none"
                      stroke="#0f172a"
                      strokeWidth="2"
                      points={rain12
                        .map((m, idx) => {
                          const slotW = innerW / rain12.length;
                          const x = padL + idx * slotW + slotW / 2;
                          const val = m.baselineMeanMm ?? 0;
                          const y = padT + innerH - (val / maxRainMm) * innerH;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ')}
                    />
                  )}
                </svg>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Monthly precipitation comparison unavailable.</p>
            )}
          </section>

          {/* Soil Moisture Anomaly & Vegetation Health Split */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Soil Moisture Section */}
            <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Soil Moisture Anomaly (Copernicus ERA5-Land)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Source: {data.indicators.soilMoisture.rootZone.provider} · Unit: m³/m³ volumetric water
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[data.indicators.soilMoisture.rootZone, data.indicators.soilMoisture.topsoil].map((sm) => (
                  <div key={sm.depthLabel} className="bg-slate-50 border border-slate-200 rounded p-3 space-y-1">
                    <div className="text-xs font-medium text-slate-700">{sm.depthLabel}</div>
                    {sm.available ? (
                      <>
                        <div className="flex items-baseline gap-2 font-mono tabular-nums">
                          <span className="text-lg font-bold text-slate-900">{sm.currentMeanM3M3} m³/m³</span>
                          <span className={`text-xs font-sans font-semibold ${statusTextTone(sm.status)}`}>
                            {sm.status}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 tabular-nums">
                          Baseline: {sm.baselineMeanM3M3} · Departure: {sm.anomalyPct !== null && sm.anomalyPct >= 0 ? '+' : ''}
                          {sm.anomalyPct}% (z = {sm.zScore})
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {sm.currentWindowLabel} vs {sm.referencePeriod}
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">{sm.reason}</p>
                    )}
                  </div>
                ))}
              </div>

              {/* 90-day daily soil moisture line */}
              {daily90.length > 5 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <div className="text-[11px] text-slate-500">
                    Recent 90-Day Root-Zone Soil Moisture Trajectory ({daily90[0].date} to {daily90[daily90.length - 1].date})
                  </div>
                  <svg viewBox={`0 0 ${soilW} ${soilH}`} className="w-full h-auto" role="img" aria-label="90-day root-zone soil moisture curve">
                    {[0, 0.5, 1].map((f) => {
                      const y = sPadT + sInnerH * (1 - f);
                      const v = soilMin + (soilMax - soilMin) * f;
                      return (
                        <g key={f}>
                          <line x1={sPadL} y1={y} x2={soilW - sPadR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                          <text x={sPadL - 5} y={y + 3} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="monospace">
                            {v.toFixed(2)}
                          </text>
                        </g>
                      );
                    })}
                    <polyline
                      fill="none"
                      stroke="#0284c7"
                      strokeWidth="2"
                      points={daily90
                        .map((d, idx) => {
                          const x = sPadL + (idx / Math.max(1, daily90.length - 1)) * sInnerW;
                          const ratio = (d.soilMoisture7To28! - soilMin) / Math.max(0.01, soilMax - soilMin);
                          const y = sPadT + sInnerH * (1 - Math.max(0, Math.min(1, ratio)));
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ')}
                    />
                    <text x={sPadL} y={soilH - 6} fontSize="9" fill="#64748b" fontFamily="monospace">{daily90[0].date}</text>
                    <text x={soilW - sPadR} y={soilH - 6} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="monospace">
                      {daily90[daily90.length - 1].date}
                    </text>
                  </svg>
                </div>
              )}
            </section>

            {/* Satellite Vegetation Health Section (MODIS NDVI) */}
            <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Satellite Vegetation Health (NASA MODIS NDVI)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Source: {data.indicators.vegetation.provider} · 250m 16-Day Composite
                </p>
              </div>

              {data.indicators.vegetation.available ? (
                <>
                  <div className="bg-slate-50 border border-slate-200 rounded p-3 space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs text-slate-600">
                        Latest Valid Composite ({data.indicators.vegetation.latestDate})
                      </span>
                      <span className={`text-xs font-semibold ${statusTextTone(data.indicators.vegetation.status)}`}>
                        {data.indicators.vegetation.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-4 font-mono tabular-nums">
                      <div>
                        <span className="text-2xl font-bold text-slate-900">
                          {data.indicators.vegetation.latestNdvi}
                        </span>
                        <span className="text-xs text-slate-500 ml-1">NDVI</span>
                      </div>
                      <div className="text-xs text-slate-600">
                        Seasonal Mean: {data.indicators.vegetation.seasonalBaselineMeanNdvi} · Anomaly:{' '}
                        {data.indicators.vegetation.anomalyPct !== null
                          ? `${data.indicators.vegetation.anomalyPct >= 0 ? '+' : ''}${data.indicators.vegetation.anomalyPct}%`
                          : 'N/A'}
                        {data.indicators.vegetation.vciPct !== null
                          ? ` · VCI: ${data.indicators.vegetation.vciPct}%`
                          : ''}
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Compared against {data.indicators.vegetation.validBaselineYears} matching seasonal years ·{' '}
                      {data.indicators.vegetation.missingObservationsCount} masked/cloudy observations excluded.
                    </div>
                  </div>

                  {/* Recent 6 MODIS 16-day Composites Bar Strip */}
                  {data.comparisons.recentModisComposites.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="text-[11px] text-slate-500">Recent 16-Day Satellite Composites</div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {data.comparisons.recentModisComposites.map((comp) => (
                          <div
                            key={comp.modisDate}
                            className="p-2 border border-slate-200 rounded text-center bg-white"
                          >
                            <div className="text-[10px] font-mono text-slate-500">{comp.calendarDate.slice(2)}</div>
                            <div className="mt-1 font-mono tabular-nums text-xs font-semibold text-slate-900">
                              {comp.isValid && comp.ndvi !== null ? comp.ndvi.toFixed(2) : 'Masked'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600 space-y-1">
                  <div className="font-medium text-slate-800">MODIS Vegetation Anomaly Unavailable</div>
                  <p>{data.indicators.vegetation.reason}</p>
                </div>
              )}
            </section>
          </div>

          <PredictionExplanationPanel
            title="Monitoring Basis & Method Transparency (Observed / Reanalysis)"
            whatPredicted="Observed and reanalysis drought severity across Meteorological (SPI-3), Agricultural (Soil Moisture + NDVI), and Hydrological (SPI-6 / SPI-12) conditions. For future drought transition probabilities, open the Drought Outlook tab."
            supportingData={`${data.comparisons.spiBaselineSource}, Copernicus ERA5-Land (0.1°), and NASA MODIS MOD13Q1 (250m).`}
            scientificMethod="WMO 2-Parameter Gamma MLE (SPI-1/3/6/12), Vicente-Serrano Log-Logistic PWM (SPEI-1/3/6/12), 14-day calendar-matched volumetric soil water z-scores, and cloud-filtered MODIS NDVI/VCI anomalies."
            forecastPeriod="Historical / Current Observed Window (Not a Future Forecast)"
            uncertaintyNote="Incomplete months (<20 valid days) and masked/cloudy MODIS pixels are excluded; dataset gaps remain null and never interpolated."
            lastUpdated={`${data.retrievedAt.slice(0, 19).replace('T', ' ')} UTC`}
            independentPerformance="SPI/SPEI event classification Precision, Recall, F1-Score, and Confusion Matrices across all 4 timescales are reported in Scientific Validation."
          />
        </>
      )}
    </div>
  );
}
