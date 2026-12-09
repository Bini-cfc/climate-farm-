import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ChevronDown,
  ChevronUp,
  Info,
  Layers,
  LogIn,
  LogOut,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { LanguageCode } from '../lib/agronomy';
import type {
  DataProvenanceType,
  NasaPowerSummary,
  SoilGridsSummary,
  SpatialLayerMetadata,
} from '../lib/climateProviders';

interface AdminBoundaryRow {
  id: number;
  code: string;
  name: string;
  localNameAm: string;
  localNameOm: string;
  localNameTi: string;
  level: 'region' | 'zone' | 'woreda' | 'town';
  parentCode: string | null;
  regionName: string;
  zoneName: string | null;
  woredaName: string | null;
  agroZone: string;
  elevationM: number;
  dominantSoil: string;
  soilPh: string;
  primaryCrops: string;
  ndviRef: number;
  droughtRiskClass: string;
  annualRainRefMm: number;
  isDemoBoundary: boolean;
  centroidLat: number;
  centroidLon: number;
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
  region_code: string | null;
  zone_code: string | null;
  woreda_code: string | null;
  is_demonstration: boolean;
  notes: string | null;
  owner_uid: string;
  owner_email: string;
  created_at: string;
}

interface InspectionResponse {
  coordinates: { lat: number; lon: number };
  inspectedAt: string;
  resolvedAdmin?: {
    regionName: string;
    regionSource: 'osm+postgis' | 'postgis';
    zoneName: string | null;
    zoneStatus: 'known' | 'unknown';
    zoneDisplay: string;
    nearestTownName: string;
    nearestTownDistanceKm: string | null;
    osmSettlement: string | null;
    osmWoreda: string | null;
  };
  postgis: {
    containingRegion: { code: string; name: string; is_demo_boundary: boolean } | null;
    resolvedRegion?: { code: string; name: string; is_demo_boundary: boolean } | null;
    containingZone: { code: string; name: string; agro_zone: string; elevation_m: number } | null;
    nearestTown?: {
      code: string;
      name: string;
      region_name: string;
      distance_km: string;
      agro_zone: string;
      elevation_m: number;
      dominant_soil: string;
      primary_crops: string;
      drought_risk_class: string;
      annual_rain_ref_mm: number;
      ndvi_ref: number;
    } | null;
    nearestBoundary: {
      code: string;
      name: string;
      level: string;
      distance_km: string;
      agro_zone: string;
      elevation_m: number;
      dominant_soil: string;
      primary_crops: string;
      drought_risk_class: string;
      annual_rain_ref_mm: number;
      ndvi_ref: number;
    } | null;
    nearbyFarms: Array<{
      id: number;
      name: string;
      crop: string;
      hectares: number;
      is_demonstration: boolean;
      distance_km: string;
    }>;
    spatialEngine: string;
  };
  providers: {
    nominatim?: {
      available: boolean;
      provider: string;
      regionName: string | null;
      settlementName: string | null;
      woredaOrCounty: string | null;
      osmZoneDistrict: string | null;
    };
    nasaPower: NasaPowerSummary;
    soilGrids: SoilGridsSummary;
    openMeteo: {
      available: boolean;
      provider: string;
      dataDateRange: string;
      lastUpdated: string;
      precip7dMm: number | null;
      et07dMm: number | null;
      meanMaxTempC: number | null;
    };
    chirps: {
      available: boolean;
      provider: string;
      dataDate: string;
      lastUpdated: string;
      provenance: DataProvenanceType;
      note: string;
    };
    emi: {
      available: boolean;
      provider: string;
      dataDate: string;
      lastUpdated: string;
      provenance: DataProvenanceType;
      note: string;
    };
    sentinel2: {
      available: boolean;
      provider: string;
      dataDate: string;
      lastUpdated: string;
      provenance: DataProvenanceType;
      note: string;
    };
  };
}

interface LeafletAgriMapProps {
  language: LanguageCode;
  onLocationSelect?: (lat: number, lon: number, label?: string) => void;
}

type LayerId = 'rainfall' | 'droughtRisk' | 'soil' | 'vegetation' | 'crops';
type BaseMapId = 'osm' | 'sentinel2';
type MobilePane = 'map' | 'layers' | 'inspect';

const SHORT_LAYER_NAMES: Record<LayerId, string> = {
  rainfall: 'Rainfall',
  droughtRisk: 'Drought Risk',
  soil: 'Soil Properties',
  vegetation: 'Vegetation (NDVI)',
  crops: 'Crop Belts',
};

function provenanceDisplay(type: DataProvenanceType): { label: string; colorClass: string } {
  switch (type) {
    case 'real-external':
      return { label: 'Real External Data', colorClass: 'text-emerald-700' };
    case 'derived-model':
      return { label: 'Derived Model Index', colorClass: 'text-sky-700' };
    case 'demonstration':
      return { label: 'Demonstration Data', colorClass: 'text-amber-700' };
    default:
      return { label: 'Authorization Required', colorClass: 'text-rose-700' };
  }
}

