import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, TrendingDown, ShieldAlert } from 'lucide-react';
import type { DroughtHorizonOutlook, DroughtOutlookResult } from '../lib/droughtOutlook';
import type { SeasonalOutlookSummary } from '../lib/rainfallForecast';
import { CoordinatedLocationFetcher } from '../lib/requestScheduler';
import { PredictionExplanationPanel } from './PredictionExplanationPanel';
import {
  SharedLocationBar,
  type SharedLocationState,
  type SpatialBoundaryOption,
  type VerifiedLocationInfo,
} from './SharedLocationBar';

interface DroughtOutlookApiResponse {
  unavailable: boolean;
  cached?: boolean;
  statusState?: string;
  retryAfterSeconds?: number | null;
  coordinates?: { lat: number; lon: number };
  location?: VerifiedLocationInfo | null;
  outlook?: DroughtOutlookResult;
  seasonalOutlook?: SeasonalOutlookSummary | null;
  error?: string;
}

interface DroughtOutlookViewProps {
  location: SharedLocationState;
  onChangeLocation: (next: SharedLocationState) => void;
  boundaries: SpatialBoundaryOption[];
}

const outlookScheduler = new CoordinatedLocationFetcher<DroughtOutlookApiResponse>({
  ttlMs: 30 * 60 * 1000,
  debounceMs: 420,
});

function riskToneClass(tier: DroughtHorizonOutlook['riskTier']): string {
  switch (tier) {
    case 'High Drought Risk':
      return 'text-rose-700';
    case 'Elevated Drought Risk':
      return 'text-amber-700';
    case 'Watch / Emerging Dryness':
      return 'text-amber-600';
    case 'Low Drought Risk':
      return 'text-emerald-700';
    default:
      return 'text-slate-500';
  }
}

