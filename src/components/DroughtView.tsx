import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AlertTriangle } from 'lucide-react';
import {
  bi,
  formatCoordsLabel,
  txDroughtStatus,
  txDynamicSummary,
  txHorizonLabel,
  txMonthLabel,
  txPlaceName,
  txProviderLabel,
  type SiteLanguage,
} from '../lib/bilingualText';
import type { DatasetQualityReport } from '../lib/dataQuality';
import type {
  AridityAssessment,
  DailyArchivePoint,
  DroughtDataState,
  ModisNdviObservation,
  MultiTypeDroughtAssessment,
  RecentWaterBalanceWindow,
  SoilMoistureAnomalyResult,
  SpeiIndicatorResult,
  SpiIndicatorResult,
  VegetationAnomalyResult,
} from '../lib/droughtMath';
import type { DroughtHorizonOutlook, DroughtOutlookResult } from '../lib/droughtOutlook';
import { CoordinatedLocationFetcher } from '../lib/requestScheduler';
import { CompactLocationBar } from './CompactLocationBar';
import { ExpandableSection } from './ExpandableSection';
import { PredictionExplanationPanel } from './PredictionExplanationPanel';
import type {
  SharedLocationState,
  SpatialBoundaryOption,
  VerifiedLocationInfo,
} from './SharedLocationBar';