function getBoundaryColor(boundary: AdminBoundaryRow, activeLayer: LayerId): string {
  if (activeLayer === 'rainfall') {
    if (boundary.annualRainRefMm > 1350) return '#1d4ed8';
    if (boundary.annualRainRefMm >= 950) return '#0284c7';
    if (boundary.annualRainRefMm >= 500) return '#38bdf8';
    return '#f59e0b';
  }
  if (activeLayer === 'droughtRisk') {
    if (boundary.droughtRiskClass === 'Low') return '#15803d';
    if (boundary.droughtRiskClass === 'Moderate') return '#eab308';
    if (boundary.droughtRiskClass === 'High') return '#ea580c';
    return '#dc2626';
  }
  if (activeLayer === 'soil') {
    const s = boundary.dominantSoil.toLowerCase();
    if (s.includes('vertisol')) return '#334155';
    if (s.includes('nitisol')) return '#b91c1c';
    if (s.includes('andosol')) return '#7c3aed';
    return '#d97706';
  }
  if (activeLayer === 'vegetation') {
    if (boundary.ndviRef >= 0.65) return '#14532d';
    if (boundary.ndviRef >= 0.45) return '#22c55e';
    if (boundary.ndviRef >= 0.25) return '#fde047';
    return '#a16207';
  }
  // crops
  const c = boundary.primaryCrops.toLowerCase();
  if (c.includes('coffee')) return '#15803d';
  if (c.includes('teff') && c.includes('wheat')) return '#ca8a04';
  if (c.includes('maize')) return '#2563eb';
  return '#db2777';
}

function localBoundaryName(b: AdminBoundaryRow, lang: LanguageCode): string {
  if (lang === 'am') return b.localNameAm;
  if (lang === 'om') return b.localNameOm;
  if (lang === 'ti') return b.localNameTi;
  return b.name;
}

