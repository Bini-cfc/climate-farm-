export type DataProvenanceType =
  | 'real-external'
  | 'derived-model'
  | 'demonstration'
  | 'unavailable-auth';

export interface LayerLegendStop {
  color: string;
  label: string;
  range: string;
}

export interface SpatialLayerMetadata {
  id: 'rainfall' | 'droughtRisk' | 'soil' | 'vegetation' | 'crops';
  name: string;
  provider: string;
  dataDate: string;
  lastUpdated: string;
  provenance: DataProvenanceType;
  provenanceLabel: string;
  unit: string;
  description: string;
  legend: LayerLegendStop[];
}

export interface NasaPowerSummary {
  available: boolean;
  provider: string;
  dataDateRange: string;
  lastUpdated: string;
  provenance: DataProvenanceType;
  meanTempC: number | null;
  meanMaxTempC: number | null;
  meanMinTempC: number | null;
  totalPrecipMm: number | null;
  meanHumidityPct: number | null;
  meanSolarWm2: number | null;
  observationDays: number;
  error?: string;
}

export interface SoilGridsSummary {
  available: boolean;
  provider: string;
  dataDate: string;
  lastUpdated: string;
  provenance: DataProvenanceType;
  phWater: number | null;
  clayPct: number | null;
  sandPct: number | null;
  socGPerKg: number | null;
  error?: string;
}

export interface ChirpsAndEmiStatus {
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
    tileUrl: string;
    note: string;
  };
}

export function parseNasaPowerPayload(
  payload: unknown,
  dateRange: string,
  fetchedAt: string
): NasaPowerSummary {
  try {
    const p = (payload as { properties?: { parameter?: Record<string, Record<string, number>> } })
      ?.properties?.parameter;
    if (!p) {
      throw new Error('Missing NASA POWER parameter object');
    }

    const filterValid = (record?: Record<string, number>) =>
      Object.values(record ?? {}).filter((v) => typeof v === 'number' && v > -900);

    const t2m = filterValid(p.T2M);
    const t2mMax = filterValid(p.T2M_MAX);
    const t2mMin = filterValid(p.T2M_MIN);
    const precip = filterValid(p.PRECTOTCORR);
    const rh = filterValid(p.RH2M);
    const solar = filterValid(p.ALLSKY_SFC_SW_DWN);

    if (t2m.length === 0 && precip.length === 0) {
      throw new Error('No valid NASA POWER daily values returned');
    }

    const avg = (arr: number[]) =>
      arr.length > 0 ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null;
    const sum = (arr: number[]) =>
      arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) * 10) / 10 : null;

    return {
      available: true,
      provider: 'NASA POWER Agroclimatology (MERRA-2 / CERES)',
      dataDateRange: dateRange,
      lastUpdated: fetchedAt,
      provenance: 'real-external',
      meanTempC: avg(t2m),
      meanMaxTempC: avg(t2mMax),
      meanMinTempC: avg(t2mMin),
      totalPrecipMm: sum(precip),
      meanHumidityPct: avg(rh),
      meanSolarWm2: avg(solar),
      observationDays: Math.max(t2m.length, precip.length),
    };
  } catch (err) {
    return {
      available: false,
      provider: 'NASA POWER Agroclimatology',
      dataDateRange: dateRange,
      lastUpdated: fetchedAt,
      provenance: 'unavailable-auth',
      meanTempC: null,
      meanMaxTempC: null,
      meanMinTempC: null,
      totalPrecipMm: null,
      meanHumidityPct: null,
      meanSolarWm2: null,
      observationDays: 0,
      error: err instanceof Error ? err.message : 'NASA POWER unavailable',
    };
  }
}

