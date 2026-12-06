import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  ETHIOPIA_REGIONS,
  ETHIOPIA_CROPS,
  ETHIOPIA_SOILS,
  buildBaselineWeatherSeries,
  calculateCropSuitability,
  computeWaterBalanceSummary,
  getEthiopianSeason,
  type DailyWeatherPoint,
  type LanguageCode,
  type WaterBalanceSummary,
} from './src/lib/agronomy.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createFarmLocation,
  deleteFarmLocation,
  inspectPointInPostGIS,
  listAdminBoundaries,
  listFarmLocations,
} from './src/db/spatial.ts';
import {
  buildSpatialLayersMetadata,
  parseNasaPowerPayload,
  parseNominatimPayload,
  parseSoilGridsPayload,
  resolveAdminContext,
} from './src/lib/climateProviders.ts';

const PORT = 3000;
const CACHE_TTL_MS = 10 * 60 * 1000;

interface CachedWeather {
  timestamp: number;
  source: 'open-meteo-live' | 'climatology-baseline';
  daily: DailyWeatherPoint[];
  summary: WaterBalanceSummary;
  notice?: string;
}

export interface FarmPlotRecord {
  id: string;
  createdAt: string;
  regionId: string;
  regionName: string;
  cropId: string;
  soilId: string;
  hectares: number;
  suitabilityScore: number;
  suitabilityRating: string;
  projectedYieldTonsPerHa: number;
  notes: string;
}

const weatherCache = new Map<string, CachedWeather>();

const DATA_DIR = path.resolve(process.cwd(), 'data');
const PLOTS_FILE = path.join(DATA_DIR, 'plots.json');
const IMAGES_DIR = path.resolve(process.cwd(), 'src/assets/images');

const SEED_PLOTS: FarmPlotRecord[] = [
  {
    id: 'plot-gojjam-01',
    createdAt: '2026-12-01T08:30:00Z',
    regionId: 'debre-markos',
    regionName: 'Debre Markos',
    cropId: 'teff',
    soilId: 'vertisol',
    hectares: 2.5,
    suitabilityScore: 91,
    suitabilityRating: 'Optimal',
    projectedYieldTonsPerHa: 2.05,
    notes: 'Broad-bed furrows prepared; Quncho teff seed certified by East Gojjam co-op.',
  },
  {
    id: 'plot-jimma-02',
    createdAt: '2026-12-02T10:15:00Z',
    regionId: 'jimma',
    regionName: 'Jimma',
    cropId: 'coffee',
    soilId: 'nitisol',
    hectares: 1.8,
    suitabilityScore: 89,
    suitabilityRating: 'Optimal',
    projectedYieldTonsPerHa: 1.38,
    notes: 'Albizia shade canopy pruned to 45% light penetration; rust monitoring active.',
  },
  {
    id: 'plot-mekelle-03',
    createdAt: '2026-12-03T11:45:00Z',
    regionId: 'mekelle',
    regionName: 'Mekelle',
    cropId: 'wheat',
    soilId: 'cambisol',
    hectares: 3.0,
    suitabilityScore: 76,
    suitabilityRating: 'Suitable',
    projectedYieldTonsPerHa: 3.15,
    notes: 'Stone bunds reinforced before Belg moisture capture; Danda’a variety selected.',
  },
  {
    id: 'plot-adama-04',
    createdAt: '2026-12-04T07:20:00Z',
    regionId: 'adama',
    regionName: 'Adama',
    cropId: 'sorghum',
    soilId: 'andosol',
    hectares: 4.2,
    suitabilityScore: 84,
    suitabilityRating: 'Optimal',
    projectedYieldTonsPerHa: 2.94,
    notes: 'Tied-ridging and teff straw mulch applied for Rift Valley dry-spell resilience.',
  },
];

function ensurePlotsFile(): FarmPlotRecord[] {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PLOTS_FILE)) {
    fs.writeFileSync(PLOTS_FILE, JSON.stringify(SEED_PLOTS, null, 2), 'utf-8');
    return [...SEED_PLOTS];
  }
  try {
    const raw = fs.readFileSync(PLOTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...SEED_PLOTS];
  } catch {
    return [...SEED_PLOTS];
  }
}