export function LeafletAgriMap({ language, onLocationSelect }: LeafletAgriMapProps) {
  const onLocationSelectRef = useRef(onLocationSelect);
  onLocationSelectRef.current = onLocationSelect;
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const osmLayerRef = useRef<L.TileLayer | null>(null);
  const sentinelLayerRef = useRef<L.TileLayer | null>(null);
  const modisNdviLayerRef = useRef<L.TileLayer | null>(null);
  const boundaryLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const farmLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const inspectMarkerRef = useRef<L.CircleMarker | null>(null);
  const inspectSeqRef = useRef<number>(0);
  const inspectAbortRef = useRef<AbortController | null>(null);

  const [mobilePane, setMobilePane] = useState<MobilePane>('map');
  const [baseMap, setBaseMap] = useState<BaseMapId>('osm');
  const [enabledLayers, setEnabledLayers] = useState<Record<LayerId, boolean>>({
    rainfall: true,
    droughtRisk: false,
    soil: false,
    vegetation: false,
    crops: false,
  });
  const [activeLegendLayer, setActiveLegendLayer] = useState<LayerId>('rainfall');

  const [layersMeta, setLayersMeta] = useState<SpatialLayerMetadata[]>([]);
  const [boundaries, setBoundaries] = useState<AdminBoundaryRow[]>([]);
  const [farms, setFarms] = useState<FarmLocationRow[]>([]);

  const [selectedRegionCode, setSelectedRegionCode] = useState<string>('');
  const [selectedWoredaCode, setSelectedWoredaCode] = useState<string>('');

  const [clickedCoords, setClickedCoords] = useState<{ lat: number; lon: number }>({
    lat: 10.32,
    lon: 37.76,
  });
  const [inspection, setInspection] = useState<InspectionResponse | null>(null);
  const [inspectLoading, setInspectLoading] = useState<boolean>(false);
  const [inspectError, setInspectError] = useState<string | null>(null);

  // Optional progressive-disclosure toggles (hidden by default for clean readability)
  const [showLayerSources, setShowLayerSources] = useState<boolean>(false);
  const [showMoreMetrics, setShowMoreMetrics] = useState<boolean>(false);
  const [showDataNotices, setShowDataNotices] = useState<boolean>(false);
  const [showFarmsList, setShowFarmsList] = useState<boolean>(false);
  const [showLegend, setShowLegend] = useState<boolean>(true);

  // Firebase Auth & Add Farm state
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showAddFarm, setShowAddFarm] = useState<boolean>(false);
  const [farmName, setFarmName] = useState<string>('');
  const [farmCrop, setFarmCrop] = useState<string>('Teff (Quncho)');
  const [farmHectares, setFarmHectares] = useState<number>(1.5);
  const [farmSoil, setFarmSoil] = useState<string>('Vertisol (Walka Clay)');
  const [farmNotes, setFarmNotes] = useState<string>('');
  const [savingFarm, setSavingFarm] = useState<boolean>(false);
  const [farmFormMsg, setFarmFormMsg] = useState<string | null>(null);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsub();
  }, []);

  const fetchFarms = useCallback(async (currentUser: User | null) => {
    try {
      const headers: Record<string, string> = {};
      if (currentUser) {
        const token = await currentUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch('/api/spatial/farms', { headers });
      if (res.ok) {
        const data = await res.json();
        setFarms(data.farms ?? []);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  const inspectPoint = useCallback(async (lat: number, lon: number) => {
    const reqId = ++inspectSeqRef.current;
    inspectAbortRef.current?.abort();
    const controller = new AbortController();
    inspectAbortRef.current = controller;

    setClickedCoords({ lat, lon });
    setInspectLoading(true);
    setInspectError(null);
    try {
      const res = await fetch(
        `/api/spatial/inspect?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`,
        { signal: controller.signal }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to inspect coordinates');
      }
      if (reqId === inspectSeqRef.current) {
        setInspection(data);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (reqId === inspectSeqRef.current) {
        setInspectError(err instanceof Error ? err.message : 'Spatial inspection failed');
      }
    } finally {
      if (reqId === inspectSeqRef.current) {
        setInspectLoading(false);
      }
    }
  }, []);

  // Load spatial metadata + boundaries + initial point inspection
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [layersRes, boundsRes] = await Promise.all([
          fetch('/api/spatial/layers'),
          fetch('/api/spatial/boundaries'),
        ]);
        if (mounted && layersRes.ok) {
          const ld = await layersRes.json();
          setLayersMeta(ld.layers ?? []);
        }
        if (mounted && boundsRes.ok) {
          const bd = await boundsRes.json();
          setBoundaries(bd.boundaries ?? []);
        }
      } catch {
        // handled by empty UI fallback
      }
    })();
    inspectPoint(10.32, 37.76);
    return () => {
      mounted = false;
    };
  }, [inspectPoint]);

  useEffect(() => {
    fetchFarms(user);
  }, [user, fetchFarms]);

  // Mount Leaflet Map Once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [9.145, 40.4897],
      zoom: 6,
      minZoom: 5,
      maxZoom: 17,
      maxBounds: [
        [1.5, 30.0],
        [17.5, 51.0],
      ],
    });

    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const sentinel = L.tileLayer(
      'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2021_3857/default/g/{z}/{y}/{x}.jpg',
      {
        attribution: 'Copernicus Sentinel-2 cloudless by EOX',
        maxZoom: 14,
      }
    );

    const modisNdvi = L.tileLayer(
      'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_NDVI_8Day/default/2025-11-17/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png',
      {
        attribution: 'NASA GIBS MODIS Terra NDVI',
        opacity: 0.65,
        maxNativeZoom: 9,
        maxZoom: 16,
      }
    );

    const boundaryGroup = L.layerGroup().addTo(map);
    const farmGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    osmLayerRef.current = osm;
    sentinelLayerRef.current = sentinel;
    modisNdviLayerRef.current = modisNdvi;
    boundaryLayerGroupRef.current = boundaryGroup;
    farmLayerGroupRef.current = farmGroup;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Math.round(e.latlng.lat * 10000) / 10000;
      const lon = Math.round(e.latlng.lng * 10000) / 10000;
      inspectPoint(lat, lon);
      onLocationSelectRef.current?.(lat, lon);
      if (window.innerWidth < 1024) {
        setMobilePane('inspect');
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [inspectPoint]);

  // Handle Base Map Switching (OpenStreetMap vs Copernicus Sentinel-2)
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

  // Handle NASA GIBS MODIS NDVI Vegetation Raster Overlay
  useEffect(() => {
    const map = mapRef.current;
    const modis = modisNdviLayerRef.current;
    if (!map || !modis) return;

    if (enabledLayers.vegetation) {
      if (!map.hasLayer(modis)) modis.addTo(map);
    } else if (map.hasLayer(modis)) {
      map.removeLayer(modis);
    }
  }, [enabledLayers.vegetation]);

  // Recompute map resize when switching mobile tabs
  useEffect(() => {
    if (mobilePane === 'map' && mapRef.current) {
      setTimeout(() => mapRef.current?.invalidateSize(), 120);
    }
  }, [mobilePane]);

  // Render All 14 Region Polygons + Ethiopian Reference Town Pins
  useEffect(() => {
    const group = boundaryLayerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();

    const anyPolygonIndicatorEnabled =
      enabledLayers.rainfall ||
      enabledLayers.droughtRisk ||
      enabledLayers.soil ||
      enabledLayers.vegetation ||
      enabledLayers.crops;

    const targetCode = selectedWoredaCode || selectedRegionCode;

    // Show all 14 Ethiopian regions as base polygons
    const polygonBoundaries = boundaries.filter((b) => b.level === 'region');

    for (const boundary of polygonBoundaries) {
      try {
        const parsedGeo = JSON.parse(boundary.geojson);
        const isHighlighted = boundary.code === targetCode || boundary.code === selectedRegionCode;
        const fillColor = anyPolygonIndicatorEnabled
          ? getBoundaryColor(boundary, activeLegendLayer)
          : '#64748b';

        const layer = L.geoJSON(parsedGeo, {
          style: {
            color: isHighlighted ? '#0f172a' : '#475569',
            weight: isHighlighted ? 2.4 : 1.1,
            fillColor,
            fillOpacity: anyPolygonIndicatorEnabled ? (isHighlighted ? 0.42 : 0.24) : 0.06,
          },
        });

        layer.bindTooltip(
          `<strong>${localBoundaryName(boundary, language)}</strong><br/>${boundary.agroZone} · ${boundary.elevationM}m · ${boundary.dominantSoil}`,
          { sticky: true }
        );

        layer.on('click', (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e);
          const lat = Math.round(e.latlng.lat * 10000) / 10000;
          const lon = Math.round(e.latlng.lng * 10000) / 10000;
          inspectPoint(lat, lon);
          onLocationSelectRef.current?.(lat, lon, boundary.name);
          setSelectedRegionCode(boundary.code);
          setSelectedWoredaCode('');
        });

        layer.addTo(group);
      } catch {
        // Skip invalid GeoJSON
      }
    }

    // Render clickable reference town markers across all 14 Ethiopian regions
    const townMarkers = boundaries.filter(
      (b) =>
        b.level === 'town' &&
        (!selectedRegionCode || b.parentCode === selectedRegionCode)
    );
    for (const town of townMarkers) {
      const isSelectedTown = town.code === selectedWoredaCode;
      const marker = L.circleMarker([town.centroidLat, town.centroidLon], {
        radius: isSelectedTown ? 6.5 : 3.8,
        color: isSelectedTown ? '#0f172a' : '#ffffff',
        weight: isSelectedTown ? 2 : 1.2,
        fillColor: isSelectedTown ? '#0284c7' : '#334155',
        fillOpacity: isSelectedTown ? 0.95 : 0.78,
      });
      marker.bindTooltip(
        `<strong>${localBoundaryName(town, language)}</strong> (${town.regionName})<br/>${town.agroZone} · ${town.elevationM}m`,
        { direction: 'top' }
      );
      marker.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        setSelectedRegionCode(town.parentCode || '');
        setSelectedWoredaCode(town.code);
        inspectPoint(town.centroidLat, town.centroidLon);
        onLocationSelectRef.current?.(
          town.centroidLat,
          town.centroidLon,
          `${town.name}, ${town.regionName}`
        );
      });
      marker.addTo(group);
    }
  }, [
    boundaries,
    enabledLayers,
    activeLegendLayer,
    selectedRegionCode,
    selectedWoredaCode,
    language,
    inspectPoint,
  ]);

  // Render Farm Markers (User Saved Farms vs Demonstration Reference Plots)
  useEffect(() => {
    const group = farmLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    for (const farm of farms) {
      const marker = L.circleMarker([farm.lat, farm.lon], {
        radius: farm.is_demonstration ? 6.5 : 8,
        color: '#ffffff',
        weight: 2,
        fillColor: farm.is_demonstration ? '#d97706' : '#15803d',
        fillOpacity: 0.95,
      });

      const badgeText = farm.is_demonstration
        ? 'Demonstration Reference Plot'
        : 'Farmer Saved Plot (PostGIS)';

      marker.bindPopup(
        `<div style="min-width:190px;font-family:sans-serif;font-size:12px;">
          <div style="font-weight:600;color:#0f172a;margin-bottom:2px;">${farm.name}</div>
          <div style="font-size:11px;color:${farm.is_demonstration ? '#b45309' : '#15803d'};font-weight:600;margin-bottom:4px;">${badgeText}</div>
          <div>Crop: <strong>${farm.crop}</strong></div>
          <div>Area: ${farm.hectares} ha · Soil: ${farm.soil_type}</div>
          <div style="color:#64748b;margin-top:3px;">${farm.lat.toFixed(4)}°N, ${farm.lon.toFixed(4)}°E</div>
        </div>`
      );
      marker.addTo(group);
    }
  }, [farms]);

  // Update Inspection Crosshair Marker on Map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (inspectMarkerRef.current) {
      inspectMarkerRef.current.setLatLng([clickedCoords.lat, clickedCoords.lon]);
    } else {
      inspectMarkerRef.current = L.circleMarker([clickedCoords.lat, clickedCoords.lon], {
        radius: 9,
        color: '#0f172a',
        weight: 2.5,
        fillColor: '#38bdf8',
        fillOpacity: 0.45,
      }).addTo(map);
    }
  }, [clickedCoords]);

  const regions = useMemo(
    () =>
      boundaries
        .filter((b) => b.level === 'region')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [boundaries]
  );
  const towns = useMemo(
    () =>
      boundaries
        .filter(
          (b) =>
            (b.level === 'town' || b.level === 'woreda') &&
            (!selectedRegionCode || b.parentCode === selectedRegionCode)
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [boundaries, selectedRegionCode]
  );

  function focusBoundary(code: string) {
    const target = boundaries.find((b) => b.code === code);
    if (!target || !mapRef.current) return;
    if (target.level === 'town') {
      mapRef.current.setView([target.centroidLat, target.centroidLon], 10);
    } else {
      try {
        const geoLayer = L.geoJSON(JSON.parse(target.geojson));
        mapRef.current.fitBounds(geoLayer.getBounds(), { padding: [24, 24], maxZoom: 9 });
      } catch {
        mapRef.current.setView([target.centroidLat, target.centroidLon], 8);
      }
    }
    inspectPoint(target.centroidLat, target.centroidLon);
    onLocationSelectRef.current?.(
      target.centroidLat,
      target.centroidLon,
      target.level === 'town' ? `${target.name}, ${target.regionName}` : target.name
    );
  }

  function toggleLayer(id: LayerId) {
    setEnabledLayers((prev) => {
      const next = !prev[id];
      if (next) {
        setActiveLegendLayer(id);
      }
      return { ...prev, [id]: next };
    });
  }

  async function handleSignIn() {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed');
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  async function handleSaveFarm(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setFarmFormMsg('Please sign in with Google first to save your farm.');
      return;
    }
    if (!farmName.trim()) {
      setFarmFormMsg('Please enter a farm name.');
      return;
    }

    setSavingFarm(true);
    setFarmFormMsg(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/spatial/farms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: farmName.trim(),
          crop: farmCrop,
          hectares: farmHectares,
          soilType: farmSoil,
          lat: clickedCoords.lat,
          lon: clickedCoords.lon,
          notes: farmNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save farm location');
      }
      setFarms(data.farms ?? []);
      setFarmName('');
      setFarmNotes('');
      setShowAddFarm(false);
      setShowFarmsList(true);
      setFarmFormMsg(
        `Saved to PostGIS (${[
          data.resolvedAdmin?.region,
          data.resolvedAdmin?.nearestTown
            ? `Near ${data.resolvedAdmin.nearestTown} (${data.resolvedAdmin.nearestTownDistanceKm} km)`
            : null,
        ]
          .filter(Boolean)
          .join(' · ')}).`
      );
      inspectPoint(clickedCoords.lat, clickedCoords.lon);
    } catch (err) {
      setFarmFormMsg(err instanceof Error ? err.message : 'Could not save farm');
    } finally {
      setSavingFarm(false);
    }
  }

  async function handleDeleteFarm(id: number) {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/spatial/farms/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setFarms(data.farms ?? []);
      }
    } catch {
      // ignore transient error
    }
  }

  const activeLegendMeta =
    layersMeta.find((l) => l.id === activeLegendLayer) ?? layersMeta[0] ?? null;

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            Ethiopia Agricultural Map
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Click anywhere on the map to check rainfall, drought risk, soil, and nearest town
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-600 truncate max-w-[160px]">{user.email}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-xs font-medium"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowAddFarm(true);
              if (window.innerWidth < 1024) setMobilePane('inspect');
              setTimeout(() => {
                document.getElementById('farm-name-input')?.focus();
              }, 60);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-emerald-700 text-white hover:bg-emerald-800 text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Farm at Pin
          </button>
        </div>
      </div>

      {authError && (
        <div className="px-3 py-2 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {authError}
        </div>
      )}

      {/* Mobile Pane Toggle (< lg) */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg lg:hidden" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'map'}
          onClick={() => setMobilePane('map')}
          className={`px-2 py-2 text-[11px] sm:text-xs font-medium rounded-md whitespace-nowrap truncate ${
            mobilePane === 'map' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Map View
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'layers'}
          onClick={() => setMobilePane('layers')}
          className={`px-2 py-2 text-[11px] sm:text-xs font-medium rounded-md whitespace-nowrap truncate ${
            mobilePane === 'layers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Layers &amp; Admin
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'inspect'}
          onClick={() => setMobilePane('inspect')}
          className={`px-2 py-2 text-[11px] sm:text-xs font-medium rounded-md whitespace-nowrap truncate ${
            mobilePane === 'inspect' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Inspector
        </button>
      </div>

      {/* Main 3-Zone Geospatial Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 xl:grid-cols-[248px_minmax(0,1fr)_328px] gap-4 items-start">
        {/* Left Panel: Clean Region/Town Selector + Simple Layer Toggles */}
        <div
          className={`lg:col-span-3 xl:col-auto space-y-4 ${
            mobilePane === 'layers' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Region & Nearest Town Selector */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Location Finder
            </h3>

            <div>
              <label htmlFor="boundary-region" className="block text-xs font-medium text-slate-700 mb-1">
                Region ({regions.length})
              </label>
              <select
                id="boundary-region"
                value={selectedRegionCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setSelectedRegionCode(code);
                  setSelectedWoredaCode('');
                  if (code) {
                    focusBoundary(code);
                  } else {
                    mapRef.current?.setView([9.145, 40.4897], 6);
                  }
                }}
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
              >
                <option value="">All Ethiopian Regions ({regions.length})</option>
                {regions.map((r) => (
                  <option key={r.code} value={r.code}>
                    {localBoundaryName(r, language)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="boundary-woreda" className="block text-xs font-medium text-slate-700 mb-1">
                Nearest Town ({towns.length})
              </label>
              <select
                id="boundary-woreda"
                value={selectedWoredaCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setSelectedWoredaCode(code);
                  if (code) focusBoundary(code);
                }}
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
              >
                <option value="">All Towns ({towns.length})</option>
                {towns.map((w) => (
                  <option key={w.code} value={w.code}>
                    {localBoundaryName(w, language)} ({w.regionName.replace(' Region', '')})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Base Map & Analytical Layers Control */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-slate-700" />
                <h3 className="text-sm font-semibold text-slate-900">Map Layers</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLayerSources((prev) => !prev)}
                aria-expanded={showLayerSources}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 px-2 py-1 rounded border border-slate-200 bg-slate-50"
              >
                <Info className="w-3 h-3" />
                {showLayerSources ? 'Hide Info' : 'Layer Info'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Base map switcher">
              <button
                type="button"
                onClick={() => setBaseMap('osm')}
                className={`px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                  baseMap === 'osm'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                OSM Map
              </button>
              <button
                type="button"
                onClick={() => setBaseMap('sentinel2')}
                className={`px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                  baseMap === 'sentinel2'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Sentinel-2
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              {layersMeta.map((layer) => {
                const checked = enabledLayers[layer.id];
                const prov = provenanceDisplay(layer.provenance);
                const shortName = SHORT_LAYER_NAMES[layer.id as LayerId] ?? layer.name;
                return (
                  <div
                    key={layer.id}
                    className={`px-2.5 py-2 rounded-md border transition-colors ${
                      checked ? 'border-emerald-700/40 bg-emerald-50/30' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-900 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLayer(layer.id)}
                          className="accent-emerald-700 w-3.5 h-3.5 shrink-0"
                        />
                        <span>{shortName}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveLegendLayer(layer.id);
                          setShowLegend(true);
                        }}
                        className={`text-[11px] font-medium shrink-0 ${
                          activeLegendLayer === layer.id && showLegend
                            ? 'text-emerald-700 underline'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        Legend
                      </button>
                    </div>
                    {showLayerSources && (
                      <div className="mt-1.5 pl-5.5 text-[11px] text-slate-500 space-y-0.5 border-t border-slate-100 pt-1.5">
                        <div>Provider: {layer.provider}</div>
                        <div>Date: {layer.dataDate}</div>
                        <div className="font-mono tabular-nums">
                          Updated: {layer.lastUpdated.slice(0, 19).replace('T', ' ')}Z
                        </div>
                        <div className={`font-medium ${prov.colorClass}`}>{prov.label}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center Viewport: Interactive Leaflet Map + Compact Legend */}
        <div
          className={`lg:col-span-5 xl:col-auto space-y-3 ${
            mobilePane === 'map' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div
              ref={mapContainerRef}
              data-testid="leaflet-ethiopia-map"
              className="w-full h-[460px] lg:h-[580px] z-0"
            />
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                Pin: {clickedCoords.lat.toFixed(4)}°N, {clickedCoords.lon.toFixed(4)}°E
              </span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-700 inline-block" />
                  Saved Farm
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
                  Demo Plot
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-slate-700 inline-block" />
                  Town
                </span>
              </div>
            </div>
          </div>

          {/* Concise Dynamic Legend */}
          {activeLegendMeta && showLegend && (
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  Legend · {activeLegendMeta.name}
                </h3>
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-mono text-slate-500">
                    {activeLegendMeta.unit}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowLegend(false)}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-900"
                  >
                    Hide
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                {activeLegendMeta.legend.map((stop) => (
                  <div key={stop.label} className="flex items-center gap-2 text-xs min-w-0">
                    <span
                      className="w-3 h-3 rounded-xs shrink-0 border border-slate-300"
                      style={{ backgroundColor: stop.color }}
                    />
                    <span className="font-medium text-slate-800 truncate">{stop.label}</span>
                    <span className="text-slate-500 font-mono text-[11px] ml-auto whitespace-nowrap shrink-0">
                      {stop.range}
                    </span>
                  </div>
                ))}
              </div>
              {showLayerSources && (
                <p className="text-[11px] text-slate-500 pt-1.5 border-t border-slate-100">
                  {activeLegendMeta.description} · Source: {activeLegendMeta.provider}
                </p>
              )}
            </div>
          )}

          {activeLegendMeta && !showLegend && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowLegend(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Show Legend ({SHORT_LAYER_NAMES[activeLegendLayer]})
              </button>
            </div>
          )}
        </div>

        {/* Right Panel: Clicked Location Intelligence + Save Farm + Farm List */}
        <div
          className={`lg:col-span-4 xl:col-auto space-y-4 ${
            mobilePane === 'inspect' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Save Farm Location Form */}
          {showAddFarm && (
            <form
              data-testid="add-farm-form"
              onSubmit={handleSaveFarm}
              className="bg-white border border-emerald-700/40 rounded-lg p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Save Farm Location (PostGIS)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddFarm(false)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              </div>

              <div className="text-xs font-mono tabular-nums text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200">
                Pin Coordinates: {clickedCoords.lat.toFixed(5)}°N, {clickedCoords.lon.toFixed(5)}°E
              </div>

              <div>
                <label htmlFor="farm-name-input" className="block text-xs font-medium text-slate-700 mb-1">
                  Farm Plot Name
                </label>
                <input
                  id="farm-name-input"
                  type="text"
                  required
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  placeholder="e.g., Abebe Upper Terrace Teff"
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="farm-crop-input" className="block text-xs font-medium text-slate-700 mb-1">
                    Primary Crop
                  </label>
                  <input
                    id="farm-crop-input"
                    type="text"
                    required
                    value={farmCrop}
                    onChange={(e) => setFarmCrop(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-2.5 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="farm-ha-input" className="block text-xs font-medium text-slate-700 mb-1">
                    Area (ha)
                  </label>
                  <input
                    id="farm-ha-input"
                    type="number"
                    min={0.05}
                    step={0.1}
                    required
                    value={farmHectares}
                    onChange={(e) => setFarmHectares(Number(e.target.value) || 0.5)}
                    className="w-full rounded-md border border-slate-200 px-2.5 py-2 text-xs font-mono tabular-nums text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="farm-soil-input" className="block text-xs font-medium text-slate-700 mb-1">
                  Observed Soil Class
                </label>
                <input
                  id="farm-soil-input"
                  type="text"
                  required
                  value={farmSoil}
                  onChange={(e) => setFarmSoil(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-2.5 py-2 text-xs text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="farm-notes-input" className="block text-xs font-medium text-slate-700 mb-1">
                  Notes
                </label>
                <input
                  id="farm-notes-input"
                  type="text"
                  value={farmNotes}
                  onChange={(e) => setFarmNotes(e.target.value)}
                  placeholder="Optional irrigation or slope notes"
                  className="w-full rounded-md border border-slate-200 px-2.5 py-2 text-xs text-slate-900"
                />
              </div>

              {!user ? (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in with Google to Save Farm
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={savingFarm}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-60"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {savingFarm ? 'Saving to PostGIS...' : 'Save Farm Location'}
                </button>
              )}

              {farmFormMsg && (
                <div className="text-xs text-slate-700 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200">
                  {farmFormMsg}
                </div>
              )}
            </form>
          )}

          {/* Clean Location Summary Card + Optional Expandable Buttons */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5">
            <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">
                Location Summary
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {clickedCoords.lat.toFixed(3)}°N, {clickedCoords.lon.toFixed(3)}°E
              </span>
            </div>

            {inspectLoading && (
              <div className="space-y-2 animate-pulse">
                <div className="h-4 bg-slate-100 rounded w-3/4" />
                <div className="h-16 bg-slate-100 rounded" />
                <div className="h-14 bg-slate-100 rounded" />
              </div>
            )}

            {inspectError && (
              <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {inspectError}
              </div>
            )}

            {!inspectLoading && inspection && (
              <div className="space-y-3 text-xs">
                {/* Concise Place Summary */}
                <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1 text-slate-700">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-slate-500">Region</span>
                    <strong className="text-slate-900 text-right">
                      {inspection.resolvedAdmin?.regionName ??
                        inspection.postgis.resolvedRegion?.name ??
                        inspection.postgis.containingRegion?.name ??
                        'Ethiopia'}
                    </strong>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-slate-500">Nearest Town</span>
                    <strong className="text-slate-900 text-right">
                      {inspection.postgis.nearestTown
                        ? `${inspection.postgis.nearestTown.name} (${inspection.postgis.nearestTown.distance_km} km)`
                        : inspection.resolvedAdmin?.nearestTownName ?? 'N/A'}
                    </strong>
                  </div>
                  {inspection.postgis.nearestBoundary && (
                    <div className="text-[11px] text-slate-500 pt-1.5 mt-1 border-t border-slate-200">
                      {inspection.postgis.nearestBoundary.agro_zone} ·{' '}
                      {inspection.postgis.nearestBoundary.elevation_m}m ·{' '}
                      {inspection.postgis.nearestBoundary.primary_crops}
                    </div>
                  )}
                </div>

                {/* Essential At-a-Glance Indicators */}
                <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                  <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                    <span className="block text-[10px] font-sans text-slate-500">
                      30d Temp / Rain
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {inspection.providers.nasaPower.available
                        ? `${inspection.providers.nasaPower.meanTempC}°C · ${inspection.providers.nasaPower.totalPrecipMm}mm`
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                    <span className="block text-[10px] font-sans text-slate-500">
                      7d Rain / ETo
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {inspection.providers.openMeteo.available
                        ? `${inspection.providers.openMeteo.precip7dMm} / ${inspection.providers.openMeteo.et07dMm}mm`
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                    <span className="block text-[10px] font-sans text-slate-500">
                      Topsoil pH (0–5 cm)
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {inspection.providers.soilGrids.available
                        ? inspection.providers.soilGrids.phWater ?? 'N/A'
                        : 'Masked pixel'}
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                    <span className="block text-[10px] font-sans text-slate-500">
                      7d Max Temp
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {inspection.providers.openMeteo.available
                        ? `${inspection.providers.openMeteo.meanMaxTempC} °C`
                        : 'N/A'}
                    </span>
                  </div>
                </div>

                {/* Optional Detail Toggle Buttons */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowMoreMetrics((prev) => !prev)}
                    aria-expanded={showMoreMetrics}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {showMoreMetrics ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        Hide Climate &amp; Soil
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        More Climate &amp; Soil
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowDataNotices((prev) => !prev)}
                    aria-expanded={showDataNotices}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {showDataNotices ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        Hide Sources
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        Sources &amp; Notices
                      </>
                    )}
                  </button>
                </div>

                {/* Optional Expanded Soil & Climate Breakdown */}
                {showMoreMetrics && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-100">
                    {inspection.providers.nasaPower.available && (
                      <div className="bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1">
                        <div className="font-medium text-slate-800">NASA POWER Details</div>
                        <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums text-[11px] text-slate-700">
                          <div>Humidity: {inspection.providers.nasaPower.meanHumidityPct}%</div>
                          <div>Solar: {inspection.providers.nasaPower.meanSolarWm2} MJ/m²/d</div>
                          <div className="col-span-2 font-sans text-[10px] text-slate-500">
                            Window: {inspection.providers.nasaPower.dataDateRange}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1">
                      <div className="font-medium text-slate-800">ISRIC SoilGrids (0–5 cm)</div>
                      {inspection.providers.soilGrids.available ? (
                        <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums text-[11px] text-slate-700">
                          <div>Clay: {inspection.providers.soilGrids.clayPct ?? 'N/A'}%</div>
                          <div>Sand: {inspection.providers.soilGrids.sandPct ?? 'N/A'}%</div>
                          <div>SOC: {inspection.providers.soilGrids.socGPerKg ?? 'N/A'} g/kg</div>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500">
                          {inspection.providers.soilGrids.error}
                        </div>
                      )}
                    </div>

                    {(inspection.resolvedAdmin?.osmSettlement || inspection.resolvedAdmin?.osmWoreda) && (
                      <div className="text-[11px] text-slate-600 px-1">
                        OSM Place:{' '}
                        {[inspection.resolvedAdmin.osmSettlement, inspection.resolvedAdmin.osmWoreda]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                )}

                {/* Optional Data Sources & Institutional Notices */}
                {showDataNotices && (
                  <div className="space-y-2 pt-2 border-t border-slate-100 text-[11px]">
                    <div className="p-2 rounded bg-slate-50 border border-slate-200">
                      <div className="flex justify-between font-medium text-slate-800">
                        <span>CHIRPS Rainfall</span>
                        <span className="text-amber-700">
                          {inspection.providers.chirps.available ? 'Real Feed' : 'Reference Fallback'}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-0.5">{inspection.providers.chirps.note}</p>
                    </div>

                    <div className="p-2 rounded bg-slate-50 border border-slate-200">
                      <div className="flex justify-between font-medium text-slate-800">
                        <span>Ethiopian Meteorological Inst.</span>
                        <span
                          className={
                            inspection.providers.emi.available ? 'text-emerald-700' : 'text-rose-700'
                          }
                        >
                          {inspection.providers.emi.available ? 'Authorized' : 'Auth Required'}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-0.5">{inspection.providers.emi.note}</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Collapsible Saved & Demonstration Farm Locations List */}
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <button
              type="button"
              onClick={() => setShowFarmsList((prev) => !prev)}
              aria-expanded={showFarmsList}
              className="w-full flex items-center justify-between gap-2 text-left"
            >
              <span className="text-xs font-semibold text-slate-900">
                Farm Locations ({farms.length})
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                {showFarmsList ? (
                  <>
                    Hide <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Show <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </span>
            </button>

            {showFarmsList && (
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto mt-2.5 pt-2 border-t border-slate-100">
                {farms.map((farm) => (
                  <div
                    key={farm.id}
                    className="py-2 flex items-start justify-between gap-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        mapRef.current?.setView([farm.lat, farm.lon], 11);
                        inspectPoint(farm.lat, farm.lon);
                        onLocationSelectRef.current?.(farm.lat, farm.lon, farm.name);
                      }}
                      className="text-left min-w-0 flex-1 hover:text-emerald-700"
                    >
                      <div className="font-medium text-slate-900 truncate">{farm.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {farm.crop} · {farm.hectares} ha ·{' '}
                        <span
                          className={
                            farm.is_demonstration
                              ? 'text-amber-700 font-medium'
                              : 'text-emerald-700 font-medium'
                          }
                        >
                          {farm.is_demonstration ? 'Demo Plot' : 'Saved Farm'}
                        </span>
                      </div>
                    </button>
                    {!farm.is_demonstration && user && farm.owner_uid === user.uid && (
                      <button
                        type="button"
                        onClick={() => handleDeleteFarm(farm.id)}
                        aria-label={`Delete ${farm.name}`}
                        className="p-1 text-slate-400 hover:text-rose-700 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