export function parseSoilGridsPayload(payload: unknown, fetchedAt: string): SoilGridsSummary {
  try {
    const layers = (
      payload as {
        properties?: {
          layers?: Array<{
            name: string;
            depths?: Array<{ values?: { mean?: number | null } }>;
          }>;
        };
      }
    )?.properties?.layers;

    if (!Array.isArray(layers) || layers.length === 0) {
      throw new Error('Missing SoilGrids layers');
    }

    const getVal = (name: string): number | null => {
      const layer = layers.find((l) => l.name === name);
      const raw = layer?.depths?.[0]?.values?.mean;
      return typeof raw === 'number' ? raw : null;
    };

    const phRaw = getVal('phh2o');
    const clayRaw = getVal('clay');
    const sandRaw = getVal('sand');
    const socRaw = getVal('soc');

    if (phRaw === null && clayRaw === null && sandRaw === null) {
      throw new Error('SoilGrids returned null topsoil values (water or masked pixel)');
    }

    return {
      available: true,
      provider: 'ISRIC SoilGrids v2.0 (250m Global Pedometrics)',
      dataDate: '2020 Reference Baseline (0–5 cm topsoil)',
      lastUpdated: fetchedAt,
      provenance: 'real-external',
      phWater: phRaw !== null ? Math.round((phRaw / 10) * 10) / 10 : null,
      clayPct: clayRaw !== null ? Math.round((clayRaw / 10) * 10) / 10 : null,
      sandPct: sandRaw !== null ? Math.round((sandRaw / 10) * 10) / 10 : null,
      socGPerKg: socRaw !== null ? Math.round((socRaw / 10) * 10) / 10 : null,
    };
  } catch (err) {
    return {
      available: false,
      provider: 'ISRIC SoilGrids v2.0',
      dataDate: 'N/A',
      lastUpdated: fetchedAt,
      provenance: 'unavailable-auth',
      phWater: null,
      clayPct: null,
      sandPct: null,
      socGPerKg: null,
      error: err instanceof Error ? err.message : 'SoilGrids unavailable',
    };
  }
}

export function buildSpatialLayersMetadata(fetchedAt: string): SpatialLayerMetadata[] {
  return [
    {
      id: 'rainfall',
      name: 'Historical & Seasonal Rainfall',
      provider: 'NASA POWER + Open-Meteo (CHIRPS Reference Baseline)',
      dataDate: '2025-11-01 – 2025-11-30 (Point API) · Annual Reference',
      lastUpdated: fetchedAt,
      provenance: 'real-external',
      provenanceLabel: 'Real API Point Data + Reference Polygons',
      unit: 'mm/year (polygons) · mm/30d (point)',
      description:
        'Polygon shading shows reference annual precipitation across Ethiopian zones; clicking any point fetches real NASA POWER & Open-Meteo rainfall.',
      legend: [
        { color: '#1d4ed8', label: 'Highland Wet Belt', range: '> 1,350 mm/yr' },
        { color: '#0284c7', label: 'Sub-Humid Midland', range: '950 – 1,350 mm/yr' },
        { color: '#38bdf8', label: 'Semi-Arid Rift', range: '500 – 949 mm/yr' },
        { color: '#f59e0b', label: 'Arid Lowland', range: '< 500 mm/yr' },
      ],
    },
    {
      id: 'droughtRisk',
      name: 'Agricultural Drought Risk',
      provider: 'ClimateFarm Moisture Index (Demonstration Zones + Live Deficit)',
      dataDate: 'Current Season Classification',
      lastUpdated: fetchedAt,
      provenance: 'derived-model',
      provenanceLabel: 'Derived Model Classification',
      unit: 'Risk Tier (Low – Severe)',
      description:
        'Combines seasonal moisture balance deficits and regional rainfall variability across Ethiopian woredas and zones.',
      legend: [
        { color: '#15803d', label: 'Low Risk', range: 'Surplus / Stable Moisture' },
        { color: '#eab308', label: 'Moderate Risk', range: 'Mild Dry-Spell Exposure' },
        { color: '#ea580c', label: 'High Risk', range: 'Belg/Kiremt Deficit Watch' },
        { color: '#dc2626', label: 'Severe Risk', range: 'Chronic Arid / El Niño Alert' },
      ],
    },
    {
      id: 'soil',
      name: 'Soil Characteristics',
      provider: 'ISRIC SoilGrids v2.0 (Point) + MoA Reference Soil Classes',
      dataDate: '2020 SoilGrids Baseline (0–5cm)',
      lastUpdated: fetchedAt,
      provenance: 'real-external',
      provenanceLabel: 'Real SoilGrids API + Reference Classes',
      unit: 'Soil Class & Topsoil pH',
      description:
        'Visualizes dominant Ethiopian soil groups (Vertisol, Nitisol, Andosol, Cambisol, Fluvisol) and queries ISRIC SoilGrids v2.0 on map click.',
      legend: [
        { color: '#334155', label: 'Vertisol (Walka Clay)', range: 'pH 6.4–7.6 · Slow Drain' },
        { color: '#b91c1c', label: 'Nitisol (Key Afer)', range: 'pH 5.2–6.2 · Acidic Red' },
        { color: '#7c3aed', label: 'Andosol (Volcanic)', range: 'pH 6.0–7.3 · High Porosity' },
        { color: '#d97706', label: 'Cambisol / Fluvisol', range: 'pH 6.3–8.3 · Loam / Silt' },
      ],
    },
    {
      id: 'vegetation',
      name: 'Vegetation Health (NDVI)',
      provider: 'NASA GIBS MODIS Terra 8-Day NDVI + Copernicus Sentinel-2',
      dataDate: '2025-11-17 (MODIS 8-Day Composite)',
      lastUpdated: fetchedAt,
      provenance: 'real-external',
      provenanceLabel: 'Real Satellite Raster Tiles',
      unit: 'NDVI (0.0 – 1.0)',
      description:
        'Streams live MODIS Terra 8-day Normalized Difference Vegetation Index raster tiles over Ethiopia alongside woreda NDVI references.',
      legend: [
        { color: '#14532d', label: 'Dense Canopy / Coffee Forest', range: 'NDVI 0.65 – 0.90' },
        { color: '#22c55e', label: 'Healthy Cropland', range: 'NDVI 0.45 – 0.64' },
        { color: '#fde047', label: 'Sparse / Ripening Grain', range: 'NDVI 0.25 – 0.44' },
        { color: '#a16207', label: 'Barren / Dry Scrub', range: 'NDVI < 0.25' },
      ],
    },
    {
      id: 'crops',
      name: 'Crop Distribution Belts',
      provider: 'ClimateFarm Demonstration Crop Reference (EIAR/CSA Synthesis)',
      dataDate: '2025/2026 Reference Cropping Systems',
      lastUpdated: fetchedAt,
      provenance: 'demonstration',
      provenanceLabel: 'Demonstration Reference Data',
      unit: 'Dominant Crop System',
      description:
        'Generalized demonstration belts showing primary staple and cash cropping systems across Ethiopian agro-ecological zones.',
      legend: [
        { color: '#15803d', label: 'Arabica Coffee & Enset', range: 'SW & Sidama Highlands' },
        { color: '#ca8a04', label: 'Teff & Bread Wheat Belt', range: 'Amhara & Central Highlands' },
        { color: '#2563eb', label: 'Maize & Rift Haricot', range: 'Rift & Tana Basins' },
        { color: '#db2777', label: 'Sorghum & Irrigated Basin', range: 'Tigray, Somali & Afar' },
      ],
    },
  ];
}

