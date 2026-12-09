import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { ArrowRight, LogIn, LogOut, MapPin, Plus, Trash2 } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { LanguageCode } from '../lib/agronomy';
import {
  amAgroZone,
  amCropOrSoil,
  amDroughtStatus,
  amDynamicSummary,
  amLayerStopLabel,
  amLayerTitle,
  amMonthLabel,
  amPlaceName,
} from '../lib/amharicText';
import type {
  NasaPowerSummary,
  SoilGridsSummary,
  SpatialLayerMetadata,
} from '../lib/climateProviders';
import type {
  MultiTypeDroughtAssessment,
  SoilMoistureAnomalyResult,
  SpiIndicatorResult,
} from '../lib/droughtMath';
import type { ValidatedRainfallForecast } from '../lib/rainfallForecast';
import { CoordinatedLocationFetcher } from '../lib/requestScheduler';
import { CompactLocationBar } from './CompactLocationBar';
import { ExpandableSection } from './ExpandableSection';
import type {
  SharedLocationState,
  SpatialBoundaryOption,
  VerifiedLocationInfo,
} from './SharedLocationBar';

interface AdminBoundaryRow extends SpatialBoundaryOption {
  localNameAm: string;
  localNameOm: string;
  localNameTi: string;
  woredaName: string | null;
  dominantSoil: string;
  soilPh: string;
  primaryCrops: string;
  ndviRef: number;
  droughtRiskClass: string;
  annualRainRefMm: number;
  isDemoBoundary: boolean;
  geojson: string;
}

interface FarmLocationRow {
  id: number;
  name: string;
  crop: string;
  hectares: number;
  soil_type: string;
  lat: number;
  lon: number;
  is_demonstration: boolean;
  owner_uid: string;
}

interface InspectSummary {
  providers?: {
    nasaPower: NasaPowerSummary;
    soilGrids: SoilGridsSummary;
    openMeteo: {
      available: boolean;
      precip7dMm: number | null;
      et07dMm: number | null;
      meanMaxTempC: number | null;
    };
    chirps: { available: boolean; note: string };
    emi: { available: boolean; note: string };
  };
  postgis?: {
    nearestBoundary?: {
      agro_zone: string;
      elevation_m: number;
      primary_crops: string;
    } | null;
  };
}

interface OverviewPayload {
  location: VerifiedLocationInfo | null;
  forecast: ValidatedRainfallForecast | null;
  forecastError: string | null;
  assessment: MultiTypeDroughtAssessment | null;
  spi3: SpiIndicatorResult | null;
  soilRoot: SoilMoistureAnomalyResult | null;
  droughtError: string | null;
  inspect: InspectSummary | null;
}

interface OverviewViewProps {
  language: LanguageCode;
  location: SharedLocationState;
  onChangeLocation: (next: SharedLocationState) => void;
  boundaries: SpatialBoundaryOption[];
  onNavigateTab: (tab: 'rainfall' | 'drought') => void;
}

type MapThemeLayer = 'rainfall' | 'droughtRisk' | 'soil' | 'vegetation' | 'crops';

const overviewScheduler = new CoordinatedLocationFetcher<OverviewPayload>({
  ttlMs: 10 * 60 * 1000,
  debounceMs: 360,
});

function getBoundaryColor(boundary: AdminBoundaryRow, activeLayer: MapThemeLayer): string {
  if (activeLayer === 'rainfall') {
    if (boundary.annualRainRefMm > 1350) return '#047857';
    if (boundary.annualRainRefMm >= 950) return '#10b981';
    if (boundary.annualRainRefMm >= 500) return '#6ee7b7';
    return '#d97706';
  }
  if (activeLayer === 'droughtRisk') {
    if (boundary.droughtRiskClass === 'Low') return '#15803d';
    if (boundary.droughtRiskClass === 'Moderate') return '#d97706';
    if (boundary.droughtRiskClass === 'High') return '#dc2626';
    return '#991b1b';
  }
  if (activeLayer === 'soil') {
    const s = boundary.dominantSoil.toLowerCase();
    if (s.includes('vertisol')) return '#334155';
    if (s.includes('nitisol')) return '#b91c1c';
    if (s.includes('andosol')) return '#0f766e';
    return '#d97706';
  }
  if (activeLayer === 'vegetation') {
    if (boundary.ndviRef >= 0.65) return '#14532d';
    if (boundary.ndviRef >= 0.45) return '#16a34a';
    if (boundary.ndviRef >= 0.25) return '#eab308';
    return '#a16207';
  }
  const c = boundary.primaryCrops.toLowerCase();
  if (c.includes('coffee')) return '#15803d';
  if (c.includes('teff')) return '#ca8a04';
  if (c.includes('maize')) return '#0f766e';
  return '#64748b';
}