function savePlotsFile(plots: FarmPlotRecord[]): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(PLOTS_FILE, JSON.stringify(plots, null, 2), 'utf-8');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please configure a valid key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function languageInstruction(code: LanguageCode): string {
  switch (code) {
    case 'am':
      return 'Write all text values in natural, clear Amharic (አማርኛ using Ge’ez script). Keep scientific crop/pathogen Latin names in parentheses where helpful.';
    case 'om':
      return 'Write all text values in natural, clear Afaan Oromo (Qubee orthography) using accurate Ethiopian agricultural terms.';
    case 'ti':
      return 'Write all text values in natural, clear Tigrinya (ትግርኛ using Ge’ez script). Keep scientific crop/pathogen Latin names in parentheses where helpful.';
    default:
      return 'Write all text values in clear, practical English tailored for Ethiopian agronomists and smallholder farmers.';
  }
}

async function fetchOpenMeteo(regionId: string): Promise<CachedWeather> {
  const region = ETHIOPIA_REGIONS.find((r) => r.id === regionId) ?? ETHIOPIA_REGIONS[0];
  const cached = weatherCache.get(region.id);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached;
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${region.lat}&longitude=${region.lon}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration,relative_humidity_2m_mean,wind_speed_10m_max` +
    `&timezone=Africa%2FAddis_Ababa&forecast_days=7`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP ${response.status}`);
    }

    const payload = (await response.json()) as {
      daily?: {
        time?: string[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_sum?: number[];
        et0_fao_evapotranspiration?: number[];
        relative_humidity_2m_mean?: number[];
        wind_speed_10m_max?: number[];
      };
    };

    const d = payload.daily;
    if (!d?.time || d.time.length === 0) {
      throw new Error('Malformed Open-Meteo daily payload');
    }

    const daily: DailyWeatherPoint[] = d.time.map((date, idx) => ({
      date,
      tempMaxC: Math.round((d.temperature_2m_max?.[idx] ?? region.meanTempC + 5) * 10) / 10,
      tempMinC: Math.round((d.temperature_2m_min?.[idx] ?? region.meanTempC - 5) * 10) / 10,
      precipitationMm: Math.round((d.precipitation_sum?.[idx] ?? 0) * 10) / 10,
      et0Mm: Math.round((d.et0_fao_evapotranspiration?.[idx] ?? 3.8) * 10) / 10,
      humidityPct: Math.round(d.relative_humidity_2m_mean?.[idx] ?? 60),
      windKmh: Math.round((d.wind_speed_10m_max?.[idx] ?? 11) * 10) / 10,
    }));

    const result: CachedWeather = {
      timestamp: Date.now(),
      source: 'open-meteo-live',
      daily,
      summary: computeWaterBalanceSummary(daily),
    };
    weatherCache.set(region.id, result);
    return result;
  } catch (err) {
    const fallbackDaily = buildBaselineWeatherSeries(region);
    const result: CachedWeather = {
      timestamp: Date.now(),
      source: 'climatology-baseline',
      daily: fallbackDaily,
      summary: computeWaterBalanceSummary(fallbackDaily),
      notice:
        err instanceof Error
          ? `Using regional climatology baseline (${err.message})`
          : 'Using regional climatology baseline',
    };
    weatherCache.set(region.id, result);
    return result;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'climatefarm-ai', timestamp: new Date().toISOString() });
  });

  // Live Climate & Evapotranspiration Telemetry
  app.get('/api/climate/live', async (req, res) => {
    const regionId = typeof req.query.regionId === 'string' ? req.query.regionId : 'debre-markos';
    const region = ETHIOPIA_REGIONS.find((r) => r.id === regionId);
    if (!region) {
      res.status(404).json({ error: `Unknown Ethiopian station: ${regionId}` });
      return;
    }

    const telemetry = await fetchOpenMeteo(region.id);
    const season = getEthiopianSeason(new Date());

    res.json({
      region,
      season,
      source: telemetry.source,
      fetchedAt: new Date(telemetry.timestamp).toISOString(),
      notice: telemetry.notice ?? null,
      daily: telemetry.daily,
      summary: telemetry.summary,
    });
  });

  // AI Climate-Smart Crop Advisory Endpoint
  app.post('/api/ai/advisory', async (req, res) => {
    try {
      const { regionId, cropId, soilId, hectares, goal, language } = req.body as {
        regionId?: string;
        cropId?: string;
        soilId?: string;
        hectares?: number;
        goal?: string;
        language?: LanguageCode;
      };

      const region = ETHIOPIA_REGIONS.find((r) => r.id === regionId) ?? ETHIOPIA_REGIONS[0];
      const crop = ETHIOPIA_CROPS.find((c) => c.id === cropId) ?? ETHIOPIA_CROPS[0];
      const soil = ETHIOPIA_SOILS.find((s) => s.id === soilId) ?? ETHIOPIA_SOILS[0];
      const lang: LanguageCode =
        language === 'am' || language === 'om' || language === 'ti' ? language : 'en';

      const telemetry = await fetchOpenMeteo(region.id);
      const suitability = calculateCropSuitability(region, crop, soil, telemetry.summary);
      const season = getEthiopianSeason(new Date());
      const safeHa = Math.max(0.25, Math.min(500, Number(hectares) || 1.5));

      const ai = getGeminiClient();
      const prompt = [
        `You are an elite Ethiopian Agricultural Research Institute (EIAR) climate-smart agronomist.`,
        `Analyze the following farm decision request and produce practical, field-ready guidance.`,
        ``,
        `Station: ${region.name} (${region.adminRegion}), Elevation ${region.elevationM}m (${region.agroZone} zone), Annual Rain ${region.annualRainfallMm}mm.`,
        `Current Ethiopian Season: ${season.season} (${season.monthsLabel}).`,
        `7-Day Telemetry: Rain=${telemetry.summary.totalPrecip7dMm}mm, ETo=${telemetry.summary.totalEt07dMm}mm, Net Balance=${telemetry.summary.netBalanceMm}mm, Mean Max=${telemetry.summary.avgTempMaxC}°C, Mean Min=${telemetry.summary.avgTempMinC}°C, Humidity=${telemetry.summary.avgHumidityPct}%, Risk=${telemetry.summary.status}.`,
        `Target Crop: ${crop.id} (${crop.scientificName}, varieties: ${crop.varieties}).`,
        `Soil Profile: ${soil.id} (${soil.localName}, drainage: ${soil.drainage}, pH ${soil.phRange}).`,
        `Farm Area: ${safeHa} hectares. Management Priority: ${goal || 'Maximize resilient yield under variable rainfall'}.`,
        `Quantitative Suitability Score: ${suitability.score}/100 (${suitability.rating}). Flags: ${suitability.riskFlags.join('; ') || 'None'}.`,
        ``,
        languageInstruction(lang),
        `Include concrete Ethiopian agronomic specifics (e.g., NPSB / Urea split rates in kg/ha, Broad-Bed Furrow or tied-ridging if appropriate, local variety selection, and Kiremt/Belg timing).`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveBrief: { type: Type.STRING },
              sowingWindow: { type: Type.STRING },
              soilNutrientPlan: { type: Type.STRING },
              waterManagement: { type: Type.STRING },
              pestAndClimateWatch: { type: Type.STRING },
              expectedYieldRange: { type: Type.STRING },
              actionChecklist: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'executiveBrief',
              'sowingWindow',
              'soilNutrientPlan',
              'waterManagement',
              'pestAndClimateWatch',
              'expectedYieldRange',
              'actionChecklist',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        suitability,
        telemetrySummary: telemetry.summary,
        advisory: parsed,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate AI advisory';
      res.status(500).json({ error: message });
    }
  });

  // Multimodal Crop Pathology Vision Endpoint
  app.post('/api/ai/diagnose', async (req, res) => {
    try {
      const { imageBase64, mimeType, sampleFilename, cropId, regionId, symptoms, language } =
        req.body as {
          imageBase64?: string;
          mimeType?: string;
          sampleFilename?: string;
          cropId?: string;
          regionId?: string;
          symptoms?: string;
          language?: LanguageCode;
        };

      let encodedImage = imageBase64;
      let resolvedMime = mimeType || 'image/jpeg';

      if (!encodedImage && sampleFilename) {
        const safeName = path.basename(sampleFilename);
        const fullPath = path.join(IMAGES_DIR, safeName);
        if (!fs.existsSync(fullPath)) {
          res.status(404).json({ error: 'Sample specimen image not found' });
          return;
        }
        encodedImage = fs.readFileSync(fullPath).toString('base64');
        resolvedMime = safeName.endsWith('.png') ? 'image/png' : 'image/jpeg';
      }

      if (!encodedImage) {
        res.status(400).json({ error: 'Please select a sample specimen or upload a crop photo.' });
        return;
      }

      const region = ETHIOPIA_REGIONS.find((r) => r.id === regionId) ?? ETHIOPIA_REGIONS[0];
      const crop = ETHIOPIA_CROPS.find((c) => c.id === cropId);
      const lang: LanguageCode =
        language === 'am' || language === 'om' || language === 'ti' ? language : 'en';
      const telemetry = await fetchOpenMeteo(region.id);

      const ai = getGeminiClient();
      const prompt = [
        `You are a senior East African plant pathologist and crop health specialist.`,
        `Inspect the provided crop/leaf photograph carefully and diagnose whether the plant is healthy or showing disease/nutrient/pest stress.`,
        `Context: Ethiopian station ${region.name} (${region.elevationM}m, ${region.agroZone}), recent humidity ${telemetry.summary.avgHumidityPct}%, 7-day rain ${telemetry.summary.totalPrecip7dMm}mm, mean max temp ${telemetry.summary.avgTempMaxC}°C.`,
        crop ? `Suspected Crop: ${crop.id} (${crop.scientificName}).` : '',
        symptoms ? `Farmer Observation: ${symptoms}` : '',
        languageInstruction(lang),
        `Be medically accurate, avoid fabricating symptoms not visible in the image, and prioritize actionable smallholder-accessible treatments alongside safety.`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: resolvedMime,
                data: encodedImage.replace(/^data:[^;]+;base64,/, ''),
              },
            },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              conditionName: { type: Type.STRING },
              pathogenOrCause: { type: Type.STRING },
              confidenceLabel: { type: Type.STRING },
              severity: { type: Type.STRING },
              climateTrigger: { type: Type.STRING },
              immediateActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              organicTreatments: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              preventionNextSeason: { type: Type.STRING },
            },
            required: [
              'conditionName',
              'pathogenOrCause',
              'confidenceLabel',
              'severity',
              'climateTrigger',
              'immediateActions',
              'organicTreatments',
              'preventionNextSeason',
            ],
          },
        },
      });

      const diagnosis = JSON.parse((response.text ?? '{}').trim());
      res.json({ diagnosis });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to diagnose specimen';
      res.status(500).json({ error: message });
    }
  });

  // Quick Contextual Extension Agronomist Q&A
  app.post('/api/ai/qa', async (req, res) => {
    try {
      const { question, regionId, cropId, language } = req.body as {
        question?: string;
        regionId?: string;
        cropId?: string;
        language?: LanguageCode;
      };

      if (!question || !question.trim()) {
        res.status(400).json({ error: 'Question cannot be empty.' });
        return;
      }

      const region = ETHIOPIA_REGIONS.find((r) => r.id === regionId) ?? ETHIOPIA_REGIONS[0];
      const crop = ETHIOPIA_CROPS.find((c) => c.id === cropId) ?? ETHIOPIA_CROPS[0];
      const lang: LanguageCode =
        language === 'am' || language === 'om' || language === 'ti' ? language : 'en';
      const telemetry = await fetchOpenMeteo(region.id);

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Farmer / Extension Question: ${question.trim()}`,
          `Location: ${region.name} (${region.adminRegion}, ${region.elevationM}m, ${region.agroZone}).`,
          `Crop Focus: ${crop.id} (${crop.scientificName}).`,
          `Live 7-Day Telemetry: Rain=${telemetry.summary.totalPrecip7dMm}mm, ETo=${telemetry.summary.totalEt07dMm}mm, Avg Max=${telemetry.summary.avgTempMaxC}°C, Risk=${telemetry.summary.status}.`,
          languageInstruction(lang),
          `Respond concisely in 3-5 practical sentences with concrete quantities or timings where relevant.`,
        ].join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({ answer: response.text ?? '' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to answer question';
      res.status(500).json({ error: message });
    }
  });

  // Farm Plot Ledger CRUD
  app.get('/api/plots', (_req, res) => {
    const plots = ensurePlotsFile();
    res.json({ plots });
  });

  app.post('/api/plots', (req, res) => {
    const { regionId, regionName, cropId, soilId, hectares, suitabilityScore, suitabilityRating, projectedYieldTonsPerHa, notes } =
      req.body as Partial<FarmPlotRecord>;

    if (!regionId || !cropId || !soilId) {
      res.status(400).json({ error: 'regionId, cropId, and soilId are required.' });
      return;
    }

    const plots = ensurePlotsFile();
    const record: FarmPlotRecord = {
      id: `plot-${Date.now()}`,
      createdAt: new Date().toISOString(),
      regionId,
      regionName: regionName || regionId,
      cropId,
      soilId,
      hectares: Number(hectares) || 1.0,
      suitabilityScore: Number(suitabilityScore) || 75,
      suitabilityRating: suitabilityRating || 'Suitable',
      projectedYieldTonsPerHa: Number(projectedYieldTonsPerHa) || 2.0,
      notes: (notes || '').slice(0, 280),
    };

    const updated = [record, ...plots];
    savePlotsFile(updated);
    res.status(201).json({ plot: record, plots: updated });
  });

  app.delete('/api/plots/:id', (req, res) => {
    const { id } = req.params;
    const plots = ensurePlotsFile();
    const updated = plots.filter((p) => p.id !== id);
    savePlotsFile(updated);
    res.json({ plots: updated });
  });

  // =========================================================================
  // PostGIS Spatial Intelligence & Multi-Provider Agricultural Map Endpoints
  // =========================================================================

  app.get('/api/spatial/layers', (_req, res) => {
    const now = new Date().toISOString();
    res.json({
      layers: buildSpatialLayersMetadata(now),
      baseMaps: [
        {
          id: 'osm',
          name: 'OpenStreetMap Standard',
          provider: 'OpenStreetMap Contributors',
          url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          attribution: '© OpenStreetMap contributors',
          provenance: 'real-external',
        },
        {
          id: 'sentinel2',
          name: 'Copernicus Sentinel-2 Cloudless',
          provider: 'EOX / Copernicus Sentinel-2 (ESA)',
          url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2021_3857/default/g/{z}/{y}/{x}.jpg',
          attribution: 'Sentinel-2 cloudless by EOX (Copernicus Sentinel data)',
          dataDate: '2021 Cloudless Mosaic',
          provenance: 'real-external',
        },
      ],
      vegetationOverlay: {
        id: 'modis-ndvi',
        name: 'MODIS Terra 8-Day NDVI',
        provider: 'NASA GIBS / EOSDIS',
        url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_NDVI_8Day/default/2025-11-17/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png',
        dataDate: '2025-11-17',
        lastUpdated: now,
        provenance: 'real-external',
      },
    });
  });

  app.get('/api/spatial/boundaries', async (_req, res) => {
    try {
      const boundaries = await listAdminBoundaries();
      res.json({
        boundaries,
        provenance: {
          type: 'demonstration',
          label: 'Generalized Administrative Extents (Demonstration Polygons)',
          provider: 'ClimateFarm Spatial Reference (PostGIS EPSG:4326)',
          lastUpdated: new Date().toISOString(),
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to load administrative boundaries';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/spatial/farms', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const farms = await listFarmLocations(req.user?.uid);
      res.json({
        farms,
        authenticatedUid: req.user?.uid ?? null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load farm locations';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/spatial/farms', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { name, crop, hectares, soilType, lat, lon, notes } = req.body as {
        name?: string;
        crop?: string;
        hectares?: number;
        soilType?: string;
        lat?: number;
        lon?: number;
        notes?: string;
      };

      const parsedLat = Number(lat);
      const parsedLon = Number(lon);
      const parsedHa = Number(hectares);

      if (!name?.trim() || !crop?.trim() || !soilType?.trim()) {
        res.status(400).json({ error: 'Farm name, crop, and soil type are required.' });
        return;
      }
      if (
        !Number.isFinite(parsedLat) ||
        !Number.isFinite(parsedLon) ||
        parsedLat < 3.0 ||
        parsedLat > 15.5 ||
        parsedLon < 32.5 ||
        parsedLon > 48.5
      ) {
        res.status(400).json({
          error: 'Coordinates must fall within Ethiopia (3.0°–15.5°N, 32.5°–48.5°E).',
        });
        return;
      }
      if (!Number.isFinite(parsedHa) || parsedHa <= 0 || parsedHa > 10000) {
        res.status(400).json({ error: 'Farm area must be between 0.01 and 10,000 hectares.' });
        return;
      }

      const result = await createFarmLocation({
        uid: req.user!.uid,
        email: req.user!.email || 'farmer@climatefarm.local',
        name: name.trim().slice(0, 120),
        crop: crop.trim().slice(0, 80),
        hectares: parsedHa,
        soilType: soilType.trim().slice(0, 80),
        lat: Math.round(parsedLat * 100000) / 100000,
        lon: Math.round(parsedLon * 100000) / 100000,
        notes: notes?.trim().slice(0, 280),
      });

      const farms = await listFarmLocations(req.user!.uid);
      res.status(201).json({
        farm: result.farm,
        resolvedAdmin: result.resolvedAdmin,
        farms,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save farm location';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/spatial/farms/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const farmId = Number(req.params.id);
      if (!Number.isInteger(farmId) || farmId <= 0) {
        res.status(400).json({ error: 'Invalid farm location ID.' });
        return;
      }
      const outcome = await deleteFarmLocation(farmId, req.user!.uid);
      if (!outcome.deleted) {
        res.status(403).json({ error: outcome.reason });
        return;
      }
      const farms = await listFarmLocations(req.user!.uid);
      res.json({ farms });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete farm location';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/spatial/inspect', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid lat and lon query parameters are required.' });
      return;
    }

    const fetchedAt = new Date().toISOString();
    const nasaStart = '20251101';
    const nasaEnd = '20251130';
    const nasaRangeLabel = '2025-11-01 to 2025-11-30';

    const fetchWithTimeout = async (
      url: string,
      timeoutMs = 4500,
      headers?: Record<string, string>
    ) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await fetch(url, { signal: controller.signal, headers });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return await resp.json();
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      const [postgisRes, nasaRes, soilRes, openMeteoRes, nominatimRes] = await Promise.allSettled([
        inspectPointInPostGIS(lat, lon),
        fetchWithTimeout(
          `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M,T2M_MAX,T2M_MIN,PRECTOTCORR,RH2M,ALLSKY_SFC_SW_DWN&community=AG&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}&start=${nasaStart}&end=${nasaEnd}&format=JSON`,
          5000
        ),
        fetchWithTimeout(
          `https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${lon.toFixed(4)}&lat=${lat.toFixed(4)}&property=phh2o&property=clay&property=sand&property=soc&depth=0-5cm&value=mean`,
          7500
        ),
        fetchWithTimeout(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration&timezone=Africa%2FAddis_Ababa&forecast_days=7`,
          4500
        ),
        fetchWithTimeout(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&zoom=14&addressdetails=1&accept-language=en`,
          3500,
          { 'User-Agent': 'ClimateFarmAI/1.0 (ethiopia-agricultural-map)' }
        ),
      ]);

      if (postgisRes.status === 'rejected') {
        throw postgisRes.reason;
      }

      const nominatim =
        nominatimRes.status === 'fulfilled'
          ? parseNominatimPayload(nominatimRes.value)
          : parseNominatimPayload(null);

      const resolvedAdmin = resolveAdminContext({
        postgisRegionName: postgisRes.value.resolvedRegion?.name ?? null,
        postgisZoneName: postgisRes.value.containingZone?.name ?? null,
        postgisNearestTownName: postgisRes.value.nearestTown?.name ?? null,
        postgisNearestTownDistanceKm: postgisRes.value.nearestTown?.distance_km ?? null,
        nominatim,
      });

      const nasaPower =
        nasaRes.status === 'fulfilled'
          ? parseNasaPowerPayload(nasaRes.value, nasaRangeLabel, fetchedAt)
          : parseNasaPowerPayload(null, nasaRangeLabel, fetchedAt);

      const soilGrids =
        soilRes.status === 'fulfilled'
          ? parseSoilGridsPayload(soilRes.value, fetchedAt)
          : parseSoilGridsPayload(null, fetchedAt);

      let openMeteoSummary: {
        available: boolean;
        provider: string;
        dataDateRange: string;
        lastUpdated: string;
        precip7dMm: number | null;
        et07dMm: number | null;
        meanMaxTempC: number | null;
      } = {
        available: false,
        provider: 'Open-Meteo Forecast API',
        dataDateRange: 'N/A',
        lastUpdated: fetchedAt,
        precip7dMm: null,
        et07dMm: null,
        meanMaxTempC: null,
      };

      if (openMeteoRes.status === 'fulfilled') {
        const d = (openMeteoRes.value as {
          daily?: {
            time?: string[];
            precipitation_sum?: number[];
            et0_fao_evapotranspiration?: number[];
            temperature_2m_max?: number[];
          };
        })?.daily;
        if (d?.time?.length) {
          const sum = (arr?: number[]) =>
            arr ? Math.round(arr.reduce((a, b) => a + b, 0) * 10) / 10 : null;
          const avg = (arr?: number[]) =>
            arr?.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null;
          openMeteoSummary = {
            available: true,
            provider: 'Open-Meteo Forecast API',
            dataDateRange: `${d.time[0]} to ${d.time[d.time.length - 1]}`,
            lastUpdated: fetchedAt,
            precip7dMm: sum(d.precipitation_sum),
            et07dMm: sum(d.et0_fao_evapotranspiration),
            meanMaxTempC: avg(d.temperature_2m_max),
          };
        }
      }

      const emiConfigured = Boolean(process.env.EMI_API_URL && process.env.EMI_API_KEY);
      const chirpsConfigured = Boolean(process.env.CHIRPS_API_URL);

      res.json({
        coordinates: { lat, lon },
        inspectedAt: fetchedAt,
        resolvedAdmin,
        postgis: postgisRes.value,
        providers: {
          nominatim,
          nasaPower,
          soilGrids,
          openMeteo: openMeteoSummary,
          chirps: {
            available: chirpsConfigured,
            provider: 'UCSB CHIRPS v2.0 Rainfall Archive',
            dataDate: chirpsConfigured ? 'Live Connected' : 'Direct CHIRPS raster server unavailable (403)',
            lastUpdated: fetchedAt,
            provenance: chirpsConfigured ? 'real-external' : 'demonstration',
            note: chirpsConfigured
              ? 'Authorized CHIRPS feed active.'
              : 'Direct CHIRPS GeoTIFF server blocked anonymous requests; verified NASA POWER PRECTOTCORR & Open-Meteo precipitation shown alongside regional reference climatology.',
          },
          emi: {
            available: emiConfigured,
            provider: 'Ethiopian Meteorological Institute (EMI)',
            dataDate: emiConfigured ? 'Live Authorized Feed' : 'Not Connected',
            lastUpdated: fetchedAt,
            provenance: emiConfigured ? 'real-external' : 'unavailable-auth',
            note: emiConfigured
              ? 'Authorized EMI station observations active.'
              : 'Authorized EMI synoptic station credentials are not configured. No unverified EMI measurements are simulated.',
          },
          sentinel2: {
            available: true,
            provider: 'Copernicus Sentinel-2 Cloudless (EOX / ESA)',
            dataDate: '2021 Cloudless Mosaic',
            lastUpdated: fetchedAt,
            provenance: 'real-external',
            note: 'Toggle Copernicus Sentinel-2 base map or NASA GIBS MODIS NDVI overlay in Layer Controls.',
          },
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Spatial inspection failed';
      res.status(500).json({ error: message });
    }
  });

  // Vite or Static Frontend Serving
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClimateFarm AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