export interface NominatimReverseSummary {
  available: boolean;
  provider: string;
  regionName: string | null;
  isoCode: string | null;
  settlementName: string | null;
  woredaOrCounty: string | null;
  osmZoneDistrict: string | null;
  displayName: string | null;
}

const ISO_TO_ETHIOPIA_REGION: Record<string, string> = {
  'ET-AA': 'Addis Ababa',
  'ET-AF': 'Afar Region',
  'ET-AM': 'Amhara Region',
  'ET-BE': 'Benishangul-Gumuz Region',
  'ET-DD': 'Dire Dawa',
  'ET-GA': 'Gambela Region',
  'ET-HA': 'Harari Region',
  'ET-OR': 'Oromia Region',
  'ET-SI': 'Sidama Region',
  'ET-SO': 'Somali Region',
  'ET-SW': "South West Ethiopia Peoples' Region",
  'ET-TI': 'Tigray Region',
};

export function normalizeEthiopiaRegionName(
  rawState?: string | null,
  isoCode?: string | null
): string | null {
  if (isoCode && ISO_TO_ETHIOPIA_REGION[isoCode.toUpperCase()]) {
    return ISO_TO_ETHIOPIA_REGION[isoCode.toUpperCase()];
  }
  const s = (rawState ?? '').toLowerCase();
  if (!s) return null;
  if (s.includes('addis ababa') || s.includes('finfinnee')) return 'Addis Ababa';
  if (s.includes('dire dawa') || s.includes('dirree dhawaa')) return 'Dire Dawa';
  if (s.includes('harar')) return 'Harari Region';
  if (s.includes('afar')) return 'Afar Region';
  if (s.includes('amhara') || s.includes('amaaraa')) return 'Amhara Region';
  if (s.includes('benishangul') || s.includes('gumuz')) return 'Benishangul-Gumuz Region';
  if (s.includes('gambela')) return 'Gambela Region';
  if (s.includes('oromia') || s.includes('oromiyaa')) return 'Oromia Region';
  if (s.includes('sidama') || s.includes('sidaamaa')) return 'Sidama Region';
  if (s.includes('somali') || s.includes('somaalee')) return 'Somali Region';
  if (s.includes('tigray') || s.includes('tigraay')) return 'Tigray Region';
  if (s.includes('south west ethiopia')) return "South West Ethiopia Peoples' Region";
  if (s.includes('central ethiopia')) return 'Central Ethiopia Region';
  if (s.includes('south ethiopia')) return 'South Ethiopia Region';
  return null;
}