interface MonthlyComparisonItem {
  year: number;
  month: number;
  label: string;
  observedMm: number;
  baselineMeanMm: number | null;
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
  retainedReason?: DroughtDataState;
  datasetCompleteness?: {
    completeMonthsCount: number;
    validSoilRootDays: number;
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
    aridity?: AridityAssessment;
    recentWaterBalance?: RecentWaterBalanceWindow | null;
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

interface DroughtOutlookApiResponse {
  unavailable: boolean;
  cached?: boolean;
  statusState?: string;
  outlook?: DroughtOutlookResult;
  error?: string;
}

interface AdminBoundaryMapRow extends SpatialBoundaryOption {
  droughtRiskClass: string;
  geojson: string;
}

interface DroughtViewProps {
  language: SiteLanguage;
  location: SharedLocationState;
  onChangeLocation: (next: SharedLocationState) => void;
  boundaries: SpatialBoundaryOption[];
}

const droughtClientScheduler = new CoordinatedLocationFetcher<DroughtApiResponse>({
  ttlMs: 30 * 60 * 1000,
  debounceMs: 420,
});

const outlookClientScheduler = new CoordinatedLocationFetcher<DroughtOutlookApiResponse>({
  ttlMs: 30 * 60 * 1000,
  debounceMs: 420,
});

function droughtToneClass(status?: string): string {
  const s = (status ?? '').toLowerCase();
  if (
    s.includes('extremely dry') ||
    s.includes('severely dry') ||
    s.includes('extreme drought') ||
    s.includes('severe drought') ||
    s.includes('high drought') ||
    s.includes('stressed') ||
    s.includes('unavailable')
  ) {
    return 'text-red-700';
  }
  if (
    s.includes('moderately dry') ||
    s.includes('moderate drought') ||
    s.includes('abnormally dry') ||
    s.includes('watch') ||
    s.includes('elevated') ||
    s.includes('below') ||
    s.includes('rate')
  ) {
    return 'text-amber-700';
  }
  if (s.includes('insufficient')) {
    return 'text-slate-600';
  }
  return 'text-emerald-800';
}

function boundaryDroughtColor(riskClass: string): string {
  const r = riskClass.toLowerCase();
  if (r.includes('severe') || r.includes('extreme') || r.includes('high')) return '#b91c1c';
  if (r.includes('moderate') || r.includes('watch')) return '#d97706';
  return '#15803d';
}

function StandardizedGaugeBar({
  value,
  language,
}: {
  value: number | null;
  language: SiteLanguage;
}) {
  const clamped = value !== null ? Math.max(-2.5, Math.min(2.5, value)) : 0;
  const pct = ((clamped + 2.5) / 5.0) * 100;
  const markerColor =
    value === null
      ? 'bg-slate-400'
      : value <= -1.5
        ? 'bg-red-700'
        : value <= -1.0
          ? 'bg-amber-600'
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
        <span>−2.5 {bi(language, 'Dry', 'ደረቅ')}</span>
        <span>0.0</span>
        <span>+2.5 {bi(language, 'Wet', 'እርጥብ')}</span>
      </div>
    </div>
  );
}

function OutlookBlock({
  horizon,
  language,
}: {
  horizon: DroughtHorizonOutlook;
  language: SiteLanguage;
}) {
  const prob = horizon.droughtProbabilityPct;
  const barTone =
    prob === null
      ? 'bg-slate-300'
      : prob >= 55
        ? 'bg-red-700'
        : prob >= 20
          ? 'bg-amber-600'
          : 'bg-emerald-700';

  return (
    <div className="border border-slate-200 rounded-md bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            {txHorizonLabel(language, horizon.horizonLabel)}
          </h3>
          <div className="text-[11px] font-mono text-slate-500">
            {txMonthLabel(language, horizon.targetPeriodLabel)} ·{' '}
            {txHorizonLabel(language, horizon.forecastMode)}
          </div>
        </div>
        <span className={`text-xs font-semibold ${droughtToneClass(horizon.riskTier)}`}>
          {txDroughtStatus(language, horizon.riskTier)}
        </span>
      </div>

      {horizon.available && prob !== null ? (
        <>
          <div className="flex items-baseline justify-between gap-4 font-mono tabular-nums">
            <div>
              <span className="text-2xl font-semibold text-slate-900">{prob}%</span>
              <span className="text-xs text-slate-500 ml-1.5">P(SPI-3 ≤ −1.0)</span>
            </div>
            <div className="text-xs text-slate-600">
              {bi(language, 'Range:', 'ክልል:')}{' '}
              {horizon.uncertaintyRangePct
                ? `${horizon.uncertaintyRangePct[0]}%–${horizon.uncertaintyRangePct[1]}%`
                : bi(language, 'Unavailable', 'አይገኝም')}
            </div>
          </div>

          <div className="space-y-1">
            <div className="relative h-2 bg-slate-100 border border-slate-200 rounded overflow-hidden">
              <div
                className={`h-full transition-all ${barTone}`}
                style={{ width: `${Math.min(100, Math.max(2, prob))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>0% {bi(language, 'Low', 'ዝቅተኛ')}</span>
              <span>20% {bi(language, 'Watch', 'ክትትል')}</span>
              <span>55%+ {bi(language, 'High', 'ከፍተኛ')}</span>
            </div>
          </div>

          <p className="text-xs text-slate-600">
            {txDynamicSummary(language, horizon.drivers[0] ?? horizon.evaporativeDemandSignal)}
          </p>
        </>
      ) : (
        <p className="text-xs text-slate-600">{txDynamicSummary(language, horizon.limitationNote)}</p>
      )}
    </div>
  );
}

function getWmoSpiTable(language: SiteLanguage) {
  return [
    { range: '≥ +2.00', label: bi(language, 'Extremely Wet', 'እጅግ ከባድ እርጥብ') },
    { range: bi(language, '+1.50 to +1.99', '+1.50 እስከ +1.99'), label: bi(language, 'Very Wet', 'ከባድ እርጥብ') },
    { range: bi(language, '+1.00 to +1.49', '+1.00 እስከ +1.49'), label: bi(language, 'Moderately Wet', 'መካከለኛ እርጥብ') },
    { range: bi(language, '−0.99 to +0.99', '−0.99 እስከ +0.99'), label: bi(language, 'Near Normal', 'መደበኛ ሁኔታ') },
    { range: bi(language, '−1.00 to −1.49', '−1.00 እስከ −1.49'), label: bi(language, 'Moderate Drought', 'መካከለኛ ድርቅ') },
    { range: bi(language, '−1.50 to −1.99', '−1.50 እስከ −1.99'), label: bi(language, 'Severe Drought', 'ከባድ ድርቅ') },
    { range: '≤ −2.00', label: bi(language, 'Extreme Drought', 'እጅግ ከባድ ድርቅ') },
  ];
}

export function DroughtView({
  language,
  location,
  onChangeLocation,
  boundaries,
}: DroughtViewProps) {
  const onChangeLocationRef = useRef(onChangeLocation);
  onChangeLocationRef.current = onChangeLocation;
  const languageRef = useRef<SiteLanguage>(language);
  languageRef.current = language;

  const [data, setData] = useState<DroughtApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorState, setErrorState] = useState<{
    state: DroughtDataState;
    message: string;
    retryAfterSeconds: number | null;
  } | null>(null);

  const [outlookData, setOutlookData] = useState<DroughtOutlookApiResponse | null>(null);
  const [outlookLoading, setOutlookLoading] = useState<boolean>(true);
  const [outlookError, setOutlookError] = useState<string | null>(null);

  const [selectedSpiMonths, setSelectedSpiMonths] = useState<3 | 6 | 12>(3);
  const [mapBoundaries, setMapBoundaries] = useState<AdminBoundaryMapRow[]>([]);
  const [baseMap, setBaseMap] = useState<'osm' | 'sentinel2'>('osm');
  const [mapReady, setMapReady] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const osmLayerRef = useRef<L.TileLayer | null>(null);
  const sentinelLayerRef = useRef<L.TileLayer | null>(null);
  const boundaryGroupRef = useRef<L.LayerGroup | null>(null);
  const pinMarkerRef = useRef<L.CircleMarker | null>(null);
  const hasMountedRef = useRef(false);

  // Load GeoJSON boundaries for prominent drought map
  useEffect(() => {
    let mounted = true;
    fetch('/api/spatial/boundaries')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (mounted && json?.boundaries) {
          setMapBoundaries(json.boundaries as AdminBoundaryMapRow[]);
        }
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loadDroughtAll = useCallback(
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
            const err = new Error(json.error || `Drought Monitor HTTP ${res.status}`) as Error & {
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
                  retainedPreviousValid: false,
                  cachedAt: new Date(cachedAtMs).toISOString(),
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
              : 'External climate data source is temporarily unavailable.';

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
                    retainedReason: errState,
                    retryAfterSeconds: typedErr.retryAfterSeconds ?? null,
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

      outlookClientScheduler.scheduleFetch({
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
            throw new Error(json.error || `Drought Outlook HTTP ${res.status}`);
          }
          return { okToCache: true, data: json };
        },
        onCacheHit: (cached) => {
          setOutlookLoading(false);
          setOutlookError(null);
          setOutlookData({ ...cached, cached: true });
        },
        onStartNetwork: () => {
          setOutlookLoading(true);
          setOutlookError(null);
        },
        onSuccess: (json) => {
          setOutlookLoading(false);
          setOutlookError(null);
          setOutlookData(json);
        },
        onError: (err, prev) => {
          setOutlookLoading(false);
          if (prev) {
            setOutlookError(null);
            setOutlookData({ ...prev, cached: true });
            return;
          }
          setOutlookError(
            err instanceof Error ? err.message : 'Future drought outlook is unavailable.'
          );
          setOutlookData(null);
        },
      });
    },
    []
  );

  useEffect(() => {
    const isInitial = !hasMountedRef.current;
    hasMountedRef.current = true;
    loadDroughtAll(location.lat, location.lon, { immediate: isInitial });
    return () => {
      droughtClientScheduler.cancelPending();
      outlookClientScheduler.cancelPending();
    };
  }, [location.lat, location.lon, loadDroughtAll]);

  const hasData = !loading && Boolean(data);

  // Mount Leaflet Drought Map whenever data container is mounted
  useEffect(() => {
    if (!hasData || !mapContainerRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [location.lat, location.lon],
      zoom: 6,
      minZoom: 5,
      maxZoom: 15,
      maxBounds: [
        [1.5, 30.0],
        [17.5, 51.0],
      ],
    });

    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const sentinel = L.tileLayer(
      'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2021_3857/default/g/{z}/{y}/{x}.jpg',
      { attribution: 'Copernicus Sentinel-2 (EOX)', maxZoom: 14 }
    );

    const bGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    osmLayerRef.current = osm;
    sentinelLayerRef.current = sentinel;
    boundaryGroupRef.current = bGroup;
    setMapReady(true);

    requestAnimationFrame(() => {
      map.invalidateSize();
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Math.round(e.latlng.lat * 10000) / 10000;
      const lon = Math.round(e.latlng.lng * 10000) / 10000;
      onChangeLocationRef.current({
        lat,
        lon,
        regionCode: '',
        zoneCode: '',
        woredaCode: '',
        label: formatCoordsLabel(languageRef.current, lat, lon, 4),
      });
    });

    return () => {
      map.remove();
      mapRef.current = null;
      osmLayerRef.current = null;
      sentinelLayerRef.current = null;
      boundaryGroupRef.current = null;
      pinMarkerRef.current = null;
      setMapReady(false);
    };
  }, [hasData]);

  useEffect(() => {
    const map = mapRef.current;
    const osm = osmLayerRef.current;
    const sentinel = sentinelLayerRef.current;
    if (!map || !osm || !sentinel || !mapReady) return;
    if (baseMap === 'osm') {
      if (map.hasLayer(sentinel)) map.removeLayer(sentinel);
      if (!map.hasLayer(osm)) osm.addTo(map);
    } else {
      if (map.hasLayer(osm)) map.removeLayer(osm);
      if (!map.hasLayer(sentinel)) sentinel.addTo(map);
    }
  }, [baseMap, mapReady]);

  useEffect(() => {
    const group = boundaryGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const regions = mapBoundaries.filter((b) => b.level === 'region');
    for (const boundary of regions) {
      try {
        const parsed = JSON.parse(boundary.geojson);
        const isSelected = boundary.code === location.regionCode;
        const displayName =
          language === 'am'
            ? boundary.localNameAm || txPlaceName('am', boundary.name, boundaries)
            : txPlaceName('en', boundary.name, boundaries);
        const layer = L.geoJSON(parsed, {
          style: {
            color: isSelected ? '#0f172a' : '#475569',
            weight: isSelected ? 2 : 1,
            fillColor: boundaryDroughtColor(boundary.droughtRiskClass),
            fillOpacity: isSelected ? 0.36 : 0.2,
          },
        });
        layer.bindTooltip(
          `<strong>${displayName}</strong> · ${bi(language, 'Drought Risk', 'የድርቅ ስጋት')}: ${txDroughtStatus(
            language,
            boundary.droughtRiskClass
          )}`,
          { sticky: true }
        );
        layer.on('click', (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e);
          onChangeLocationRef.current({
            lat: Math.round(e.latlng.lat * 10000) / 10000,
            lon: Math.round(e.latlng.lng * 10000) / 10000,
            regionCode: boundary.code,
            zoneCode: '',
            woredaCode: '',
            label: displayName,
          });
        });
        layer.addTo(group);
      } catch {
        // skip invalid geojson
      }
    }

    const towns = mapBoundaries.filter((b) => b.level === 'town');
    for (const town of towns) {
      const isSelected = town.code === location.woredaCode;
      const townName =
        language === 'am'
          ? town.localNameAm || txPlaceName('am', town.name, boundaries)
          : txPlaceName('en', town.name, boundaries);
      const marker = L.circleMarker([town.centroidLat, town.centroidLon], {
        radius: isSelected ? 6 : 3.5,
        color: '#ffffff',
        weight: 1.2,
        fillColor: boundaryDroughtColor(town.droughtRiskClass),
        fillOpacity: 0.92,
      });
      marker.bindTooltip(
        `${townName} · ${txDroughtStatus(language, town.droughtRiskClass)} ${bi(
          language,
          'risk',
          'ስጋት'
        )}`,
        { direction: 'top' }
      );
      marker.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        onChangeLocationRef.current({
          lat: town.centroidLat,
          lon: town.centroidLon,
          regionCode: town.parentCode ?? '',
          zoneCode: '',
          woredaCode: town.code,
          label: `${townName}${bi(language, ', ', '፣ ')}${txPlaceName(
            language,
            town.regionName,
            boundaries
          )}`,
        });
      });
      marker.addTo(group);
    }
  }, [mapBoundaries, location.regionCode, location.woredaCode, mapReady, boundaries, language]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (pinMarkerRef.current) {
      pinMarkerRef.current.setLatLng([location.lat, location.lon]);
    } else {
      pinMarkerRef.current = L.circleMarker([location.lat, location.lon], {
        radius: 8,
        color: '#064e3b',
        weight: 2.5,
        fillColor: '#10b981',
        fillOpacity: 0.55,
      }).addTo(map);
    }
  }, [location.lat, location.lon, mapReady]);

  const activeSpi =
    data?.indicators.spi.find((s) => s.timescaleMonths === selectedSpiMonths) ?? null;

  const rain12 = data?.comparisons.monthlyRainfall12m ?? [];
  const maxRainMm = Math.max(
    50,
    ...rain12.map((m) => Math.max(m.observedMm, m.baselineMeanMm ?? 0))
  );
  const rainChartW = 560;
  const rainChartH = 260;
  const padL = 42;
  const padR = 14;
  const padT = 18;
  const padB = 34;
  const innerW = rainChartW - padL - padR;
  const innerH = rainChartH - padT - padB;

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

  const overallState = data?.status?.overallState;
  const showNonNominalNotice =
    !loading &&
    !errorState &&
    data &&
    (overallState === 'rate_limited' ||
      overallState === 'service_unavailable' ||
      overallState === 'insufficient_data' ||
      Boolean(data.status?.retainedPreviousValid));

  const soilRoot = data?.indicators.soilMoisture.rootZone;
  const outlook = outlookData?.outlook;

  const stateBadgeLabel =
    overallState === 'rate_limited'
      ? bi(language, 'Rate Limited', 'የጥያቄ ገደብ')
      : overallState === 'service_unavailable'
        ? bi(language, 'Unavailable', 'አይገኝም')
        : overallState === 'insufficient_data'
          ? bi(language, 'Insufficient Data', 'ያልተሟላ መረጃ')
          : bi(language, 'Cached Data', 'የተቀመጠ መረጃ');

  const mmUnit = bi(language, 'mm', 'ሚሜ');
  const unavailLabel = bi(language, 'Unavailable', 'አይገኝም');
  const wmoTable = getWmoSpiTable(language);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {bi(language, 'Drought Monitoring & Outlook', 'የድርቅ ክትትል እና ትንበያ')}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {bi(
              language,
              'Observed drought conditions (SPI, root-zone soil moisture) separated from 1-month and 3-month drought probability outlooks.',
              'የተመዘገበ የድርቅ ሁኔታ (SPI፣ የአፈር እርጥበት) ከ1-ወር እና 3-ወር የወደፊት የድርቅ እድል ትንበያ ተለይቶ ቀርቧል።'
            )}
          </p>
        </div>
        {data && (
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {bi(language, 'Updated', 'ተሻሽሏል')} {data.retrievedAt.slice(0, 16).replace('T', ' ')} UTC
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
        onRefresh={() => loadDroughtAll(location.lat, location.lon, { forceRefresh: true, immediate: true })}
      />

      {showNonNominalNotice && data?.status && (
        <div
          role="status"
          className={`border rounded-md px-4 py-2 text-xs ${
            overallState === 'rate_limited'
              ? 'border-amber-200 bg-amber-50/50 text-amber-900'
              : overallState === 'service_unavailable'
                ? 'border-red-200 bg-red-50/40 text-red-900'
                : 'border-slate-200 bg-slate-50 text-slate-800'
          }`}
        >
          <span className="font-medium">{stateBadgeLabel}:</span>{' '}
          {data.status.retainedPreviousValid
            ? data.status.retainedReason === 'rate_limited'
              ? bi(
                  language,
                  'Live refresh is temporarily rate-limited; displaying previously fetched climate records.',
                  'ቀጥታ ማደስ ተገድቧል፤ ቀደም ሲል የተገኙ መረጃዎች እየታዩ ናቸው።'
                )
              : bi(
                  language,
                  'Live refresh failed; displaying previously fetched climate records.',
                  'ቀጥታ ማደስ አልተሳካም፤ ቀደም ሲል የተገኙ መረጃዎች እየታዩ ናቸው።'
                )
            : txDynamicSummary(language, data.status.statusMessage)}
        </div>
      )}

      {loading && (
        <div className="border border-slate-200 rounded-md p-6 space-y-4 animate-pulse">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-24 bg-slate-100 rounded" />
            <div className="h-24 bg-slate-100 rounded" />
            <div className="h-24 bg-slate-100 rounded" />
          </div>
          <div className="h-72 bg-slate-100 rounded" />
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
                  ? bi(language, 'Rate Limited: Historical Archive', 'ጥያቄ በጊዜያዊነት ተገድቧል: ታሪካዊ ማህደር')
                  : bi(language, 'Drought Monitoring Data Unavailable', 'የድርቅ ክትትል መረጃ አይገኝም')}
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {txDynamicSummary(language, errorState.message)}
                {errorState.retryAfterSeconds
                  ? bi(
                      language,
                      ` (retry in ~${errorState.retryAfterSeconds}s)`,
                      ` (በ ~${errorState.retryAfterSeconds} ሰከንድ ይሞክሩ)`
                    )
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadDroughtAll(location.lat, location.lon, { forceRefresh: true, immediate: true })}
            className="px-3.5 py-1.5 rounded bg-emerald-800 text-white text-xs font-medium hover:bg-emerald-900"
          >
            {bi(language, 'Retry', 'እንደገና ሞክር')}
          </button>
        </div>
      )}

      {!loading && data && (
        <>
          {/* Top 3 Core Drought Monitoring Elements */}
          <div className="grid grid-cols-1 lg:grid-cols-3 border border-slate-200 rounded-md divide-y lg:divide-y-0 lg:divide-x divide-slate-200 bg-white">
            {/* 1. Current Drought Classification */}
            <div className="p-4 sm:p-5 space-y-1.5">
              {(() => {
                const headline = data.assessment.overall ?? data.assessment.meteorological;
                return (
                  <>
                    <div className="text-xs text-slate-500">
                      {bi(language, 'Current Drought Classification · Observed', 'የአሁኑ የድርቅ ምደባ · የተመዘገበ')}
                    </div>
                    <div className={`text-2xl font-semibold ${droughtToneClass(headline.status)}`}>
                      {txDroughtStatus(language, headline.status)}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {txDynamicSummary(language, headline.summary)}
                    </p>
                    <div className="text-[11px] font-mono text-slate-500">
                      {bi(language, 'Meteorological:', 'የዝናብ:')}{' '}
                      {txDroughtStatus(language, data.assessment.meteorological.status)} ·{' '}
                      {bi(language, 'Agricultural:', 'የግብርና:')}{' '}
                      {txDroughtStatus(language, data.assessment.agricultural.status)} ·{' '}
                      {bi(language, 'Hydrological:', 'የውሃ:')}{' '}
                      {txDroughtStatus(language, data.assessment.hydrological.status)}
                    </div>
                    {data.indicators.aridity?.available && (
                      <div className="text-[11px] font-mono text-slate-500">
                        {txDroughtStatus(language, data.indicators.aridity.classification)} (AI ={' '}
                        {data.indicators.aridity.aridityIndex})
                        {data.indicators.recentWaterBalance?.balanceMm !== null &&
                        data.indicators.recentWaterBalance?.balanceMm !== undefined
                          ? ` · ${bi(language, '60d P−ET₀:', '60ቀን P−ET₀:')} ${
                              data.indicators.recentWaterBalance.balanceMm
                            } ${mmUnit}`
                          : ''}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* 2. Interactive SPI Selector (SPI-3 / SPI-6 / SPI-12) */}
            <div className="p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  {bi(language, 'Standardized Precipitation Index', 'መደበኛ የዝናብ መረጃ ጠቋሚ')}
                </span>
                <div
                  className="inline-flex items-center border border-slate-200 rounded p-0.5"
                  role="group"
                  aria-label={bi(language, 'SPI timescale selector', 'የSPI ጊዜ መምረጫ')}
                >
                  {([3, 6, 12] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSelectedSpiMonths(m)}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded ${
                        selectedSpiMonths === m
                          ? 'bg-emerald-800 text-white font-medium'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      SPI-{m}
                    </button>
                  ))}
                </div>
              </div>

              {activeSpi?.available ? (
                <>
                  <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                    <span className="text-2xl font-semibold text-slate-900">
                      {activeSpi.value !== null ? activeSpi.value.toFixed(2) : '—'}
                    </span>
                    <span
                      className={`text-xs font-sans font-semibold ${droughtToneClass(
                        activeSpi.droughtCategory ?? activeSpi.classification
                      )}`}
                    >
                      {txDroughtStatus(language, activeSpi.droughtCategory ?? activeSpi.classification)}
                    </span>
                  </div>
                  <StandardizedGaugeBar value={activeSpi.value} language={language} />
                  <div className="flex justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                    <span>
                      {activeSpi.observedAccumulatedMm ?? '—'} {mmUnit} {bi(language, 'vs.', 'ከ')}{' '}
                      {activeSpi.baselineMeanMm ?? '—'} {mmUnit}
                      {language === 'am' ? ' ጋር' : ''}
                    </span>
                    <span>
                      {activeSpi.anomalyPct !== null
                        ? `${activeSpi.anomalyPct >= 0 ? '+' : ''}${activeSpi.anomalyPct}%`
                        : ''}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500">
                  {activeSpi?.reason
                    ? txDynamicSummary(language, activeSpi.reason)
                    : bi(language, 'SPI unavailable.', 'SPI አይገኝም።')}
                </p>
              )}
            </div>

            {/* 3. Root-Zone Soil Moisture Status */}
            <div className="p-4 sm:p-5 space-y-1.5">
              <div className="text-xs text-slate-500">
                {bi(language, 'Root-Zone Soil Moisture (7–28 cm)', 'የሥር-ዞን የአፈር እርጥበት (7–28 ሴሜ)')}
              </div>
              {soilRoot?.available ? (
                <>
                  <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                    <span className="text-2xl font-semibold text-slate-900">
                      {soilRoot.currentMeanM3M3 !== null
                        ? `${soilRoot.currentMeanM3M3} ${bi(language, 'm³/m³', 'ሚ³/ሜ³')}`
                        : soilRoot.zScore !== null
                          ? `z = ${soilRoot.zScore}`
                          : '—'}
                    </span>
                    <span className={`text-xs font-sans font-semibold ${droughtToneClass(soilRoot.status)}`}>
                      {txDroughtStatus(language, soilRoot.status)}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-600 tabular-nums">
                    {bi(language, 'Anomaly:', 'ልዩነት:')}{' '}
                    {soilRoot.anomalyPct !== null
                      ? `${soilRoot.anomalyPct >= 0 ? '+' : ''}${soilRoot.anomalyPct}%`
                      : '—'}{' '}
                    (z = {soilRoot.zScore ?? '—'})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {txMonthLabel(language, soilRoot.currentWindowLabel)} {bi(language, 'vs.', 'ከ')}{' '}
                    {txMonthLabel(language, soilRoot.referencePeriod)}
                    {language === 'am' ? ' ጋር' : ''}
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500 pt-1">
                  {soilRoot?.reason
                    ? txDynamicSummary(language, soilRoot.reason)
                    : bi(
                        language,
                        'Soil moisture data is temporarily unavailable.',
                        'የአፈር እርጥበት መረጃ ለጊዜው አይገኝም።'
                      )}
                </p>
              )}
            </div>
          </div>

          {/* Primary Visualizations: Prominent Drought Map + 12-Month SPI Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Prominent Drought Map */}
            <section className="lg:col-span-6 border border-slate-200 rounded-md bg-white overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold text-slate-900">
                    {bi(language, 'Regional Drought Map', 'የክልል ድርቅ ካርታ')}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-xs bg-emerald-700 inline-block" />{' '}
                      {bi(language, 'Low', 'ዝቅተኛ')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-xs bg-amber-600 inline-block" />{' '}
                      {bi(language, 'Moderate', 'መካከለኛ')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-xs bg-red-700 inline-block" />{' '}
                      {bi(language, 'High', 'ከፍተኛ')}
                    </span>
                  </span>
                </div>

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setBaseMap('osm')}
                    className={`px-2 py-1 text-xs rounded ${
                      baseMap === 'osm' ? 'bg-emerald-800 text-white font-medium' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {bi(language, 'Map', 'ካርታ')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBaseMap('sentinel2')}
                    className={`px-2 py-1 text-xs rounded ${
                      baseMap === 'sentinel2'
                        ? 'bg-emerald-800 text-white font-medium'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {bi(language, 'Satellite', 'ሳተላይት')}
                  </button>
                </div>
              </div>

              <div
                ref={mapContainerRef}
                data-testid="drought-leaflet-map"
                className="w-full h-[320px] lg:h-[340px] z-0"
              />
            </section>

            {/* 12-Month Rainfall Deficit / Surplus Trend Chart */}
            <section className="lg:col-span-6 border border-slate-200 rounded-md bg-white p-4 sm:p-5 flex flex-col justify-between space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {bi(language, '12-Month Rainfall vs. Historical Normal', 'የ12 ወር ዝናብ ከታሪካዊ መደበኛ ጋር')}
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {txProviderLabel(language, data.comparisons.spiBaselineSource)} ·{' '}
                    {bi(language, 'Monthly rainfall deficit tracking', 'ወርሃዊ የዝናብ እጥረት መለኪያ')}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 bg-emerald-700 inline-block rounded-xs" />{' '}
                    {bi(language, 'Normal/Wet', 'መደበኛ/እርጥብ')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 bg-amber-600 inline-block rounded-xs" />{' '}
                    {bi(language, '<75% normal', 'ከ75% በታች')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-3.5 h-0.5 bg-slate-900 inline-block" />{' '}
                    {bi(language, 'Mean', 'አማካይ')}
                  </span>
                </div>
              </div>

              {rain12.length > 0 ? (
                <div className="overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${rainChartW} ${rainChartH}`}
                    className="w-full h-auto min-w-[380px]"
                    role="img"
                    aria-label={bi(
                      language,
                      '12-month observed rainfall vs multi-year mean',
                      'የ12 ወር የተመዘገበ ዝናብ ከብዙ ዓመት አማካይ ጋር'
                    )}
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
                    <text x={8} y={12} fontSize="9.5" fill="#475569">{mmUnit}</text>

                    {rain12.map((m, idx) => {
                      const slotW = innerW / rain12.length;
                      const barW = Math.max(10, slotW * 0.56);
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
                            rx="1.5"
                            fill={belowMean ? '#d97706' : '#15803d'}
                            opacity="0.88"
                          />
                          <text
                            x={x + barW / 2}
                            y={rainChartH - 12}
                            textAnchor="middle"
                            fontSize="8.5"
                            fill="#64748b"
                          >
                            {txMonthLabel(language, m.label)}
                          </text>
                        </g>
                      );
                    })}

                    {rain12.some((m) => m.baselineMeanMm !== null) && (
                      <polyline
                        fill="none"
                        stroke="#0f172a"
                        strokeWidth="1.8"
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
                <p className="text-xs text-slate-500">
                  {bi(language, '12-month rainfall comparison is unavailable.', 'የ12 ወር የዝናብ ንጽጽር አይገኝም።')}
                </p>
              )}
            </section>
          </div>

          {/* CLEARLY SEPARATED SECTION: Future Drought Outlook */}
          <section className="pt-6 border-t-2 border-slate-200 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {bi(
                    language,
                    'Future Drought Outlook (Separated from Observed Monitoring)',
                    'የወደፊት የድርቅ ትንበያ (ከአሁኑ ክትትል የተለየ)'
                  )}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {bi(
                    language,
                    'Calibrated probability of entering moderate-to-severe drought (SPI-3 ≤ −1.0) over the next 1 and 3 months.',
                    'በቀጣዮቹ 1 ወር እና 3 ወር ውስጥ ወደ መካከለኛ-ከባድ ድርቅ (SPI-3 ≤ −1.0) የመግባት የተለካ እድል።'
                  )}
                </p>
              </div>
              {outlook && (
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {bi(language, 'Issued', 'ተዘጋጅቷል')} {outlook.issuedAt.slice(0, 16).replace('T', ' ')} UTC
                </span>
              )}
            </div>

            {outlookLoading && !outlook && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
                <div className="h-36 bg-slate-100 rounded-md" />
                <div className="h-36 bg-slate-100 rounded-md" />
              </div>
            )}

            {!outlookLoading && outlookError && (
              <div className="border border-amber-200 bg-amber-50/40 rounded-md p-4 text-xs text-amber-900">
                <strong>{bi(language, 'Future drought outlook unavailable:', 'የወደፊት የድርቅ ትንበያ አይገኝም:')}</strong>{' '}
                {txDynamicSummary(language, outlookError)}
              </div>
            )}

            {outlook && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <OutlookBlock horizon={outlook.oneMonthOutlook} language={language} />
                <OutlookBlock horizon={outlook.threeMonthOutlook} language={language} />
              </div>
            )}
          </section>

          {/* Expandable Secondary Details */}
          <div className="border border-slate-200 rounded-md overflow-hidden">
            <ExpandableSection
              language={language}
              title={bi(
                language,
                'All Standardized Indicators (SPI-1/3/6/12, SPEI-1/3/6/12, NDVI & 90d Soil)',
                'ሁሉም መደበኛ ጠቋሚዎች (SPI-1/3/6/12፣ SPEI-1/3/6/12፣ NDVI እና የ90 ቀን አፈር)'
              )}
              summary={bi(
                language,
                'Water-balance SPEI, surface moisture, MODIS NDVI, and 90-day soil trend',
                'የውሃ ሚዛን SPEI፣ የገጸ-ምድር እርጥበት፣ MODIS NDVI እና የ90 ቀን የአፈር ግራፍ'
              )}
            >
              <div className="space-y-5 pt-2">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Full SPI List */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-900">
                      {bi(language, 'SPI-1, SPI-3, SPI-6, SPI-12 (Gamma MLE)', 'SPI-1፣ SPI-3፣ SPI-6፣ SPI-12 (Gamma MLE)')}
                    </h3>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded">
                      {data.indicators.spi.map((spi) => (
                        <div key={spi.timescaleMonths} className="p-3 space-y-1.5 text-xs">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span className="font-semibold text-slate-900">SPI-{spi.timescaleMonths}</span>
                            <span>
                              {spi.available && spi.value !== null ? spi.value.toFixed(2) : '—'}{' '}
                              <span
                                className={`font-sans font-medium ${droughtToneClass(
                                  spi.droughtCategory ?? spi.classification
                                )}`}
                              >
                                ({txDroughtStatus(language, spi.droughtCategory ?? spi.classification)})
                              </span>
                            </span>
                          </div>
                          {spi.available && <StandardizedGaugeBar value={spi.value} language={language} />}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Full SPEI List */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-900">
                      {bi(
                        language,
                        'SPEI-1, SPEI-3, SPEI-6, SPEI-12 (P − FAO-56 ET₀)',
                        'SPEI-1፣ SPEI-3፣ SPEI-6፣ SPEI-12 (P − FAO-56 ET₀)'
                      )}
                    </h3>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded">
                      {data.indicators.spei.map((spei) => (
                        <div key={spei.timescaleMonths} className="p-3 space-y-1.5 text-xs">
                          <div className="flex justify-between font-mono tabular-nums">
                            <span className="font-semibold text-slate-900">SPEI-{spei.timescaleMonths}</span>
                            <span>
                              {spei.available && spei.value !== null ? spei.value.toFixed(2) : '—'}{' '}
                              <span
                                className={`font-sans font-medium ${droughtToneClass(
                                  spei.droughtCategory ?? spei.classification
                                )}`}
                              >
                                ({txDroughtStatus(language, spei.droughtCategory ?? spei.classification)})
                              </span>
                            </span>
                          </div>
                          {spei.available ? (
                            <StandardizedGaugeBar value={spei.value} language={language} />
                          ) : (
                            <p className="text-[11px] text-slate-500">
                              {spei.reason ? txDynamicSummary(language, spei.reason) : unavailLabel}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* MODIS NDVI + 90d Soil Moisture */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
                  <div className="space-y-2 text-xs">
                    <h3 className="font-semibold text-slate-900">
                      {bi(language, 'NASA MODIS 250m Vegetation Health (NDVI)', 'NASA MODIS 250ሜ የእፅዋት ጤና (NDVI)')}
                    </h3>
                    {data.indicators.vegetation.available ? (
                      <div className="border border-slate-200 rounded p-3 space-y-1">
                        <div className="flex justify-between font-mono tabular-nums">
                          <span className="text-base font-semibold text-slate-900">
                            {data.indicators.vegetation.latestNdvi} NDVI
                          </span>
                          <span
                            className={`font-sans font-medium ${droughtToneClass(
                              data.indicators.vegetation.status
                            )}`}
                          >
                            {txDroughtStatus(language, data.indicators.vegetation.status)}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-600">
                          {bi(language, 'Mean:', 'አማካይ:')} {data.indicators.vegetation.seasonalBaselineMeanNdvi} ·{' '}
                          {bi(language, 'Anomaly:', 'ልዩነት:')}{' '}
                          {data.indicators.vegetation.anomalyPct ?? '—'}% · VCI:{' '}
                          {data.indicators.vegetation.vciPct ?? '—'}%
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {bi(language, 'Composite', 'ምስል')} {data.indicators.vegetation.latestDate} (
                          {data.indicators.vegetation.missingObservationsCount}{' '}
                          {bi(language, 'cloud-masked scenes filtered', 'የደመና ምስሎች ተቀንሰዋል')})
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-500">
                        {data.indicators.vegetation.reason
                          ? txDynamicSummary(language, data.indicators.vegetation.reason)
                          : bi(language, 'MODIS NDVI data is unavailable.', 'የMODIS NDVI መረጃ አይገኝም።')}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 text-xs">
                    <h3 className="font-semibold text-slate-900">
                      {bi(
                        language,
                        '90-Day Root-Zone Soil Moisture (m³/m³)',
                        'የ90 ቀን የሥር-ዞን የአፈር እርጥበት (ሚ³/ሜ³)'
                      )}
                    </h3>
                    {daily90.length > 5 ? (
                      <svg
                        viewBox={`0 0 ${soilW} ${soilH}`}
                        className="w-full h-auto"
                        role="img"
                        aria-label={bi(
                          language,
                          '90-day soil moisture chart',
                          'የ90 ቀን የአፈር እርጥበት ግራፍ'
                        )}
                      >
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
                          stroke="#15803d"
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
                        <text x={sPadL} y={soilH - 6} fontSize="9" fill="#64748b" fontFamily="monospace">
                          {daily90[0].date}
                        </text>
                        <text x={soilW - sPadR} y={soilH - 6} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="monospace">
                          {daily90[daily90.length - 1].date}
                        </text>
                      </svg>
                    ) : (
                      <p className="text-slate-500">
                        {bi(language, '90-day soil moisture series unavailable.', 'የ90 ቀን የአፈር እርጥበት መረጃ አይገኝም።')}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </ExpandableSection>

            <ExpandableSection
              language={language}
              title={bi(
                language,
                'Scientific Methodology, WMO Scales & Data Sources',
                'ሳይንሳዊ ዘዴ፣ የWMO ደረጃዎች እና የመረጃ ምንጮች'
              )}
              summary={bi(
                language,
                'WMO SPI thresholds, dataset provenance, and monitoring vs. outlook separation',
                'የWMO SPI መለኪያ፣ የመረጃ ምንጮች እና የክትትል ከትንበያ ልዩነት'
              )}
            >
              <div className="space-y-4 pt-2 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {wmoTable.map((row) => (
                    <div key={row.label} className="p-2 border border-slate-200 rounded">
                      <div className="font-mono text-[11px] text-slate-600">{row.range}</div>
                      <div className="font-medium text-slate-900 mt-0.5">{row.label}</div>
                    </div>
                  ))}
                </div>

                <div className="divide-y divide-slate-100">
                  {Object.entries(data.datasets).map(([key, ds]) => (
                    <div key={key} className="py-2 grid grid-cols-1 lg:grid-cols-12 gap-2">
                      <div className="lg:col-span-4 font-medium text-slate-900">
                        {txProviderLabel(language, ds.provider)} (
                        {ds.available ? bi(language, 'Active', 'ንቁ') : unavailLabel})
                      </div>
                      <div className="lg:col-span-3 font-mono text-[11px] text-slate-600">
                        {txMonthLabel(language, ds.referencePeriod)} · {ds.unit}
                      </div>
                      <div className="lg:col-span-5 text-[11px] text-slate-600">
                        {txDynamicSummary(language, ds.note)}
                      </div>
                    </div>
                  ))}
                </div>

                <PredictionExplanationPanel
                  language={language}
                  title={bi(
                    language,
                    'Drought Monitoring & Outlook Transparency',
                    'የድርቅ ክትትል እና ትንበያ ዘዴ ግልጽነት'
                  )}
                  whatPredicted={bi(
                    language,
                    'Monitoring displays observed SPI, SPEI, soil moisture, and NDVI indices. The Future Drought Outlook separately predicts 1-month and 3-month probabilities of P(SPI-3 ≤ −1.0).',
                    'ክትትል የተመዘገቡ SPI፣ SPEI፣ የአፈር እርጥበት እና NDVI ጠቋሚዎችን ያሳያል። የወደፊት የድርቅ ትንበያ በቀጣዮቹ 1 እና 3 ወራት የP(SPI-3 ≤ −1.0) እድልን ለብቻው ይተነብያል።'
                  )}
                  supportingData={
                    language === 'am'
                      ? `${txProviderLabel('am', data.comparisons.spiBaselineSource)}፣ Copernicus ERA5-Land (0.1°) እና NASA MODIS MOD13Q1 (250ሜ)።`
                      : `${data.comparisons.spiBaselineSource}, Copernicus ERA5-Land (0.1°), and NASA MODIS MOD13Q1 (250m).`
                  }
                  scientificMethod={bi(
                    language,
                    'WMO Gamma MLE (SPI), Vicente-Serrano Log-Logistic (SPEI), calendar z-score soil moisture anomalies, and L2 logistic drought probability regression.',
                    'WMO Gamma MLE (SPI)፣ Vicente-Serrano Log-Logistic (SPEI)፣ የቀን መቁጠሪያ z-score የአፈር እርጥበት እና L2 ሎጂስቲክ ትንበያ።'
                  )}
                  forecastPeriod={bi(
                    language,
                    'Observed historical record (Monitoring) + Next 1-Month / 3-Month (Outlook)',
                    'የተመዘገበ ወቅት (ክትትል) እና ቀጣይ 1-ወር / 3-ወር (ትንበያ)'
                  )}
                  uncertaintyNote={bi(
                    language,
                    'Incomplete months (<20 days) and cloud-contaminated satellite scenes are excluded rather than interpolated; outlook ranges show ensemble probability uncertainty.',
                    'ያልተሟሉ ወራት (<20 ቀናት) እና በደመና የተሸፈኑ ምስሎች ከስሌት ይቀነሳሉ፤ የትንበያ ክልል የሞዴሎች ልዩነትን ያንጸባርቃል።'
                  )}
                  lastUpdated={`${data.retrievedAt.slice(0, 19).replace('T', ' ')} UTC`}
                  independentPerformance={bi(
                    language,
                    `Out-of-sample calibrated Brier Score: 1-Month = ${
                      outlook?.oneMonthOutlook.validationBrierScore ?? '—'
                    }, 3-Month = ${outlook?.threeMonthOutlook.validationBrierScore ?? '—'}.`,
                    `በታሪክ የተረጋገጠ Brier Score: 1-ወር = ${
                      outlook?.oneMonthOutlook.validationBrierScore ?? '—'
                    }፣ 3-ወር = ${outlook?.threeMonthOutlook.validationBrierScore ?? '—'}።`
                  )}
                />
              </div>
            </ExpandableSection>
          </div>
        </>
      )}
    </div>
  );
}