function OutlookHorizonCard({ horizon }: { horizon: DroughtHorizonOutlook }) {
  const prob = horizon.droughtProbabilityPct;
  const barTone =
    prob === null
      ? 'bg-slate-300'
      : prob >= 55
        ? 'bg-rose-700'
        : prob >= 35
          ? 'bg-amber-600'
          : prob >= 20
            ? 'bg-amber-500'
            : 'bg-emerald-700';

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{horizon.horizonLabel}</h3>
          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
            Target Window: {horizon.targetPeriodLabel} · Mode: {horizon.forecastMode}
          </div>
        </div>
        <span className={`text-xs font-semibold ${riskToneClass(horizon.riskTier)}`}>
          {horizon.riskTier}
        </span>
      </div>

      {horizon.available && prob !== null ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded p-3">
            <div>
              <div className="text-[11px] text-slate-500">Predicted Drought Risk</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {prob}%
              </div>
              <div className="text-[10px] text-slate-500">P(SPI-3 ≤ −1.0)</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Uncertainty Band</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-800 mt-1">
                {horizon.uncertaintyRangePct
                  ? `${horizon.uncertaintyRangePct[0]}% – ${horizon.uncertaintyRangePct[1]}%`
                  : 'N/A'}
              </div>
              <div className="text-[10px] text-slate-500">
                Climatological base: {horizon.climatologicalBaseRatePct ?? 'N/A'}%
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-[11px] text-slate-500">Out-of-Sample Brier</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-800 mt-1">
                {horizon.validationBrierScore !== null
                  ? horizon.validationBrierScore.toFixed(3)
                  : 'N/A'}
              </div>
              <div className="text-[10px] text-slate-500">
                n = {horizon.validationSampleSize} months
              </div>
            </div>
          </div>

          {/* Probability Gauge */}
          <div className="space-y-1">
            <div className="relative h-2.5 bg-slate-100 border border-slate-200 rounded overflow-hidden">
              <div
                className={`h-full transition-all ${barTone}`}
                style={{ width: `${Math.min(100, Math.max(2, prob))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400 tabular-nums">
              <span>0% Low</span>
              <span>20% Watch</span>
              <span>35% Elevated</span>
              <span>55%+ High</span>
            </div>
          </div>

          <div className="text-xs text-slate-700 space-y-1.5">
            <div className="text-[11px] font-medium text-slate-500">
              Evaporative Demand Signal: <span className="text-slate-800">{horizon.evaporativeDemandSignal}</span>
            </div>
            <div className="text-[11px] font-medium text-slate-500">Physical &amp; Statistical Drivers:</div>
            <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
              {horizon.drivers.map((drv, idx) => (
                <li key={idx}>{drv}</li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <div className="bg-slate-50 border border-slate-200 rounded p-4 text-xs text-slate-600 space-y-1.5">
          <div className="font-semibold text-slate-800">Forecast Unavailable at This Horizon</div>
          <p>{horizon.limitationNote}</p>
        </div>
      )}

      <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
        {horizon.limitationNote}
      </p>
    </section>
  );
}

export function DroughtOutlookView({
  location,
  onChangeLocation,
  boundaries,
}: DroughtOutlookViewProps) {
  const [data, setData] = useState<DroughtOutlookApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorState, setErrorState] = useState<{ state: string; message: string } | null>(null);
  const hasMountedRef = useRef(false);

  const loadOutlook = useCallback(
    (lat: number, lon: number, opts?: { forceRefresh?: boolean; immediate?: boolean }) => {
      outlookScheduler.scheduleFetch({
        lat,
        lon,
        forceRefresh: opts?.forceRefresh ?? false,
        immediate: opts?.immediate ?? false,
        fetcher: async (targetLat, targetLon, signal, force) => {
          const res = await fetch(
            `/api/drought/outlook?lat=${targetLat}&lon=${targetLon}${force ? '&refresh=1' : ''}`,
            { signal }
          );
          const json = (await res.json()) as DroughtOutlookApiResponse;
          if (!res.ok || json.unavailable || !json.outlook) {
            const err = new Error(json.error || `Drought Outlook HTTP ${res.status}`) as Error & {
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
          const msg = typed.message || 'Unable to compute drought outlook.';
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
    loadOutlook(location.lat, location.lon, { immediate: isInitial });
    return () => {
      outlookScheduler.cancelPending();
    };
  }, [location.lat, location.lon, loadOutlook]);

  const outlook = data?.outlook;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            Drought Outlook (1-Month &amp; 3-Month Transition Prediction)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Calibrated probabilistic drought onset/persistence estimates combining land-memory indices with NWP and seasonal ensemble forcing.
          </p>
        </div>
        {outlook && (
          <div className="text-xs font-mono text-slate-500 tabular-nums">
            Issued {outlook.issuedAt.slice(0, 19).replace('T', ' ')} UTC
          </div>
        )}
      </div>

      <SharedLocationBar
        location={location}
        onChangeLocation={onChangeLocation}
        verifiedLocation={data?.location ?? null}
        boundaries={boundaries}
        loading={loading}
        onRefresh={() => loadOutlook(location.lat, location.lon, { forceRefresh: true, immediate: true })}
      />

      {loading && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 animate-pulse">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-44 bg-slate-100 rounded" />
            <div className="h-44 bg-slate-100 rounded" />
          </div>
        </div>
      )}

      {!loading && errorState && (
        <div
          role="alert"
          className={`bg-white border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4 ${
            errorState.state === 'rate_limited' ? 'border-amber-300' : 'border-rose-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {errorState.state === 'rate_limited'
                  ? 'Rate Limited: External Archive Temporarily Restricting Requests'
                  : 'Drought Outlook Unavailable'}
              </h3>
              <p className="text-xs text-slate-600 mt-1">{errorState.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadOutlook(location.lat, location.lon, { forceRefresh: true, immediate: true })}
            className="px-3.5 py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            Retry Request
          </button>
        </div>
      )}

      {!loading && outlook && (
        <>
          {/* Explicit Distinction Notice: Monitoring vs Forecasting */}
          <div className="bg-slate-100 border border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-800 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Monitoring vs. Forecasting Separation:</span>{' '}
              {outlook.dataDistinctionNotice}
            </div>
          </div>

          {/* Current Monitoring Antecedent Snapshot (labeled Past/Current, NOT Forecast) */}
          <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-slate-600" />
                <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
                  Current Monitoring Snapshot (Antecedent Conditions · Past/Present)
                </h3>
              </div>
              <span className="text-[11px] text-slate-500">Observed/Reanalysis Input State</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {[
                { label: 'Observed SPI-3 (3-Mo)', val: outlook.currentMonitoringSnapshot.spi3 },
                { label: 'Observed SPEI-3 (P−ET₀)', val: outlook.currentMonitoringSnapshot.spei3 },
                { label: 'Observed SPI-12 (12-Mo)', val: outlook.currentMonitoringSnapshot.spi12 },
                { label: 'Root-Zone Soil Z-Score', val: outlook.currentMonitoringSnapshot.soilMoistureZ },
              ].map((item) => (
                <div key={item.label} className="p-3 bg-slate-50 border border-slate-200 rounded">
                  <div className="text-[11px] text-slate-500">{item.label}</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {item.val !== null ? item.val.toFixed(2) : 'N/A'}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 1-Month and 3-Month Future Drought Outlook Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <OutlookHorizonCard horizon={outlook.oneMonthOutlook} />
            <OutlookHorizonCard horizon={outlook.threeMonthOutlook} />
          </div>

          <PredictionExplanationPanel
            whatPredicted="Probability that rolling 3-month precipitation falls into moderate-to-extreme drought (SPI-3 ≤ −1.0) over the upcoming 1-month and 3-month windows."
            supportingData="NASA POWER PRECTOTCORR, Copernicus ERA5-Land P/ET₀/Root-Zone Soil Moisture, Open-Meteo 14-Day NWP, and Open-Meteo Multi-Member Seasonal Ensemble."
            scientificMethod={outlook.methodSummary}
            forecastPeriod={`${outlook.oneMonthOutlook.targetPeriodLabel} & ${outlook.threeMonthOutlook.targetPeriodLabel}`}
            uncertaintyNote="Includes explicit probability uncertainty bands (±%) derived from NWP inter-model divergence and seasonal ensemble P10–P90 spread."
            lastUpdated={`${outlook.issuedAt.slice(0, 19).replace('T', ' ')} UTC`}
            independentPerformance={`Expanding rolling-origin out-of-sample Brier Score: 1-mo = ${
              outlook.oneMonthOutlook.validationBrierScore ?? 'N/A'
            } (n=${outlook.oneMonthOutlook.validationSampleSize}), 3-mo = ${
              outlook.threeMonthOutlook.validationBrierScore ?? 'N/A'
            } (n=${outlook.threeMonthOutlook.validationSampleSize}).`}
          />
        </>
      )}
    </div>
  );
}