function droughtConditionTone(status?: string): {
  textClass: string;
  borderClass: string;
  bgClass: string;
} {
  const s = (status ?? '').toLowerCase();
  if (
    s.includes('severe') ||
    s.includes('extreme') ||
    s.includes('alert') ||
    s.includes('unavailable')
  ) {
    return {
      textClass: 'text-red-700',
      borderClass: 'border-red-200',
      bgClass: 'bg-red-50/40',
    };
  }
  if (
    s.includes('moderate') ||
    s.includes('abnormally') ||
    s.includes('watch') ||
    s.includes('rate')
  ) {
    return {
      textClass: 'text-amber-700',
      borderClass: 'border-amber-200',
      bgClass: 'bg-amber-50/40',
    };
  }
  if (s.includes('insufficient')) {
    return {
      textClass: 'text-slate-600',
      borderClass: 'border-slate-200',
      bgClass: 'bg-slate-50',
    };
  }
  return {
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-200',
    bgClass: 'bg-emerald-50/40',
  };
}

export function OverviewView({
  location,
  onChangeLocation,
  boundaries,
  onNavigateTab,
}: OverviewViewProps) {
  const onChangeLocationRef = useRef(onChangeLocation);
  onChangeLocationRef.current = onChangeLocation;

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const osmLayerRef = useRef<L.TileLayer | null>(null);
  const sentinelLayerRef = useRef<L.TileLayer | null>(null);
  const modisNdviLayerRef = useRef<L.TileLayer | null>(null);
  const boundaryGroupRef = useRef<L.LayerGroup | null>(null);
  const farmGroupRef = useRef<L.LayerGroup | null>(null);
  const pinMarkerRef = useRef<L.CircleMarker | null>(null);

  const [baseMap, setBaseMap] = useState<'osm' | 'sentinel2'>('osm');
  const [activeLayer, setActiveLayer] = useState<MapThemeLayer>('rainfall');
  const [layersMeta, setLayersMeta] = useState<SpatialLayerMetadata[]>([]);
  const [fullBoundaries, setFullBoundaries] = useState<AdminBoundaryRow[]>([]);
  const [farms, setFarms] = useState<FarmLocationRow[]>([]);

  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const hasMountedRef = useRef(false);

  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showAddFarm, setShowAddFarm] = useState<boolean>(false);
  const [farmName, setFarmName] = useState('');
  const [farmCrop, setFarmCrop] = useState('ጤፍ (ቁንጮ)');
  const [farmHectares, setFarmHectares] = useState(1.5);
  const [farmSoil, setFarmSoil] = useState('ዋልካ (ጥቁር አፈር)');
  const [savingFarm, setSavingFarm] = useState(false);
  const [farmFormMsg, setFarmFormMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
    return () => unsub();
  }, []);

  const fetchFarms = useCallback(async (currentUser: User | null) => {
    try {
      const headers: Record<string, string> = {};
      if (currentUser) {
        headers.Authorization = `Bearer ${await currentUser.getIdToken()}`;
      }
      const res = await fetch('/api/spatial/farms', { headers });
      if (res.ok) {
        const json = await res.json();
        setFarms(json.farms ?? []);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    fetchFarms(user);
  }, [user, fetchFarms]);

  useEffect(() => {
    let mounted = true;
    Promise.all([fetch('/api/spatial/layers'), fetch('/api/spatial/boundaries')])
      .then(async ([lRes, bRes]) => {
        if (mounted && lRes.ok) {
          const ld = await lRes.json();
          setLayersMeta(ld.layers ?? []);
        }
        if (mounted && bRes.ok) {
          const bd = await bRes.json();
          setFullBoundaries(bd.boundaries ?? []);
        }
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loadOverview = useCallback(
    (lat: number, lon: number, opts?: { forceRefresh?: boolean; immediate?: boolean }) => {
      overviewScheduler.scheduleFetch({
        lat,
        lon,
        forceRefresh: opts?.forceRefresh ?? false,
        immediate: opts?.immediate ?? false,
        fetcher: async (targetLat, targetLon, signal, force) => {
          const refreshQ = force ? '&refresh=1' : '';
          const [rainRes, droughtRes, inspectRes] = await Promise.allSettled([
            fetch(`/api/rainfall/forecast?lat=${targetLat}&lon=${targetLon}${refreshQ}`, { signal }),
            fetch(`/api/drought/monitor?lat=${targetLat}&lon=${targetLon}${refreshQ}`, { signal }),
            fetch(`/api/spatial/inspect?lat=${targetLat.toFixed(5)}&lon=${targetLon.toFixed(5)}`, {
              signal,
            }),
          ]);

          let forecast: ValidatedRainfallForecast | null = null;
          let forecastError: string | null = null;
          let verifiedLoc: VerifiedLocationInfo | null = null;

          if (rainRes.status === 'fulfilled') {
            const rJson = await rainRes.value.json();
            if (rainRes.value.ok && !rJson.unavailable && rJson.forecast) {
              forecast = rJson.forecast;
              verifiedLoc = rJson.location ?? verifiedLoc;
            } else {
              forecastError = rJson.error ?? `የዝናብ ትንበያ አይገኝም (HTTP ${rainRes.value.status})`;
            }
          } else {
            forecastError = 'የዝናብ ትንበያ አገልግሎት አልተገኘም።';
          }

          let assessment: MultiTypeDroughtAssessment | null = null;
          let spi3: SpiIndicatorResult | null = null;
          let soilRoot: SoilMoistureAnomalyResult | null = null;
          let droughtError: string | null = null;

          if (droughtRes.status === 'fulfilled') {
            const dJson = await droughtRes.value.json();
            if (droughtRes.value.ok && !dJson.unavailable && dJson.assessment) {
              assessment = dJson.assessment;
              spi3 =
                (dJson.indicators?.spi as SpiIndicatorResult[] | undefined)?.find(
                  (s) => s.timescaleMonths === 3
                ) ?? null;
              soilRoot = dJson.indicators?.soilMoisture?.rootZone ?? null;
              verifiedLoc = dJson.location ?? verifiedLoc;
            } else {
              droughtError = dJson.error ?? `የድርቅ መረጃ ለጊዜው አይገኝም (HTTP ${droughtRes.value.status})`;
            }
          } else {
            droughtError = 'የድርቅ ክትትል አገልግሎት አልተገኘም።';
          }

          const inspect =
            inspectRes.status === 'fulfilled' && inspectRes.value.ok
              ? ((await inspectRes.value.json()) as InspectSummary)
              : null;

          const payload: OverviewPayload = {
            location: verifiedLoc,
            forecast,
            forecastError,
            assessment,
            spi3,
            soilRoot,
            droughtError,
            inspect,
          };

          return {
            okToCache: Boolean(forecast && assessment),
            data: payload,
          };
        },
        onCacheHit: (cached) => {
          setLoading(false);
          setOverview(cached);
        },
        onStartNetwork: () => {
          setLoading(true);
        },
        onSuccess: (payload) => {
          setLoading(false);
          setOverview(payload);
        },
        onError: (_err, prev) => {
          setLoading(false);
          if (prev) {
            setOverview(prev);
          }
        },
      });
    },
    []
  );

  useEffect(() => {
    const isInitial = !hasMountedRef.current;
    hasMountedRef.current = true;
    loadOverview(location.lat, location.lon, { immediate: isInitial });
    return () => {
      overviewScheduler.cancelPending();
    };
  }, [location.lat, location.lon, loadOverview]);

  // Mount Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [9.145, 40.4897],
      zoom: 6,
      minZoom: 5,
      maxZoom: 16,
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

    const modisNdvi = L.tileLayer(
      'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_NDVI_8Day/default/2025-11-17/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png',
      { attribution: 'NASA GIBS MODIS NDVI', opacity: 0.65, maxNativeZoom: 9, maxZoom: 16 }
    );

    const bGroup = L.layerGroup().addTo(map);
    const fGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    osmLayerRef.current = osm;
    sentinelLayerRef.current = sentinel;
    modisNdviLayerRef.current = modisNdvi;
    boundaryGroupRef.current = bGroup;
    farmGroupRef.current = fGroup;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Math.round(e.latlng.lat * 10000) / 10000;
      const lon = Math.round(e.latlng.lng * 10000) / 10000;
      onChangeLocationRef.current({
        lat,
        lon,
        regionCode: '',
        zoneCode: '',
        woredaCode: '',
        label: `${lat.toFixed(4)}°ሰ, ${lon.toFixed(4)}°ም`,
      });
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const osm = osmLayerRef.current;
    const sentinel = sentinelLayerRef.current;
    if (!map || !osm || !sentinel) return;
    if (baseMap === 'osm') {
      if (map.hasLayer(sentinel)) map.removeLayer(sentinel);
      if (!map.hasLayer(osm)) osm.addTo(map);
    } else {
      if (map.hasLayer(osm)) map.removeLayer(osm);
      if (!map.hasLayer(sentinel)) sentinel.addTo(map);
    }
  }, [baseMap]);

  useEffect(() => {
    const map = mapRef.current;
    const modis = modisNdviLayerRef.current;
    if (!map || !modis) return;
    if (activeLayer === 'vegetation') {
      if (!map.hasLayer(modis)) modis.addTo(map);
    } else if (map.hasLayer(modis)) {
      map.removeLayer(modis);
    }
  }, [activeLayer]);

  useEffect(() => {
    const group = boundaryGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const regions = fullBoundaries.filter((b) => b.level === 'region');
    for (const boundary of regions) {
      try {
        const parsed = JSON.parse(boundary.geojson);
        const isSelected = boundary.code === location.regionCode;
        const layer = L.geoJSON(parsed, {
          style: {
            color: isSelected ? '#064e3b' : '#475569',
            weight: isSelected ? 2 : 1,
            fillColor: getBoundaryColor(boundary, activeLayer),
            fillOpacity: isSelected ? 0.34 : 0.18,
          },
        });
        layer.bindTooltip(
          `<strong>${boundary.localNameAm || amPlaceName(boundary.name, boundaries)}</strong> · ${amAgroZone(boundary.agroZone)}`,
          { sticky: true }
        );
        layer.on('click', (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e);
          const lat = Math.round(e.latlng.lat * 10000) / 10000;
          const lon = Math.round(e.latlng.lng * 10000) / 10000;
          onChangeLocationRef.current({
            lat,
            lon,
            regionCode: boundary.code,
            zoneCode: '',
            woredaCode: '',
            label: boundary.localNameAm || amPlaceName(boundary.name, boundaries),
          });
        });
        layer.addTo(group);
      } catch {
        // skip
      }
    }

    const towns = fullBoundaries.filter((b) => b.level === 'town');
    for (const town of towns) {
      const isSelected = town.code === location.woredaCode;
      const marker = L.circleMarker([town.centroidLat, town.centroidLon], {
        radius: isSelected ? 6 : 3.5,
        color: '#ffffff',
        weight: 1.2,
        fillColor: isSelected ? '#15803d' : '#334155',
        fillOpacity: 0.9,
      });
      marker.bindTooltip(`${town.localNameAm || amPlaceName(town.name, boundaries)} (${town.elevationM}ሜ)`, {
        direction: 'top',
      });
      marker.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        onChangeLocationRef.current({
          lat: town.centroidLat,
          lon: town.centroidLon,
          regionCode: town.parentCode ?? '',
          zoneCode: '',
          woredaCode: town.code,
          label: `${town.localNameAm || amPlaceName(town.name, boundaries)}፣ ${amPlaceName(town.regionName, boundaries)}`,
        });
      });
      marker.addTo(group);
    }
  }, [fullBoundaries, activeLayer, location.regionCode, location.woredaCode, boundaries]);

  useEffect(() => {
    const group = farmGroupRef.current;
    if (!group) return;
    group.clearLayers();
    for (const farm of farms) {
      const marker = L.circleMarker([farm.lat, farm.lon], {
        radius: farm.is_demonstration ? 5.5 : 7,
        color: '#ffffff',
        weight: 1.8,
        fillColor: farm.is_demonstration ? '#d97706' : '#15803d',
        fillOpacity: 0.95,
      });
      marker.bindPopup(
        `<strong>${amPlaceName(farm.name, boundaries)}</strong><br/>${amCropOrSoil(farm.crop)} · ${farm.hectares} ሄክታር`
      );
      marker.addTo(group);
    }
  }, [farms, boundaries]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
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
  }, [location.lat, location.lon]);

  async function handleSignIn() {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'በGoogle መግባት አልተሳካም');
    }
  }

  async function handleSaveFarm(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !farmName.trim()) return;
    setSavingFarm(true);
    setFarmFormMsg(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/spatial/farms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: farmName.trim(),
          crop: farmCrop,
          hectares: farmHectares,
          soilType: farmSoil,
          lat: location.lat,
          lon: location.lon,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ማሳውን ማስቀመጥ አልተሳካም');
      setFarms(data.farms ?? []);
      setFarmName('');
      setShowAddFarm(false);
      setFarmFormMsg('ማሳው በPostGIS ተቀምጧል።');
    } catch (err) {
      setFarmFormMsg(err instanceof Error ? err.message : 'ማሳውን ማስቀመጥ አልተሳካም');
    } finally {
      setSavingFarm(false);
    }
  }

  async function handleDeleteFarm(id: number) {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/spatial/farms/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setFarms(data.farms ?? []);
    }
  }

  const forecast = overview?.forecast;
  const spi3 = overview?.spi3;
  const assessment = overview?.assessment;
  const soilRoot = overview?.soilRoot;
  const inspectProviders = overview?.inspect?.providers;

  const pastArchiveDays = forecast ? forecast.dailySeries.filter((d) => !d.isForecast) : [];
  const recent7dMm =
    pastArchiveDays.length > 0
      ? Math.round(
          pastArchiveDays.reduce((s, d) => s + (d.precipitationSumMm ?? 0), 0) * 10
        ) / 10
      : inspectProviders?.openMeteo?.precip7dMm ?? null;

  const currentTempC = forecast?.hourlyForecast120h?.[0]?.temperature2mC ?? null;

  const droughtStatusLabel = assessment?.meteorological.status ?? (spi3?.droughtCategory ?? spi3?.classification);
  const droughtTone = droughtConditionTone(
    overview?.droughtError ? 'Unavailable' : droughtStatusLabel
  );
  const activeLegendMeta = layersMeta.find((l) => l.id === activeLayer) ?? null;
  const activeLegendAm = activeLegendMeta
    ? amLayerTitle(activeLegendMeta.id, activeLegendMeta.name, activeLegendMeta.unit)
    : null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">የአየር ንብረት አጠቃላይ እይታ</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ለተመረጠው የኢትዮጵያ አካባቢ የአሁኑ ሁኔታ፣ የሚጠበቅ ዝናብ እና የድርቅ ስጋት።
          </p>
        </div>
        {forecast && (
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            ተሻሽሏል {forecast.retrievedAt.slice(0, 16).replace('T', ' ')} UTC
          </span>
        )}
      </div>

      {/* Compact Location Selector */}
      <CompactLocationBar
        location={location}
        onChangeLocation={onChangeLocation}
        verifiedLocation={overview?.location ?? null}
        boundaries={boundaries}
        loading={loading}
        onRefresh={() => loadOverview(location.lat, location.lon, { forceRefresh: true, immediate: true })}
      />

      {/* Primary Split: Prominent Geographic Map + 3-Question Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Dominant Visual Anchor: Geographic Map */}
        <div className="lg:col-span-7 border border-slate-200 rounded-md bg-white overflow-hidden flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1" role="group" aria-label="የካርታ ንብርብር">
              {([
                { id: 'rainfall', label: 'ዝናብ' },
                { id: 'droughtRisk', label: 'የድርቅ ስጋት' },
                { id: 'vegetation', label: 'NDVI' },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveLayer(item.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    activeLayer === item.id
                      ? 'bg-emerald-800 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1" role="group" aria-label="መሠረታዊ ካርታ">
              <button
                type="button"
                onClick={() => setBaseMap('osm')}
                className={`px-2 py-1 text-xs rounded ${
                  baseMap === 'osm'
                    ? 'bg-emerald-800 text-white font-medium'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                ካርታ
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
                ሳተላይት
              </button>
            </div>
          </div>

          <div
            ref={mapContainerRef}
            data-testid="leaflet-ethiopia-map"
            className="w-full h-[380px] lg:h-[430px] z-0"
          />

          <div className="px-3.5 py-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>ዝናብ እና የድርቅ ስጋትን ለማየት በካርታው ላይ በፈለጉት ቦታ ይጫኑ</span>
            <span className="font-mono tabular-nums">
              {location.lat.toFixed(4)}°ሰ, {location.lon.toFixed(4)}°ም
            </span>
          </div>
        </div>

        {/* Right Summary Column: Answers the 3 Core Questions */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          {/* 1. WHAT IS EXPECTED? */}
          <div className="border border-emerald-200 bg-white rounded-md p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-emerald-900">ዛሬ የሚጠበቀው</span>
              <button
                type="button"
                onClick={() => onNavigateTab('rainfall')}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:text-emerald-950"
              >
                ትንበያ <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {loading && !forecast ? (
              <div className="h-12 bg-slate-100 rounded animate-pulse" />
            ) : forecast ? (
              <>
                <div className="flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-3xl font-semibold text-slate-900">
                    {forecast.todayExpectedRainfallMm !== null
                      ? forecast.todayExpectedRainfallMm.toFixed(1)
                      : 'አይገኝም'}
                  </span>
                  <span className="text-xs text-slate-500">ሚሜ ዛሬ</span>
                  <span className="ml-auto text-sm font-medium text-emerald-800">
                    {forecast.todayProbabilityPct !== null ? `${forecast.todayProbabilityPct}% እድል` : ''}
                  </span>
                </div>
                <p className="text-xs text-slate-600 font-mono tabular-nums">
                  የ5 ቀን የሚጠበቅ ድምር:{' '}
                  <strong className="text-slate-900">
                    {forecast.fiveDayExpectedTotalMm !== null
                      ? `${forecast.fiveDayExpectedTotalMm.toFixed(1)} ሚሜ`
                      : 'አይገኝም'}
                  </strong>
                </p>
              </>
            ) : (
              <p className="text-xs text-red-700">{overview?.forecastError ?? 'ትንበያ ለጊዜው አይገኝም።'}</p>
            )}
          </div>

          {/* 2. IS THERE A DROUGHT CONCERN? */}
          <div className={`border rounded-md p-5 space-y-2 ${droughtTone.borderClass} ${droughtTone.bgClass}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">የድርቅ ስጋት አለ?</span>
              <button
                type="button"
                onClick={() => onNavigateTab('drought')}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:text-emerald-950"
              >
                የድርቅ እይታ <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {loading && !assessment ? (
              <div className="h-12 bg-white/70 rounded animate-pulse" />
            ) : overview?.droughtError ? (
              <p className="text-xs text-amber-800">{amDynamicSummary(overview.droughtError)}</p>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <span className={`text-xl font-semibold ${droughtTone.textClass}`}>
                    {amDroughtStatus(droughtStatusLabel)}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-700">
                    SPI-3: {spi3?.available && spi3.value !== null ? spi3.value.toFixed(2) : 'አይገኝም'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {assessment?.meteorological.summary
                    ? amDynamicSummary(assessment.meteorological.summary)
                    : 'ታሪካዊ የዝናብ መነሻ ፍተሻ ተጠናቋል።'}
                </p>
              </>
            )}
          </div>

          {/* 3. WHAT IS HAPPENING NOW? */}
          <div className="border border-slate-200 bg-white rounded-md p-5 space-y-3">
            <span className="block text-xs font-medium text-slate-700">አሁን ምን እየሆነ ነው</span>
            <div className="grid grid-cols-2 gap-4 pt-1 border-t border-slate-100">
              <div>
                <div className="text-[11px] text-slate-500">ያለፈው የ7 ቀን ዝናብ</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {recent7dMm !== null ? `${recent7dMm} ሚሜ` : 'አይገኝም'}
                </div>
                {currentTempC !== null && (
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    ሙቀት: {currentTempC}°C
                  </div>
                )}
              </div>

              <div>
                <div className="text-[11px] text-slate-500">የሥር-ዞን የአፈር እርጥበት</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {soilRoot?.available && soilRoot.currentMeanM3M3 !== null
                    ? `${soilRoot.currentMeanM3M3} ሚ³/ሜ³`
                    : 'አይገኝም'}
                </div>
                {soilRoot?.available && (
                  <div className="text-[11px] text-slate-600">{amDroughtStatus(soilRoot.status)}</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Expandable Secondary Sections */}
      <div className="border border-slate-200 rounded-md overflow-hidden">
        <ExpandableSection
          title="የካርታ ንብርብሮች፣ መግለጫ እና የተቀመጡ ማሳዎች"
          summary={`${farms.length} የማሳ ቦታዎች · የካርታ ንብርብር መቆጣጠሪያ`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
            {/* Layer Switcher & Legend */}
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: 'rainfall', label: 'ዝናብ' },
                  { id: 'droughtRisk', label: 'የድርቅ ስጋት' },
                  { id: 'soil', label: 'አፈር' },
                  { id: 'vegetation', label: 'NDVI' },
                  { id: 'crops', label: 'የሰብል ቀጠናዎች' },
                ] as const).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setActiveLayer(l.id)}
                    className={`px-2.5 py-1 text-xs rounded border ${
                      activeLayer === l.id
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900 font-medium'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              {activeLegendMeta && activeLegendAm && (
                <div className="space-y-1.5 text-xs">
                  <div className="font-medium text-slate-800">
                    {activeLegendAm.name} ({activeLegendAm.unit})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {activeLegendMeta.legend.map((stop) => (
                      <div key={stop.label} className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-xs shrink-0 border border-slate-300"
                          style={{ backgroundColor: stop.color }}
                        />
                        <span className="text-slate-700 truncate">{amLayerStopLabel(stop.label)}</span>
                        <span className="text-slate-500 font-mono text-[11px] ml-auto">{stop.range}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Farm Pin Management */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-900">
                  የተቀመጡ የማሳ ቦታዎች ({farms.length})
                </span>
                <div className="flex items-center gap-2">
                  {user ? (
                    <button
                      type="button"
                      onClick={() => signOut(auth)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      ውጣ
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSignIn}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      ግባ
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAddFarm((p) => !p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-800 text-white text-xs font-medium hover:bg-emerald-900"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    ማሳ ጨምር
                  </button>
                </div>
              </div>

              {authError && <p className="text-xs text-red-700">{authError}</p>}
              {farmFormMsg && <p className="text-xs text-emerald-800">{farmFormMsg}</p>}

              {showAddFarm && (
                <form onSubmit={handleSaveFarm} className="p-3 border border-slate-200 rounded space-y-2 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="የማሳ ስም"
                      value={farmName}
                      onChange={(e) => setFarmName(e.target.value)}
                      className="rounded border border-slate-200 px-2.5 py-1.5 text-slate-900"
                    />
                    <input
                      type="text"
                      required
                      value={farmCrop}
                      onChange={(e) => setFarmCrop(e.target.value)}
                      className="rounded border border-slate-200 px-2.5 py-1.5 text-slate-900"
                    />
                    <input
                      type="number"
                      min={0.1}
                      step={0.1}
                      required
                      value={farmHectares}
                      onChange={(e) => setFarmHectares(Number(e.target.value) || 1)}
                      className="rounded border border-slate-200 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      required
                      value={farmSoil}
                      onChange={(e) => setFarmSoil(e.target.value)}
                      className="flex-1 rounded border border-slate-200 px-2.5 py-1.5 text-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={savingFarm || !user}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-800 text-white font-medium disabled:opacity-50"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      {user ? (savingFarm ? 'በማስቀመጥ ላይ...' : 'ቦታውን አስቀምጥ') : 'በቅድሚያ ይግቡ'}
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 max-h-44 overflow-y-auto text-xs">
                {farms.map((farm) => (
                  <div key={farm.id} className="py-1.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        mapRef.current?.setView([farm.lat, farm.lon], 10);
                        onChangeLocation({
                          lat: farm.lat,
                          lon: farm.lon,
                          regionCode: '',
                          zoneCode: '',
                          woredaCode: '',
                          label: amPlaceName(farm.name, boundaries),
                        });
                      }}
                      className="text-left hover:text-emerald-800 truncate"
                    >
                      <span className="font-medium text-slate-900">{amPlaceName(farm.name, boundaries)}</span>{' '}
                      <span className="text-slate-500">
                        · {amCropOrSoil(farm.crop)} ({farm.hectares} ሄክታር)
                      </span>
                    </button>
                    {!farm.is_demonstration && user && farm.owner_uid === user.uid && (
                      <button
                        type="button"
                        onClick={() => handleDeleteFarm(farm.id)}
                        aria-label={`${farm.name} ሰርዝ`}
                        className="text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ExpandableSection>

        <ExpandableSection
          title="ዝርዝር የአፈር፣ የአየር ንብረት እና የመረጃ ምንጮች"
          summary="ISRIC SoilGrids፣ NASA POWER፣ Open-Meteo እና የድንበር ማብራሪያ"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs">
            <div className="space-y-1">
              <div className="font-medium text-slate-900">ISRIC SoilGrids (0–5 ሴሜ)</div>
              {inspectProviders?.soilGrids.available ? (
                <div className="font-mono tabular-nums text-slate-600 space-y-0.5">
                  <div>pH: {inspectProviders.soilGrids.phWater ?? 'አይገኝም'}</div>
                  <div>
                    ሸክላ {inspectProviders.soilGrids.clayPct ?? 'አይገኝም'}% · አሸዋ{' '}
                    {inspectProviders.soilGrids.sandPct ?? 'አይገኝም'}%
                  </div>
                  <div>SOC: {inspectProviders.soilGrids.socGPerKg ?? 'አይገኝም'} ግ/ኪግ</div>
                </div>
              ) : (
                <p className="text-slate-500">
                  {inspectProviders?.soilGrids.error
                    ? amDynamicSummary(inspectProviders.soilGrids.error)
                    : 'የአፈር መረጃ ለጊዜው አይገኝም።'}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <div className="font-medium text-slate-900">NASA POWER የ30 ቀን መረጃ</div>
              {inspectProviders?.nasaPower.available ? (
                <div className="font-mono tabular-nums text-slate-600 space-y-0.5">
                  <div>
                    ሙቀት: {inspectProviders.nasaPower.meanTempC}°C · ዝናብ:{' '}
                    {inspectProviders.nasaPower.totalPrecipMm} ሚሜ
                  </div>
                  <div>እርጥበት: {inspectProviders.nasaPower.meanHumidityPct}%</div>
                  <div className="text-[11px] text-slate-500">
                    {amMonthLabel(inspectProviders.nasaPower.dataDateRange)}
                  </div>
                </div>
              ) : (
                <p className="text-slate-500">የNASA POWER ዕለታዊ መረጃ አይገኝም።</p>
              )}
            </div>

            <div className="space-y-1">
              <div className="font-medium text-slate-900">የአየር ንብረት ቀጠና እና ተቋማዊ ማስታወሻዎች</div>
              {overview?.inspect?.postgis?.nearestBoundary && (
                <p className="text-slate-600">
                  {amAgroZone(overview.inspect.postgis.nearestBoundary.agro_zone)} ·{' '}
                  {overview.inspect.postgis.nearestBoundary.elevation_m}ሜ ·{' '}
                  {amCropOrSoil(overview.inspect.postgis.nearestBoundary.primary_crops)}
                </p>
              )}
              <p className="text-[11px] text-slate-500">
                {amDynamicSummary(inspectProviders?.chirps.note)}{' '}
                {amDynamicSummary(inspectProviders?.emi.note)}
              </p>
            </div>
          </div>
        </ExpandableSection>
      </div>
    </div>
  );
}