export function parseNominatimPayload(payload: unknown): NominatimReverseSummary {
  try {
    const obj = payload as {
      name?: string;
      display_name?: string;
      address?: {
        city?: string;
        town?: string;
        village?: string;
        hamlet?: string;
        suburb?: string;
        county?: string;
        state_district?: string;
        state?: string;
        country_code?: string;
        'ISO3166-2-lvl4'?: string;
      };
    };
    const addr = obj?.address;
    if (!addr || (addr.country_code && addr.country_code.toLowerCase() !== 'et')) {
      throw new Error('Outside Ethiopia or missing OSM address');
    }

    const isoCode = addr['ISO3166-2-lvl4'] ?? null;
    const regionName = normalizeEthiopiaRegionName(addr.state, isoCode);
    const settlementName =
      addr.town ?? addr.city ?? addr.village ?? addr.hamlet ?? addr.suburb ?? null;

    return {
      available: true,
      provider: 'OpenStreetMap Nominatim Reverse Geocode',
      regionName,
      isoCode,
      settlementName,
      woredaOrCounty: addr.county ?? null,
      osmZoneDistrict: addr.state_district ?? null,
      displayName: obj.display_name ?? null,
    };
  } catch {
    return {
      available: false,
      provider: 'OpenStreetMap Nominatim Reverse Geocode',
      regionName: null,
      isoCode: null,
      settlementName: null,
      woredaOrCounty: null,
      osmZoneDistrict: null,
      displayName: null,
    };
  }
}

export interface ResolvedAdminLocation {
  regionName: string;
  regionSource: 'osm+postgis' | 'postgis';
  zoneName: string | null;
  zoneStatus: 'known' | 'unknown';
  zoneDisplay: string;
  nearestTownName: string;
  nearestTownDistanceKm: string | null;
  osmSettlement: string | null;
  osmWoreda: string | null;
}

export function resolveAdminContext(input: {
  postgisRegionName?: string | null;
  postgisZoneName?: string | null;
  postgisNearestTownName?: string | null;
  postgisNearestTownDistanceKm?: string | null;
  nominatim: NominatimReverseSummary;
}): ResolvedAdminLocation {
  const nearestTownName =
    input.postgisNearestTownName ??
    input.nominatim.settlementName ??
    'Nearest Ethiopian Center';
  const nearestTownDistanceKm = input.postgisNearestTownDistanceKm ?? null;

  // Zones across Ethiopia are mostly unknown unless explicitly mapped in PostGIS
  const zoneName = input.postgisZoneName ?? null;
  const zoneStatus: 'known' | 'unknown' = zoneName ? 'known' : 'unknown';
  const zoneDisplay = zoneName
    ? zoneName
    : `Unknown — using nearest town (${nearestTownName}${
        nearestTownDistanceKm ? `, ${nearestTownDistanceKm} km` : ''
      })`;

  const regionName =
    input.nominatim.regionName ??
    input.postgisRegionName ??
    'Ethiopia';

  return {
    regionName,
    regionSource: input.nominatim.regionName ? 'osm+postgis' : 'postgis',
    zoneName,
    zoneStatus,
    zoneDisplay,
    nearestTownName,
    nearestTownDistanceKm,
    osmSettlement: input.nominatim.settlementName,
    osmWoreda: input.nominatim.woredaOrCounty,
  };
}

