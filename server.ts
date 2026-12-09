import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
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
import { createRateLimitMiddleware } from './src/middleware/rateLimit.ts';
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
import {
  assessMultiTypeDrought,
  buildRecentWaterBalanceWindow,
  computeAridityProfile,
  computeNasaSoilWetnessAnomaly,
  computeNdviAnomaly,
  computeSoilMoistureAnomaly,
  computeSPEI,
  computeSPI,
  parseModisNdviSubset,
  parseNasaPowerMonthlyPrecip,
  parseNasaPowerWaterBalance,
  parseOpenMeteoArchive,
  type DroughtDataState,
  type ModisNdviObservation,
  type SoilMoistureAnomalyResult,
  type SpeiIndicatorResult,
} from './src/lib/droughtMath.ts';
import {
  ERA5_REQUIRED_VARIABLES,
  OpenMeteoEra5Manager,
  OpenMeteoForecastManager,
  OpenMeteoSupplementalManager,
  type Era5FetchResult,
} from './src/lib/openMeteoClient.ts';
import {
  parseOpenMeteoRainfallForecast,
  parseSeasonalOutlook,
  type ValidatedRainfallForecast,
} from './src/lib/rainfallForecast.ts';
import { auditTimeSeriesQuality, type DatasetQualityReport } from './src/lib/dataQuality.ts';
import { aggregateRegionalSamples } from './src/lib/spatialAggregation.ts';
import { computeDroughtOutlook } from './src/lib/droughtOutlook.ts';
import {
  evaluateArchivedNwpVerification,
  runChronologicalScientificValidation,
} from './src/lib/scientificValidation.ts';
import {
  lookupFallbackAmharic,
  translateBatchToAmharicWithAddisAi,
  translateTextToAmharicWithAddisAi,
} from './src/lib/addisAiTranslator.ts';

const PORT = Number(process.env.PORT) || 3000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const DROUGHT_CACHE_TTL_MS = 30 * 60 * 1000;

interface CachedWeather {
  timestamp: number;
  source: 'open-meteo-live' | 'climatology-baseline';
  daily: DailyWeatherPoint[];
  summary: WaterBalanceSummary;
  notice?: string;
}

export interface FarmPlotRecord {
  id: string;
  ownerUid?: string;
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
const openMeteoForecastManager = new OpenMeteoForecastManager({ ttlMs: CACHE_TTL_MS });
const openMeteoEra5Manager = new OpenMeteoEra5Manager();
const openMeteoSupplementalManager = new OpenMeteoSupplementalManager();
const nasaMonthlyCache = new Map<string, { timestamp: number; retrievedAt: string; payload: unknown }>();
const nasaDailyCache = new Map<string, { timestamp: number; retrievedAt: string; payload: unknown }>();
const droughtCompleteCache = new Map<
  string,
  { timestamp: number; retrievedAt: string; payload: Record<string, unknown> }
>();
const droughtInFlight = new Map<string, Promise<{ statusCode: number; payload: Record<string, unknown> }>>();
const locationVerifyCache = new Map<string, { timestamp: number; payload: unknown }>();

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
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  const aiRateLimiter = createRateLimitMiddleware({
    windowMs: 60_000,
    maxRequests: 15,
    keyPrefix: 'gemini-ai',
  });

  const translateRateLimiter = createRateLimitMiddleware({
    windowMs: 60_000,
    maxRequests: 60,
    keyPrefix: 'addis-translate',
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'climatefarm-ai', timestamp: new Date().toISOString() });
  });

  // Addis AI Amharic Translation Proxy Endpoint
  app.post('/api/translate/amharic', translateRateLimiter, async (req, res) => {
    try {
      const { text, texts } = req.body as { text?: string; texts?: unknown };

      if (Array.isArray(texts)) {
        const cleanList = texts
          .filter((item): item is string => typeof item === 'string')
          .slice(0, 40)
          .map((item) => item.slice(0, 4000));
        const outcome = await translateBatchToAmharicWithAddisAi(cleanList);
        res.json({
          targetLanguage: 'am',
          provider: outcome.provider,
          usedLiveApi: outcome.usedLiveApi,
          translations: outcome.translations,
        });
        return;
      }

      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Valid "text" or "texts" payload is required.' });
        return;
      }

      const outcome = await translateTextToAmharicWithAddisAi(text.slice(0, 4000));
      res.json({
        targetLanguage: 'am',
        provider: outcome.provider,
        usedLiveApi: outcome.usedLiveApi,
        cached: outcome.cached,
        translatedText: outcome.translatedText,
      });
    } catch (error) {
      const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
      res.status(200).json({
        targetLanguage: 'am',
        provider: 'addis-ai-fallback',
        usedLiveApi: false,
        translatedText: lookupFallbackAmharic(rawText),
        error: error instanceof Error ? error.message : 'Translation failed; fallback applied.',
      });
    }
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
  app.post('/api/ai/advisory', aiRateLimiter, async (req, res) => {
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
  app.post('/api/ai/diagnose', aiRateLimiter, async (req, res) => {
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

      let encodedImage = typeof imageBase64 === 'string' ? imageBase64 : undefined;
      const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
      let resolvedMime = mimeType && allowedMimes.has(mimeType) ? mimeType : 'image/jpeg';

      if (encodedImage && encodedImage.length > 6_000_000) {
        res.status(413).json({ error: 'Uploaded crop image exceeds maximum allowed size.' });
        return;
      }

      if (!encodedImage && sampleFilename) {
        const safeName = path.basename(String(sampleFilename));
        const fullPath = path.resolve(IMAGES_DIR, safeName);
        if (!fullPath.startsWith(IMAGES_DIR + path.sep) || !fs.existsSync(fullPath)) {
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

      const safeSymptoms = typeof symptoms === 'string' ? symptoms.trim().slice(0, 600) : '';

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
        safeSymptoms ? `Farmer Observation: ${safeSymptoms}` : '',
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
  app.post('/api/ai/qa', aiRateLimiter, async (req, res) => {
    try {
      const { question, regionId, cropId, language } = req.body as {
        question?: string;
        regionId?: string;
        cropId?: string;
        language?: LanguageCode;
      };

      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Question cannot be empty.' });
        return;
      }
      const trimmedQuestion = question.trim().slice(0, 1200);

      const region = ETHIOPIA_REGIONS.find((r) => r.id === regionId) ?? ETHIOPIA_REGIONS[0];
      const crop = ETHIOPIA_CROPS.find((c) => c.id === cropId) ?? ETHIOPIA_CROPS[0];
      const lang: LanguageCode =
        language === 'am' || language === 'om' || language === 'ti' ? language : 'en';
      const telemetry = await fetchOpenMeteo(region.id);

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Farmer / Extension Question: ${trimmedQuestion}`,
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

  // Farm Plot Ledger CRUD (Protected by Firebase Authentication & Ownership Checks)
  app.get('/api/plots', requireAuth, (req: AuthRequest, res) => {
    const uid = req.user!.uid;
    const plots = ensurePlotsFile().filter((p) => !p.ownerUid || p.ownerUid === uid);
    res.json({ plots });
  });

  app.post('/api/plots', requireAuth, (req: AuthRequest, res) => {
    const { regionId, regionName, cropId, soilId, hectares, suitabilityScore, suitabilityRating, projectedYieldTonsPerHa, notes } =
      req.body as Partial<FarmPlotRecord>;

    if (!regionId || !cropId || !soilId) {
      res.status(400).json({ error: 'regionId, cropId, and soilId are required.' });
      return;
    }

    const uid = req.user!.uid;
    const plots = ensurePlotsFile();
    const record: FarmPlotRecord = {
      id: `plot-${Date.now()}`,
      ownerUid: uid,
      createdAt: new Date().toISOString(),
      regionId: String(regionId).slice(0, 64),
      regionName: String(regionName || regionId).slice(0, 120),
      cropId: String(cropId).slice(0, 64),
      soilId: String(soilId).slice(0, 64),
      hectares: Math.max(0.01, Math.min(10000, Number(hectares) || 1.0)),
      suitabilityScore: Math.max(0, Math.min(100, Number(suitabilityScore) || 75)),
      suitabilityRating: String(suitabilityRating || 'Suitable').slice(0, 64),
      projectedYieldTonsPerHa: Math.max(0, Math.min(100, Number(projectedYieldTonsPerHa) || 2.0)),
      notes: typeof notes === 'string' ? notes.slice(0, 280) : '',
    };

    const updated = [record, ...plots];
    savePlotsFile(updated);
    res.status(201).json({
      plot: record,
      plots: updated.filter((p) => !p.ownerUid || p.ownerUid === uid),
    });
  });

  app.delete('/api/plots/:id', requireAuth, (req: AuthRequest, res) => {
    const { id } = req.params;
    const uid = req.user!.uid;
    const plots = ensurePlotsFile();
    const target = plots.find((p) => p.id === id);
    if (!target) {
      res.status(404).json({ error: 'Plot not found.' });
      return;
    }
    if (!target.ownerUid || target.ownerUid !== uid) {
      res.status(403).json({ error: 'Forbidden: You can only delete plots you created.' });
      return;
    }
    const updated = plots.filter((p) => p.id !== id);
    savePlotsFile(updated);
    res.json({ plots: updated.filter((p) => !p.ownerUid || p.ownerUid === uid) });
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

  // =========================================================================
  // Rainfall Forecasting & Scientific Drought Monitoring APIs
  // =========================================================================

  async function fetchJsonWithTimeout(
    url: string,
    timeoutMs = 7000,
    headers?: Record<string, string>
  ): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { signal: controller.signal, headers });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      return await resp.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function verifyLocationCoords(lat: number, lon: number) {
    const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
    const cached = locationVerifyCache.get(key);
    if (cached && Date.now() - cached.timestamp < DROUGHT_CACHE_TTL_MS) {
      return cached.payload;
    }

    const [postgisRes, nominatimRes] = await Promise.allSettled([
      inspectPointInPostGIS(lat, lon),
      fetchJsonWithTimeout(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&zoom=14&addressdetails=1&accept-language=en`,
        3500,
        { 'User-Agent': 'ClimateFarmAI/1.0 (ethiopia-climate-monitoring)' }
      ),
    ]);

    if (postgisRes.status === 'rejected') {
      throw postgisRes.reason;
    }

    const pg = postgisRes.value;
    const nominatim =
      nominatimRes.status === 'fulfilled'
        ? parseNominatimPayload(nominatimRes.value)
        : parseNominatimPayload(null);

    const regionVerifiedByPolygon = Boolean(pg.containingRegion);
    const zoneVerifiedByPolygon = Boolean(pg.containingZone);
    const withinEthiopia =
      regionVerifiedByPolygon ||
      (nominatim.available && Boolean(nominatim.regionName)) ||
      (lat >= 3.3 && lat <= 14.9 && lon >= 32.9 && lon <= 48.0);

    const result = {
      coordinates: { lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000 },
      withinEthiopia,
      regionName: nominatim.regionName ?? pg.containingRegion?.name ?? pg.resolvedRegion?.name ?? 'Unknown',
      regionCode: pg.containingRegion?.code ?? pg.resolvedRegion?.code ?? null,
      regionVerifiedByPolygon,
      zoneName: pg.containingZone?.name ?? null,
      zoneCode: pg.containingZone?.code ?? null,
      zoneStatus: zoneVerifiedByPolygon ? 'verified' : 'unavailable',
      osmZoneDistrict: nominatim.osmZoneDistrict,
      osmWoredaOrCounty: nominatim.woredaOrCounty,
      osmSettlement: nominatim.settlementName,
      nearestTown: pg.nearestTown
        ? {
            code: pg.nearestTown.code,
            name: pg.nearestTown.name,
            regionName: pg.nearestTown.region_name,
            distanceKm: pg.nearestTown.distance_km,
            elevationM: pg.nearestTown.elevation_m,
            agroZone: pg.nearestTown.agro_zone,
          }
        : null,
      woredaBoundaryVerified: false,
      limitationNote: !withinEthiopia
        ? 'Coordinates appear outside Ethiopia administrative boundaries.'
        : !zoneVerifiedByPolygon
          ? 'Exact zone and woreda polygon boundaries are unavailable for most Ethiopian districts in the current GIS database; coordinates are verified against regional boundaries, OSM reverse geocoding, and nearest PostGIS reference town.'
          : 'Regional and zone boundaries verified in PostGIS; exact woreda polygon boundaries are not loaded, so nearest PostGIS reference town and OSM county are reported.',
      retrievedAt: new Date().toISOString(),
    };

    locationVerifyCache.set(key, { timestamp: Date.now(), payload: result });
    return result;
  }

  app.get('/api/location/verify', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid numeric lat and lon parameters are required.' });
      return;
    }
    try {
      const verified = await verifyLocationCoords(lat, lon);
      res.json(verified);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Location boundary verification failed.',
      });
    }
  });

  async function fetchNasaMonthlyCached(lat: number, lon: number, forceRefresh = false) {
    const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    const existing = nasaMonthlyCache.get(key);
    if (existing && !forceRefresh && Date.now() - existing.timestamp < 6 * 60 * 60 * 1000) {
      return existing.payload;
    }
    const currentYear = new Date().getUTCFullYear();
    const url =
      `https://power.larc.nasa.gov/api/temporal/monthly/point?parameters=PRECTOTCORR,T2M,T2M_MAX,T2M_MIN,RH2M,ALLSKY_SFC_SW_DWN,WS2M,GWETROOT,GWETTOP` +
      `&community=AG&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}&start=1995&end=${currentYear}&format=JSON`;
    const payload = await fetchJsonWithTimeout(url, 8500);
    nasaMonthlyCache.set(key, { timestamp: Date.now(), retrievedAt: new Date().toISOString(), payload });
    return payload;
  }

  async function fetchNasaRecentDailyCached(lat: number, lon: number, forceRefresh = false) {
    const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    const existing = nasaDailyCache.get(key);
    if (existing && !forceRefresh && Date.now() - existing.timestamp < 6 * 60 * 60 * 1000) {
      return existing.payload;
    }
    const endDt = new Date(Date.now() - 1 * 86400000);
    const startDt = new Date(Date.now() - 68 * 86400000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
    const url =
      `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR,T2M_MAX,T2M_MIN,RH2M,WS2M,ALLSKY_SFC_SW_DWN,GWETROOT,GWETTOP` +
      `&community=AG&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}&start=${fmt(startDt)}&end=${fmt(endDt)}&format=JSON`;
    const payload = await fetchJsonWithTimeout(url, 8500);
    nasaDailyCache.set(key, { timestamp: Date.now(), retrievedAt: new Date().toISOString(), payload });
    return payload;
  }

  app.get('/api/rainfall/forecast', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid numeric lat and lon parameters are required.' });
      return;
    }

    try {
      const archiveEndDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const [locationResult, forecastOutcome, seasonalOutcome, era5OutcomeRes, nasaMonthlyRes, nasaDailyRes] =
        await Promise.allSettled([
          verifyLocationCoords(lat, lon),
          openMeteoForecastManager.getForecast(lat, lon, forceRefresh),
          openMeteoSupplementalManager.getSeasonalOutlook(lat, lon, forceRefresh),
          openMeteoEra5Manager.getArchiveData({
            lat,
            lon,
            startDate: '2001-01-01',
            endDate: archiveEndDate,
            variables: ERA5_REQUIRED_VARIABLES,
            forceRefresh: false,
          }),
          fetchNasaMonthlyCached(lat, lon, false),
          fetchNasaRecentDailyCached(lat, lon, false),
        ]);

      if (forecastOutcome.status === 'rejected') {
        res.status(502).json({
          unavailable: true,
          statusState: 'service_unavailable',
          provider: 'Open-Meteo Forecast API',
          retrievedAt: new Date().toISOString(),
          error:
            forecastOutcome.reason instanceof Error
              ? `Open-Meteo Forecast API unavailable (${forecastOutcome.reason.message}).`
              : 'Open-Meteo Forecast API unavailable.',
        });
        return;
      }

      const outcome = forecastOutcome.value;
      if (!outcome.payload) {
        const retryAfterSeconds = outcome.retryAfterMs ? Math.ceil(outcome.retryAfterMs / 1000) : null;
        if (outcome.state === 'rate_limited' && retryAfterSeconds) {
          res.setHeader('Retry-After', String(retryAfterSeconds));
        }
        res.status(outcome.state === 'rate_limited' ? 429 : 502).json({
          unavailable: true,
          statusState: outcome.state,
          retryAfterSeconds,
          provider: 'Open-Meteo Forecast API',
          retrievedAt: outcome.retrievedAt,
          error: outcome.errorMessage ?? 'Open-Meteo Forecast API unavailable.',
        });
        return;
      }

      const era5Daily =
        era5OutcomeRes.status === 'fulfilled' && era5OutcomeRes.value.daily.length > 0
          ? era5OutcomeRes.value.daily
          : undefined;

      const nasaMonthly =
        nasaMonthlyRes.status === 'fulfilled'
          ? parseNasaPowerWaterBalance(
              nasaMonthlyRes.value,
              lat,
              nasaDailyRes.status === 'fulfilled' ? nasaDailyRes.value : undefined
            ).monthlyPrecip
          : [];

      const forecast: ValidatedRainfallForecast = parseOpenMeteoRainfallForecast(
        outcome.payload,
        outcome.retrievedAt,
        undefined,
        era5Daily
      );

      const seasonalOutlook =
        seasonalOutcome.status === 'fulfilled' && seasonalOutcome.value.payload
          ? parseSeasonalOutlook(
              seasonalOutcome.value.payload,
              seasonalOutcome.value.retrievedAt,
              nasaMonthly.length >= 120
                ? nasaMonthly
                : era5OutcomeRes.status === 'fulfilled'
                  ? era5OutcomeRes.value.monthly.map((m) => ({
                      year: m.year,
                      month: m.month,
                      precipMm: m.precipMm,
                    }))
                  : []
            )
          : {
              available: false,
              provider: 'Open-Meteo Seasonal Forecast API (ECMWF SEAS5 / Multi-Member)',
              retrievedAt: new Date().toISOString(),
              spatialResolution: '~36–100 km Global Seasonal Coupled Ensemble',
              forecastWindowLabel: 'Unavailable',
              months: [],
              limitationNote: 'Seasonal climate outlook unavailable from external ensemble endpoint.',
              unavailableReason:
                seasonalOutcome.status === 'fulfilled'
                  ? seasonalOutcome.value.errorMessage ?? 'Seasonal API unavailable.'
                  : 'Seasonal API request failed.',
            };

      const dataQuality: DatasetQualityReport[] = [
        auditTimeSeriesQuality({
          id: 'nwp-daily',
          source: forecast.provider,
          variable: 'precipitation_sum, precipitation_probability_max',
          units: 'mm/day',
          expectedUnits: 'mm/day',
          spatialResolution: forecast.spatialResolution,
          temporalResolution: 'Daily & Hourly (14d Forecast + 7d Archive)',
          historicalCoverage:
            forecast.dailySeries.length > 0
              ? `${forecast.dailySeries[0].date} to ${forecast.dailySeries[forecast.dailySeries.length - 1].date}`
              : 'N/A',
          lastUpdate: outcome.retrievedAt,
          timestamps: forecast.dailySeries.map((d) => d.date),
          values: forecast.dailySeries.map((d) => d.precipitationSumMm),
          minPlausible: 0,
          maxPlausible: 350,
          timezone: forecast.timezone,
          expectedTimezone: 'Africa/Addis_Ababa',
        }),
        auditTimeSeriesQuality({
          id: 'era5-clim',
          source: 'Copernicus ERA5-Land Reanalysis (via Open-Meteo Archive)',
          variable: 'precipitation_sum (Historical Baseline)',
          units: 'mm/day',
          expectedUnits: 'mm/day',
          spatialResolution: '0.1° × 0.1° (~11 km)',
          temporalResolution: 'Daily (2001–Present)',
          historicalCoverage:
            era5Daily && era5Daily.length > 0
              ? `${era5Daily[0].date} to ${era5Daily[era5Daily.length - 1].date}`
              : 'Unavailable',
          lastUpdate: era5OutcomeRes.status === 'fulfilled' ? era5OutcomeRes.value.retrievedAt : outcome.retrievedAt,
          timestamps: era5Daily ? era5Daily.map((d) => d.date) : [],
          values: era5Daily ? era5Daily.map((d) => d.precipMm) : [],
          minPlausible: 0,
          maxPlausible: 350,
          unavailableReason:
            era5OutcomeRes.status === 'fulfilled' && era5Daily
              ? undefined
              : era5OutcomeRes.status === 'fulfilled'
                ? era5OutcomeRes.value.errorMessage ?? 'ERA5-Land baseline unavailable'
                : 'ERA5-Land request rejected',
        }),
      ];

      const rawStatusMsg =
        outcome.state === 'cached'
          ? outcome.retainedPreviousValid && outcome.errorMessage
            ? `Showing previously retrieved valid forecast (${outcome.errorMessage}).`
            : 'Showing previously retrieved valid forecast.'
          : 'Rainfall forecast retrieved successfully.';
      const amStatus = await translateTextToAmharicWithAddisAi(rawStatusMsg);

      res.json({
        unavailable: false,
        cached: outcome.state === 'cached',
        statusState: outcome.state,
        cachedAt: outcome.cachedAt,
        retainedPreviousValid: outcome.retainedPreviousValid,
        retryAfterSeconds: outcome.retryAfterMs ? Math.ceil(outcome.retryAfterMs / 1000) : null,
        statusMessage: amStatus.translatedText,
        translationProvider: amStatus.provider,
        coordinates: { lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000 },
        location: locationResult.status === 'fulfilled' ? locationResult.value : null,
        forecast,
        seasonalOutlook,
        dataQuality,
      });
    } catch (error) {
      res.status(500).json({
        unavailable: true,
        statusState: 'service_unavailable',
        retrievedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Rainfall forecast request failed.',
      });
    }
  });

  function buildUnavailableSpeiForFailure(
    state: 'rate_limited' | 'service_unavailable',
    reason: string
  ): SpeiIndicatorResult[] {
    const label = state === 'rate_limited' ? 'Rate limited' : 'Service unavailable';
    return ([1, 3, 6, 12] as const).map((timescaleMonths) => ({
      timescaleMonths,
      available: false,
      dataState: state,
      value: null,
      classification: label,
      targetPeriodLabel: 'N/A',
      observedBalanceMm: null,
      baselineMeanBalanceMm: null,
      sampleYears: 0,
      referencePeriod: 'N/A',
      methodology: 'Vicente-Serrano Log-Logistic PWM on (P - FAO-56 ET0)',
      reason,
    }));
  }

  function buildUnavailableSoilForFailure(
    depth: '0-7cm' | '7-28cm',
    state: 'rate_limited' | 'service_unavailable',
    reason: string
  ): SoilMoistureAnomalyResult {
    return {
      available: false,
      dataState: state,
      provider: 'Copernicus ERA5-Land Reanalysis (via Open-Meteo Archive)',
      depthLabel: depth === '0-7cm' ? 'Topsoil (0–7 cm)' : 'Root-zone (7–28 cm)',
      currentMeanM3M3: null,
      baselineMeanM3M3: null,
      anomalyM3M3: null,
      anomalyPct: null,
      zScore: null,
      status: state === 'rate_limited' ? 'Rate limited' : 'Service unavailable',
      currentWindowLabel: 'N/A',
      referencePeriod: 'N/A',
      sampleYears: 0,
      methodology: '14-day Same-Calendar-Window Z-Score & % Departure',
      reason,
    };
  }

  app.get('/api/drought/monitor', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid numeric lat and lon parameters are required.' });
      return;
    }

    const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    const cached = droughtCompleteCache.get(cacheKey);
    if (cached && !forceRefresh && Date.now() - cached.timestamp < DROUGHT_CACHE_TTL_MS) {
      const prevStatus = (cached.payload.status as Record<string, unknown> | undefined) ?? {};
      res.json({
        ...cached.payload,
        cached: true,
        status: {
          ...prevStatus,
          overallState: 'cached',
          cachedAt: cached.retrievedAt,
          retainedPreviousValid: false,
          statusMessage: 'Showing previously retrieved valid climate and drought observations.',
        },
      });
      return;
    }

    const existingInFlight = droughtInFlight.get(cacheKey);
    if (existingInFlight) {
      const result = await existingInFlight;
      if (result.statusCode === 429 && typeof result.payload.retryAfterSeconds === 'number') {
        res.setHeader('Retry-After', String(result.payload.retryAfterSeconds));
      }
      res.status(result.statusCode).json(result.payload);
      return;
    }

    const runPipeline = async (): Promise<{ statusCode: number; payload: Record<string, unknown> }> => {
      const retrievedAt = new Date().toISOString();
      const currentYear = new Date().getUTCFullYear();
      const archiveEndDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      const nasaMonthlyUrl =
        `https://power.larc.nasa.gov/api/temporal/monthly/point?parameters=PRECTOTCORR,T2M` +
        `&community=AG&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}&start=1995&end=${currentYear}&format=JSON`;

      const modisFetch = async () => {
        const datesJson = (await fetchJsonWithTimeout(
          `https://modis.ornl.gov/rst/api/v1/MOD13Q1/dates?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}`,
          5000
        )) as { dates?: Array<{ modis_date: string; calendar_date: string }> };

        const allDates = datesJson?.dates ?? [];
        if (allDates.length < 6) {
          throw new Error('Insufficient MODIS MOD13Q1 temporal coverage at coordinates');
        }

        const recentSlice = allDates.slice(-6);
        const latestModis = recentSlice[recentSlice.length - 1];
        const targetDoy = latestModis.modis_date.slice(5);
        const latestYear = Number(latestModis.modis_date.slice(1, 5));

        const histYears = Array.from({ length: 10 }, (_, idx) => latestYear - 10 + idx);
        const histDates = histYears
          .map((y) => allDates.find((d) => d.modis_date === `A${y}${targetDoy}`))
          .filter((d): d is { modis_date: string; calendar_date: string } => Boolean(d));

        const recentUrl = `https://modis.ornl.gov/rst/api/v1/MOD13Q1/subset?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&band=250m_16_days_NDVI&startDate=${recentSlice[0].modis_date}&endDate=${latestModis.modis_date}&kmAboveBelow=0&kmLeftRight=0`;

        const [recentRes, ...histRes] = await Promise.allSettled([
          fetchJsonWithTimeout(recentUrl, 7500),
          ...histDates.map((hd) =>
            fetchJsonWithTimeout(
              `https://modis.ornl.gov/rst/api/v1/MOD13Q1/subset?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&band=250m_16_days_NDVI&startDate=${hd.modis_date}&endDate=${hd.modis_date}&kmAboveBelow=0&kmLeftRight=0`,
              6500
            )
          ),
        ]);

        const recentComposites: ModisNdviObservation[] =
          recentRes.status === 'fulfilled' ? parseModisNdviSubset(recentRes.value) : [];

        const historicalSameSeason: ModisNdviObservation[] = histRes.flatMap((r) =>
          r.status === 'fulfilled' ? parseModisNdviSubset(r.value) : []
        );

        const latestValid =
          [...recentComposites].reverse().find((c) => c.isValid && c.ndvi !== null) ??
          recentComposites[recentComposites.length - 1] ??
          null;

        const anomaly = computeNdviAnomaly(latestValid, historicalSameSeason, histDates.length + 1);
        return {
          anomaly,
          recentComposites,
          historicalSameSeason: historicalSameSeason.filter((h) => h.isValid),
          totalRequestedHistorical: histDates.length,
        };
      };

      try {
        const [locationRes, nasaRes, nasaDailyRes, recentRes, era5Res, modisRes] = await Promise.allSettled([
          verifyLocationCoords(lat, lon),
          fetchNasaMonthlyCached(lat, lon, forceRefresh),
          fetchNasaRecentDailyCached(lat, lon, forceRefresh),
          openMeteoSupplementalManager.getRecentObservations(lat, lon, forceRefresh),
          openMeteoEra5Manager.getArchiveData({
            lat,
            lon,
            startDate: '2001-01-01',
            endDate: archiveEndDate,
            variables: ERA5_REQUIRED_VARIABLES,
            forceRefresh,
          }),
          modisFetch(),
        ]);

        const elevationM =
          locationRes.status === 'fulfilled'
            ? (locationRes.value as { nearestTown?: { elevationM?: number } | null })?.nearestTown?.elevationM
            : undefined;

        const nasaParsed =
          nasaRes.status === 'fulfilled'
            ? parseNasaPowerWaterBalance(
                nasaRes.value,
                lat,
                nasaDailyRes.status === 'fulfilled' ? nasaDailyRes.value : undefined,
                elevationM
              )
            : { monthlyPrecip: [], monthlyWater: [], monthlyWetness: [] };

        const nasaMonthly = nasaParsed.monthlyPrecip;

        const recentPayload = recentRes.status === 'fulfilled' ? recentRes.value.payload : null;
        const recentWindow = recentPayload ? buildRecentWaterBalanceWindow(recentPayload) : null;
        const recentDailyParsed = recentPayload ? parseOpenMeteoArchive(recentPayload).daily : [];

        const era5Outcome: Era5FetchResult =
          era5Res.status === 'fulfilled'
            ? era5Res.value
            : {
                state: 'service_unavailable',
                cacheState: 'failed',
                daily: [],
                monthly: [],
                completeness: {
                  totalDailySteps: 0,
                  validWaterBalanceDays: 0,
                  missingWaterBalanceDays: 0,
                  validSoilTopDays: 0,
                  missingSoilTopDays: 0,
                  validSoilRootDays: 0,
                  missingSoilRootDays: 0,
                  completeMonthsCount: 0,
                  excludedPartialMonthsCount: 0,
                  distinctWaterBalanceYears: 0,
                  distinctSoilYears: 0,
                  hasCompleteWaterBalanceBaseline: false,
                  hasCompleteSoilBaseline: false,
                  completenessState: 'empty',
                  summaryNote: 'ERA5-Land fetch promise rejected.',
                },
                retrievedAt,
                cachedAt: null,
                retryAfterMs: null,
                errorMessage:
                  era5Res.reason instanceof Error ? era5Res.reason.message : 'ERA5-Land request failed.',
                retainedPreviousValid: false,
              };

        // If BOTH NASA POWER and ERA5-Land failed to produce usable records:
        if (nasaMonthly.length === 0 && era5Outcome.monthly.length === 0) {
          if (cached) {
            const prevStatus = (cached.payload.status as Record<string, unknown> | undefined) ?? {};
            return {
              statusCode: 200,
              payload: {
                ...cached.payload,
                cached: true,
                status: {
                  ...prevStatus,
                  overallState: 'cached',
                  cachedAt: cached.retrievedAt,
                  retainedPreviousValid: true,
                  retryAfterSeconds: era5Outcome.retryAfterMs
                    ? Math.ceil(era5Outcome.retryAfterMs / 1000)
                    : null,
                  statusMessage:
                    era5Outcome.state === 'rate_limited'
                      ? `Live refresh rate-limited by Open-Meteo; showing previously retrieved valid dataset from ${cached.retrievedAt}.`
                      : `Live refresh unavailable; showing previously retrieved valid dataset from ${cached.retrievedAt}.`,
                },
              },
            };
          }

          const retryAfterSeconds = era5Outcome.retryAfterMs
            ? Math.ceil(era5Outcome.retryAfterMs / 1000)
            : null;
          const isRateLimit = era5Outcome.state === 'rate_limited';
          return {
            statusCode: isRateLimit ? 429 : 502,
            payload: {
              unavailable: true,
              statusState: isRateLimit ? 'rate_limited' : 'service_unavailable',
              retryAfterSeconds,
              retrievedAt,
              error: isRateLimit
                ? `Open-Meteo Historical Archive API is temporarily rate-limiting requests (${era5Outcome.errorMessage ?? 'HTTP 429'}). Please wait and retry.`
                : 'Historical climate archives (NASA POWER & Open-Meteo ERA5-Land) are currently unavailable. Cannot compute scientific drought indices without historical baselines.',
            },
          };
        }

        // Compute SPI-1, SPI-3, SPI-6 using 30-year NASA POWER (including completed daily Nov month) if available
        const spiSourceSeries =
          nasaMonthly.length >= 180
            ? nasaMonthly
            : era5Outcome.monthly.map((m) => ({ year: m.year, month: m.month, precipMm: m.precipMm }));

        const spi1 = computeSPI(spiSourceSeries, 1);
        const spi3 = computeSPI(spiSourceSeries, 3);
        const spi6 = computeSPI(spiSourceSeries, 6);
        const spi12 = computeSPI(spiSourceSeries, 12);

        const era5ProviderFailed =
          era5Outcome.state === 'rate_limited' || era5Outcome.state === 'service_unavailable';
        const era5WaterReady =
          !era5ProviderFailed &&
          era5Outcome.completeness.hasCompleteWaterBalanceBaseline &&
          era5Outcome.monthly.length >= 180;
        const era5SoilReady =
          !era5ProviderFailed && era5Outcome.completeness.hasCompleteSoilBaseline;
        const nasaWaterReady = nasaParsed.monthlyWater.length >= 180;

        let spei1: SpeiIndicatorResult;
        let spei3: SpeiIndicatorResult;
        let spei6: SpeiIndicatorResult;
        let spei12: SpeiIndicatorResult;
        let soilTopsoil: SoilMoistureAnomalyResult;
        let soilRootZone: SoilMoistureAnomalyResult;
        let speiUsedNasaFallback = false;

        if (era5WaterReady) {
          spei1 = computeSPEI(era5Outcome.monthly, 1);
          spei3 = computeSPEI(era5Outcome.monthly, 3);
          spei6 = computeSPEI(era5Outcome.monthly, 6);
          spei12 = computeSPEI(era5Outcome.monthly, 12);
          if (era5Outcome.state === 'cached') {
            spei1.dataState = 'cached';
            spei3.dataState = 'cached';
            spei6.dataState = 'cached';
            spei12.dataState = 'cached';
          }
        } else if (nasaWaterReady) {
          speiUsedNasaFallback = true;
          spei1 = computeSPEI(nasaParsed.monthlyWater, 1);
          spei3 = computeSPEI(nasaParsed.monthlyWater, 3);
          spei6 = computeSPEI(nasaParsed.monthlyWater, 6);
          spei12 = computeSPEI(nasaParsed.monthlyWater, 12);
          for (const s of [spei1, spei3, spei6, spei12]) {
            s.methodology = 'Vicente-Serrano Log-Logistic PWM on NASA POWER FAO-56 (P − ET0)';
          }
        } else {
          const state = era5Outcome.state === 'rate_limited' ? 'rate_limited' : 'service_unavailable';
          const reason =
            era5Outcome.errorMessage ??
            (state === 'rate_limited'
              ? 'Open-Meteo Historical Archive temporarily restricting requests (HTTP 429).'
              : 'Open-Meteo ERA5-Land service unavailable.');
          [spei1, spei3, spei6, spei12] = buildUnavailableSpeiForFailure(state, reason);
        }

        if (era5SoilReady) {
          soilTopsoil = computeSoilMoistureAnomaly(era5Outcome.daily, '0-7cm');
          soilRootZone = computeSoilMoistureAnomaly(era5Outcome.daily, '7-28cm');
          if (era5Outcome.state === 'cached') {
            soilTopsoil.dataState = 'cached';
            soilRootZone.dataState = 'cached';
          }
        } else if (nasaParsed.monthlyWetness.length >= 120) {
          const recentWindowLabel = recentWindow?.latestDate
            ? `Past 14d to ${recentWindow.latestDate}`
            : null;
          soilTopsoil = computeNasaSoilWetnessAnomaly(
            nasaParsed.monthlyWetness,
            '0-7cm',
            recentWindow?.soilMoisture0To7Mean ?? null,
            recentWindowLabel
          );
          soilRootZone = computeNasaSoilWetnessAnomaly(
            nasaParsed.monthlyWetness,
            '7-28cm',
            recentWindow?.soilMoisture7To28Mean ?? null,
            recentWindowLabel
          );
        } else {
          const state = era5Outcome.state === 'rate_limited' ? 'rate_limited' : 'service_unavailable';
          const reason =
            era5Outcome.errorMessage ??
            (state === 'rate_limited'
              ? 'Open-Meteo Historical Archive temporarily restricting requests (HTTP 429).'
              : 'Open-Meteo ERA5-Land service unavailable.');
          soilTopsoil = buildUnavailableSoilForFailure('0-7cm', state, reason);
          soilRootZone = buildUnavailableSoilForFailure('7-28cm', state, reason);
        }

        const aridity = computeAridityProfile(
          era5WaterReady ? era5Outcome.monthly : nasaParsed.monthlyWater,
          recentWindow
        );

        // Vegetation Health (MODIS MOD13Q1)
        const modisData = modisRes.status === 'fulfilled' ? modisRes.value : null;
        const vegetation = modisData
          ? modisData.anomaly
          : {
              available: false,
              provider: 'NASA MODIS Terra MOD13Q1 (250m 16-Day NDVI via ORNL DAAC)',
              latestDate: null,
              latestNdvi: null,
              seasonalBaselineMeanNdvi: null,
              anomalyNdvi: null,
              anomalyPct: null,
              zScore: null,
              vciPct: null,
              validBaselineYears: 0,
              missingObservationsCount: 0,
              status: 'Insufficient data' as const,
              methodology: 'Same-DOY Multi-Year MODIS Seasonal Anomaly & VCI',
              reason:
                modisRes.status === 'rejected' && modisRes.reason instanceof Error
                  ? `MODIS ORNL DAAC endpoint unavailable (${modisRes.reason.message}).`
                  : 'MODIS NDVI observations unavailable.',
            };

        // 12-month Rainfall vs Historical Baseline comparison
        const recent12 = spiSourceSeries.slice(-12);
        const monthlyComparison = recent12.map((pt) => {
          const sameMonthVals = spiSourceSeries
            .filter((s) => s.month === pt.month && s.year < pt.year)
            .map((s) => s.precipMm);
          const baselineMeanMm =
            sameMonthVals.length > 0
              ? Math.round((sameMonthVals.reduce((a, b) => a + b, 0) / sameMonthVals.length) * 10) / 10
              : null;
          const baselineMinMm = sameMonthVals.length > 0 ? Math.min(...sameMonthVals) : null;
          const baselineMaxMm = sameMonthVals.length > 0 ? Math.max(...sameMonthVals) : null;
          return {
            year: pt.year,
            month: pt.month,
            label: `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][pt.month - 1]} ${String(pt.year).slice(-2)}`,
            observedMm: pt.precipMm,
            baselineMeanMm,
            baselineMinMm,
            baselineMaxMm,
          };
        });

        const assessment = assessMultiTypeDrought({
          spi1,
          spi3,
          spi6,
          spi12,
          spei1,
          spei3,
          spei6,
          spei12,
          soilRoot: soilRootZone,
          vegetation,
          aridity,
          recentWindow,
        });

        const daily90Source =
          era5Outcome.daily.length > 0 ? era5Outcome.daily.slice(-90) : recentDailyParsed.slice(-90);

        const dataQuality: DatasetQualityReport[] = [
          auditTimeSeriesQuality({
            id: 'nasa-power-monthly',
            source: 'NASA POWER Agroclimatology (MERRA-2 / GPM)',
            variable: 'PRECTOTCORR Monthly Precipitation + FAO-56 ET0',
            units: 'mm/month',
            expectedUnits: 'mm/month',
            spatialResolution: '0.5° × 0.625° (~55 km grid)',
            temporalResolution: 'Monthly (1995–Present)',
            historicalCoverage:
              nasaMonthly.length > 0
                ? `${nasaMonthly[0].year}-${String(nasaMonthly[0].month).padStart(2, '0')} to ${nasaMonthly[nasaMonthly.length - 1].year}-${String(nasaMonthly[nasaMonthly.length - 1].month).padStart(2, '0')}`
                : 'Unavailable',
            lastUpdate: retrievedAt,
            timestamps: nasaMonthly.map((m) => `${m.year}-${String(m.month).padStart(2, '0')}-01`),
            values: nasaMonthly.map((m) => m.precipMm),
            minPlausible: 0,
            maxPlausible: 1600,
            unavailableReason: nasaMonthly.length === 0 ? 'NASA POWER monthly archive unavailable' : undefined,
          }),
          auditTimeSeriesQuality({
            id: 'era5-land-daily',
            source: era5WaterReady
              ? 'Copernicus ERA5-Land Reanalysis (via Open-Meteo)'
              : 'Open-Meteo 0.1° Past 60d + NASA POWER MERRA-2 Soil Baseline',
            variable: 'P, FAO-56 ET0, Soil Moisture 0–7cm & 7–28cm',
            units: 'mm/day & m³/m³',
            expectedUnits: 'mm/day & m³/m³',
            spatialResolution: era5WaterReady ? '0.1° × 0.1° (~11 km grid)' : '0.1° recent / 0.5° MERRA-2',
            temporalResolution: era5WaterReady ? 'Daily (2001–Present)' : 'Recent 60d + Multi-year Monthly',
            historicalCoverage:
              daily90Source.length > 0
                ? `${daily90Source[0].date} to ${daily90Source[daily90Source.length - 1].date}`
                : 'Unavailable',
            lastUpdate: era5Outcome.retrievedAt,
            timestamps: daily90Source.map((d) => d.date),
            values: daily90Source.map((d) => d.soilMoisture7To28),
            minPlausible: 0,
            maxPlausible: 0.85,
            unavailableReason:
              daily90Source.length === 0
                ? era5Outcome.errorMessage ?? 'ERA5-Land observations unavailable'
                : undefined,
          }),
          auditTimeSeriesQuality({
            id: 'modis-ndvi',
            source: 'NASA MODIS Terra MOD13Q1 (ORNL DAAC)',
            variable: '250m_16_days_NDVI',
            units: 'NDVI (-0.2 to 1.0)',
            expectedUnits: 'NDVI (-0.2 to 1.0)',
            spatialResolution: '250 m × 250 m',
            temporalResolution: '16-Day Composite',
            historicalCoverage: vegetation.latestDate ? `Latest ${vegetation.latestDate}` : 'Unavailable',
            lastUpdate: retrievedAt,
            timestamps: modisData?.recentComposites.map((c) => c.calendarDate) ?? [],
            values: modisData?.recentComposites.map((c) => c.ndvi) ?? [],
            minPlausible: -0.2,
            maxPlausible: 1.0,
            unavailableReason: !vegetation.available ? vegetation.reason : undefined,
          }),
        ];

        const chirpsConfigured = Boolean(process.env.CHIRPS_API_URL);
        const cdsConfigured = Boolean(process.env.CDSAPI_KEY);
        const retryAfterSeconds = era5Outcome.retryAfterMs
          ? Math.ceil(era5Outcome.retryAfterMs / 1000)
          : null;

        let overallState: DroughtDataState = 'success';
        let statusMessage = 'Climate observations and drought indices retrieved successfully.';

        const fallbackPipelineComplete =
          spi3.available && spei3.available && soilRootZone.available;

        if (!fallbackPipelineComplete) {
          if (era5Outcome.state === 'rate_limited') {
            overallState = 'rate_limited';
            statusMessage = `Open-Meteo Historical Archive API temporarily restricting requests${retryAfterSeconds ? ` (retry in ~${retryAfterSeconds}s)` : ''}. NASA POWER rainfall SPI indices remain shown; SPEI and soil moisture are awaiting API cooldown.`;
          } else if (era5Outcome.state === 'service_unavailable') {
            overallState = 'service_unavailable';
            statusMessage = `Open-Meteo Historical Archive provider is temporarily unavailable (${era5Outcome.errorMessage ?? 'upstream error'}).`;
          } else {
            overallState = 'insufficient_data';
            statusMessage =
              era5Outcome.errorMessage ??
              'Some required multi-year historical observations are genuinely unavailable at these coordinates.';
          }
        } else if (era5Outcome.state === 'cached' && !speiUsedNasaFallback) {
          overallState = 'cached';
          statusMessage = era5Outcome.retainedPreviousValid
            ? era5Outcome.errorMessage ?? 'Showing previously retrieved valid ERA5-Land dataset.'
            : 'Showing previously retrieved valid ERA5-Land historical observations.';
        } else if (speiUsedNasaFallback) {
          overallState = 'success';
          statusMessage = 'Climate observations and drought indices computed from NASA POWER FAO-56 water balance and Open-Meteo 0.1° recent observations.';
        }

        const amDroughtStatus = await translateTextToAmharicWithAddisAi(statusMessage);

        const isCompleteResponse =
          spi3.available &&
          spei3.available &&
          soilRootZone.available &&
          (overallState === 'success' || overallState === 'cached');

        const responsePayload: Record<string, unknown> = {
          unavailable: false,
          cached: overallState === 'cached',
          retrievedAt,
          status: {
            overallState,
            statusMessage: amDroughtStatus.translatedText,
            translationProvider: amDroughtStatus.provider,
            retryAfterSeconds,
            cachedAt: era5Outcome.cachedAt,
            retainedPreviousValid: era5Outcome.retainedPreviousValid,
            providerStates: {
              nasaPower: nasaMonthly.length >= 180 ? 'success' : nasaMonthly.length > 0 ? 'insufficient_data' : 'service_unavailable',
              era5Land: era5Outcome.state,
              modis: vegetation.available ? 'success' : modisRes.status === 'rejected' ? 'service_unavailable' : 'insufficient_data',
            },
            datasetCompleteness: era5Outcome.completeness,
          },
          coordinates: { lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000 },
          location: locationRes.status === 'fulfilled' ? locationRes.value : null,
          assessment,
          indicators: {
            spi: [spi1, spi3, spi6, spi12],
            spei: [spei1, spei3, spei6, spei12],
            soilMoisture: {
              topsoil: soilTopsoil,
              rootZone: soilRootZone,
            },
            vegetation,
            aridity,
            recentWaterBalance: recentWindow,
          },
          dataQuality,
          comparisons: {
            monthlyRainfall12m: monthlyComparison,
            spiBaselineSource:
              nasaMonthly.length >= 180
                ? 'NASA POWER Agroclimatology Monthly PRECTOTCORR'
                : 'Copernicus ERA5-Land via Open-Meteo Archive',
            recentDaily90d: daily90Source,
            recentModisComposites: modisData?.recentComposites ?? [],
          },
          datasets: {
            nasaPower: {
              available: nasaMonthly.length > 0,
              provider: 'NASA POWER Agroclimatology (MERRA-2 / GPM)',
              variable: 'PRECTOTCORR, FAO-56 ET0 & GWETROOT Wetness',
              unit: 'mm/month · wetness 0–1',
              referencePeriod:
                nasaMonthly.length > 0
                  ? `${nasaMonthly[0].year}-${String(nasaMonthly[0].month).padStart(2, '0')} to ${nasaMonthly[nasaMonthly.length - 1].year}-${String(nasaMonthly[nasaMonthly.length - 1].month).padStart(2, '0')}`
                  : 'Unavailable',
              retrievedAt,
              note:
                nasaMonthly.length > 0
                  ? `${nasaMonthly.length} monthly observations loaded (including completed daily months).`
                  : 'NASA POWER monthly archive unavailable.',
            },
            era5Land: {
              available: era5WaterReady || Boolean(recentWindow),
              state: era5Outcome.state,
              provider: 'Copernicus C3S ERA5-Land Reanalysis (via Open-Meteo)',
              variable: ERA5_REQUIRED_VARIABLES,
              unit: 'm³/m³ · mm/day',
              referencePeriod:
                era5Outcome.daily.length > 0
                  ? `${era5Outcome.daily[0].date} to ${era5Outcome.daily[era5Outcome.daily.length - 1].date}`
                  : recentWindow?.latestDate
                    ? `Past 60d to ${recentWindow.latestDate} (0.1° operational) · Archive 429`
                    : era5Outcome.state === 'rate_limited'
                      ? 'Rate Limited (HTTP 429)'
                      : 'Unavailable',
              retrievedAt: era5Outcome.retrievedAt,
              note:
                era5Outcome.state === 'rate_limited'
                  ? `Open-Meteo Archive rate-limited; SPEI and soil wetness baseline supplied by NASA POWER MERRA-2 FAO-56${recentWindow ? ` with 0.1° recent observations through ${recentWindow.latestDate}` : ''}.`
                  : era5Outcome.state === 'service_unavailable'
                    ? era5Outcome.errorMessage ?? 'ERA5-Land historical archive failed to load.'
                    : era5Outcome.completeness.summaryNote,
            },
            modis: {
              available: vegetation.available,
              provider: 'NASA MODIS Terra MOD13Q1 (250m 16-Day NDVI via ORNL DAAC)',
              variable: '250m_16_days_NDVI (scaled 0.0001)',
              unit: 'NDVI ratio (-0.2 to 1.0)',
              referencePeriod: vegetation.latestDate
                ? `Latest ${vegetation.latestDate} vs ${vegetation.validBaselineYears} matching seasonal composites`
                : 'Unavailable',
              retrievedAt,
              note: vegetation.available
                ? `${vegetation.missingObservationsCount} historical composite(s) masked/missing and excluded.`
                : vegetation.reason ?? 'MODIS NDVI unavailable.',
            },
            chirps: {
              available: chirpsConfigured,
              provider: 'UCSB CHIRPS v2.0 Rainfall Archive',
              variable: 'Monthly Precipitation Raster',
              unit: 'mm/month',
              referencePeriod: chirpsConfigured ? 'Connected' : 'Not Connected',
              retrievedAt,
              note: chirpsConfigured
                ? 'Direct CHIRPS endpoint configured.'
                : 'Direct UCSB CHIRPS HTTP GeoTIFF raster endpoint does not provide unauthenticated point JSON slicing; NASA POWER 31-year PRECTOTCORR & Copernicus ERA5-Land precipitation are used instead without fabricating CHIRPS data.',
            },
            copernicusCds: {
              available: cdsConfigured || era5Outcome.completeness.completenessState === 'complete',
              provider: 'Copernicus Climate Data Store (CDS / C3S ERA5-Land)',
              variable: 'Volumetric Soil Moisture & FAO-56 ETo',
              unit: 'm³/m³ · mm',
              referencePeriod:
                era5Outcome.daily.length > 0
                  ? `2001-01-01 to ${archiveEndDate} (via Open-Meteo ERA5 mirror)`
                  : era5Outcome.state === 'rate_limited'
                    ? 'Temporarily rate-limited'
                    : 'CDSAPI_KEY not configured',
              retrievedAt,
              note: cdsConfigured
                ? 'Direct CDSAPI key active.'
                : 'Direct cds.climate.copernicus.eu async queue requires a personal CDSAPI_KEY; ERA5-Land variables are retrieved synchronously from the Open-Meteo Copernicus ERA5 archive mirror.',
            },
          },
        };

        // STRICT RULE: Never cache partial, failed, or rate-limited responses as complete results
        if (isCompleteResponse) {
          droughtCompleteCache.set(cacheKey, {
            timestamp: Date.now(),
            retrievedAt,
            payload: responsePayload,
          });
        }

        return { statusCode: 200, payload: responsePayload };
      } catch (error) {
        return {
          statusCode: 500,
          payload: {
            unavailable: true,
            statusState: 'service_unavailable',
            retrievedAt,
            error: error instanceof Error ? error.message : 'Drought monitoring pipeline failed.',
          },
        };
      } finally {
        droughtInFlight.delete(cacheKey);
      }
    };

    const promise = runPipeline();
    droughtInFlight.set(cacheKey, promise);
    const result = await promise;
    if (result.statusCode === 429 && typeof result.payload.retryAfterSeconds === 'number') {
      res.setHeader('Retry-After', String(result.payload.retryAfterSeconds));
    }
    res.status(result.statusCode).json(result.payload);
  });

  // Separate Drought Outlook Endpoint (Prediction & Transition Probability)
  app.get('/api/drought/outlook', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid numeric lat and lon parameters are required.' });
      return;
    }

    try {
      const issuedAt = new Date().toISOString();
      const archiveEndDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      const [locationRes, nasaRes, nasaDailyRes, recentRes, era5Res, forecastRes, seasonalRes] = await Promise.allSettled([
        verifyLocationCoords(lat, lon),
        fetchNasaMonthlyCached(lat, lon, forceRefresh),
        fetchNasaRecentDailyCached(lat, lon, forceRefresh),
        openMeteoSupplementalManager.getRecentObservations(lat, lon, forceRefresh),
        openMeteoEra5Manager.getArchiveData({
          lat,
          lon,
          startDate: '2001-01-01',
          endDate: archiveEndDate,
          variables: ERA5_REQUIRED_VARIABLES,
          forceRefresh,
        }),
        openMeteoForecastManager.getForecast(lat, lon, forceRefresh),
        openMeteoSupplementalManager.getSeasonalOutlook(lat, lon, forceRefresh),
      ]);

      const elevationM =
        locationRes.status === 'fulfilled'
          ? (locationRes.value as { nearestTown?: { elevationM?: number } | null })?.nearestTown?.elevationM
          : undefined;
      const nasaParsed =
        nasaRes.status === 'fulfilled'
          ? parseNasaPowerWaterBalance(
              nasaRes.value,
              lat,
              nasaDailyRes.status === 'fulfilled' ? nasaDailyRes.value : undefined,
              elevationM
            )
          : { monthlyPrecip: [], monthlyWater: [], monthlyWetness: [] };
      const nasaMonthly = nasaParsed.monthlyPrecip;
      const recentPayload = recentRes.status === 'fulfilled' ? recentRes.value.payload : null;
      const recentWindow = recentPayload ? buildRecentWaterBalanceWindow(recentPayload) : null;
      const recentDailyParsed = recentPayload ? parseOpenMeteoArchive(recentPayload).daily : [];
      const era5Outcome = era5Res.status === 'fulfilled' ? era5Res.value : null;

      const era5Valid =
        era5Outcome &&
        era5Outcome.state !== 'rate_limited' &&
        era5Outcome.state !== 'service_unavailable' &&
        era5Outcome.monthly.length >= 180;

      if (!era5Valid && nasaParsed.monthlyWater.length < 180) {
        const isRate = era5Outcome?.state === 'rate_limited';
        const retryAfterSeconds = era5Outcome?.retryAfterMs ? Math.ceil(era5Outcome.retryAfterMs / 1000) : null;
        if (isRate && retryAfterSeconds) res.setHeader('Retry-After', String(retryAfterSeconds));
        res.status(isRate ? 429 : 502).json({
          unavailable: true,
          statusState: isRate ? 'rate_limited' : 'service_unavailable',
          retryAfterSeconds,
          retrievedAt: issuedAt,
          error:
            era5Outcome?.errorMessage ??
            'Historical ERA5-Land climate baseline unavailable; cannot calibrate drought transition outlook.',
        });
        return;
      }

      const waterSeries = era5Valid ? era5Outcome!.monthly : nasaParsed.monthlyWater;
      const spiSource =
        nasaMonthly.length >= 180
          ? nasaMonthly
          : era5Outcome!.monthly.map((m) => ({ year: m.year, month: m.month, precipMm: m.precipMm }));

      const spi1 = computeSPI(spiSource, 1);
      const spi3 = computeSPI(spiSource, 3);
      const spi12 = computeSPI(spiSource, 12);
      const spei1 = computeSPEI(waterSeries, 1);
      const spei3 = computeSPEI(waterSeries, 3);
      const soilRoot =
        era5Valid && era5Outcome!.daily.length >= 365
          ? computeSoilMoistureAnomaly(era5Outcome!.daily, '7-28cm')
          : computeNasaSoilWetnessAnomaly(
              nasaParsed.monthlyWetness,
              '7-28cm',
              recentWindow?.soilMoisture7To28Mean ?? null,
              recentWindow?.latestDate ? `Past 14d to ${recentWindow.latestDate}` : null
            );

      const forecast14d =
        forecastRes.status === 'fulfilled' && forecastRes.value.payload
          ? parseOpenMeteoRainfallForecast(
              forecastRes.value.payload,
              forecastRes.value.retrievedAt,
              undefined,
              era5Valid ? era5Outcome!.daily : recentDailyParsed
            )
          : null;

      const seasonalOutlook =
        seasonalRes.status === 'fulfilled' && seasonalRes.value.payload
          ? parseSeasonalOutlook(seasonalRes.value.payload, seasonalRes.value.retrievedAt, spiSource)
          : null;

      const outlook = computeDroughtOutlook({
        issuedAt,
        waterSeries,
        precipSeries: spiSource,
        spi1,
        spi3,
        spi12,
        spei1,
        spei3,
        soilRoot,
        forecast14d,
        seasonalOutlook,
      });

      res.json({
        unavailable: false,
        cached: era5Valid ? era5Outcome!.state === 'cached' : false,
        statusState: era5Valid ? era5Outcome!.state : 'success',
        coordinates: { lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000 },
        location: locationRes.status === 'fulfilled' ? locationRes.value : null,
        outlook,
        seasonalOutlook,
      });
    } catch (error) {
      res.status(500).json({
        unavailable: true,
        statusState: 'service_unavailable',
        error: error instanceof Error ? error.message : 'Drought outlook computation failed.',
      });
    }
  });

  // Scientific Chronological Validation & Spatial Aggregation Endpoint
  app.get('/api/validation/benchmark', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid numeric lat and lon parameters are required.' });
      return;
    }

    try {
      const retrievedAt = new Date().toISOString();
      const archiveEndDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const histEnd = archiveEndDate;
      const histStart = new Date(Date.now() - 92 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      const [locationRes, nasaRes, nasaDailyRes, era5Res, histFcRes] = await Promise.allSettled([
        verifyLocationCoords(lat, lon),
        fetchNasaMonthlyCached(lat, lon, forceRefresh),
        fetchNasaRecentDailyCached(lat, lon, forceRefresh),
        openMeteoEra5Manager.getArchiveData({
          lat,
          lon,
          startDate: '2001-01-01',
          endDate: archiveEndDate,
          variables: ERA5_REQUIRED_VARIABLES,
          forceRefresh,
        }),
        openMeteoSupplementalManager.getHistoricalForecast(lat, lon, histStart, histEnd, forceRefresh),
      ]);

      const era5Outcome = era5Res.status === 'fulfilled' ? era5Res.value : null;
      const elevationM =
        locationRes.status === 'fulfilled'
          ? (locationRes.value as { nearestTown?: { elevationM?: number } | null })?.nearestTown?.elevationM
          : undefined;
      const nasaParsed =
        nasaRes.status === 'fulfilled'
          ? parseNasaPowerWaterBalance(
              nasaRes.value,
              lat,
              nasaDailyRes.status === 'fulfilled' ? nasaDailyRes.value : undefined,
              elevationM
            )
          : { monthlyPrecip: [], monthlyWater: [], monthlyWetness: [] };
      const nasaMonthly = nasaParsed.monthlyPrecip;

      const era5Valid =
        era5Outcome &&
        era5Outcome.state !== 'rate_limited' &&
        era5Outcome.state !== 'service_unavailable' &&
        era5Outcome.monthly.length >= 180;

      if (!era5Valid && nasaParsed.monthlyWater.length < 180) {
        const isRate = era5Outcome?.state === 'rate_limited';
        const retryAfterSeconds = era5Outcome?.retryAfterMs ? Math.ceil(era5Outcome.retryAfterMs / 1000) : null;
        if (isRate && retryAfterSeconds) res.setHeader('Retry-After', String(retryAfterSeconds));
        res.status(isRate ? 429 : 502).json({
          unavailable: true,
          statusState: isRate ? 'rate_limited' : 'service_unavailable',
          retryAfterSeconds,
          retrievedAt,
          error:
            era5Outcome?.errorMessage ??
            'Historical ERA5-Land climate baseline unavailable for chronological validation.',
        });
        return;
      }

      const waterSeries = era5Valid ? era5Outcome!.monthly : nasaParsed.monthlyWater;
      const precipSeries =
        nasaMonthly.length >= 180
          ? nasaMonthly
          : era5Outcome!.monthly.map((m) => ({ year: m.year, month: m.month, precipMm: m.precipMm }));

      const nwpVerification =
        era5Valid && histFcRes.status === 'fulfilled' && histFcRes.value.payload
          ? evaluateArchivedNwpVerification(histFcRes.value.payload, era5Outcome!.daily)
          : undefined;

      const locInfo =
        locationRes.status === 'fulfilled'
          ? (locationRes.value as { regionName?: string; nearestTown?: { name: string } | null })
          : null;
      const locationLabel = locInfo?.nearestTown?.name
        ? `${locInfo.nearestTown.name}, ${locInfo.regionName ?? 'Ethiopia'}`
        : `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`;

      const validation = runChronologicalScientificValidation({
        locationLabel,
        waterSeries,
        precipSeries,
        nwpVerification,
      });

      // Multi-station Ethiopian spatial representativeness check (using lightweight NASA POWER monthly feed)
      const benchmarkStations = [
        { name: 'Debre Markos (Highland)', lat: 10.32, lon: 37.76, elevationM: 2446 },
        { name: 'Jimma (Humid SW)', lat: 7.67, lon: 36.83, elevationM: 1780 },
        { name: 'Adama (Rift Valley)', lat: 8.54, lon: 39.27, elevationM: 1712 },
        { name: 'Mekelle (Northern)', lat: 13.5, lon: 39.47, elevationM: 2084 },
      ];

      const regionalSamplesRes = await Promise.allSettled(
        benchmarkStations.map(async (st) => {
          const payload = await fetchNasaMonthlyCached(st.lat, st.lon, false);
          const pts = parseNasaPowerMonthlyPrecip(payload);
          const last3 = pts.slice(-3);
          const sum3 = last3.length === 3 ? last3.reduce((s, p) => s + p.precipMm, 0) : null;
          return { ...st, valueMm: sum3 !== null ? Math.round(sum3 * 10) / 10 : null, series: pts };
        })
      );

      const spatialAggregation = aggregateRegionalSamples(
        'Ethiopia Multi-Agroecology Benchmark (3-Month Accumulated Rainfall)',
        '0.5° × 0.625° (~55 km NASA POWER)',
        regionalSamplesRes
          .filter((r): r is PromiseFulfilledResult<{ name: string; lat: number; lon: number; elevationM: number; valueMm: number | null; series: ReturnType<typeof parseNasaPowerMonthlyPrecip> }> => r.status === 'fulfilled')
          .map((r) => ({
            name: r.value.name,
            lat: r.value.lat,
            lon: r.value.lon,
            elevationM: r.value.elevationM,
            valueMm: r.value.valueMm,
          }))
      );

      const geographicPerformance = regionalSamplesRes
        .filter((r): r is PromiseFulfilledResult<{ name: string; lat: number; lon: number; elevationM: number; valueMm: number | null; series: ReturnType<typeof parseNasaPowerMonthlyPrecip> }> => r.status === 'fulfilled')
        .map((r) => {
          const synthWater = r.value.series.map((p) => ({
            year: p.year,
            month: p.month,
            precipMm: p.precipMm,
            et0Mm: 105,
            balanceMm: p.precipMm - 105,
            soil0To7Mean: null,
            soil7To28Mean: null,
            validDays: 30,
          }));
          const rep = runChronologicalScientificValidation({
            locationLabel: r.value.name,
            waterSeries: synthWater,
            precipSeries: r.value.series,
          });
          const ridge = rep.rainfallModels.find((m) => m.modelId === 'ridge-1m');
          const clim = rep.rainfallModels.find((m) => m.modelId === 'clim-1m');
          return {
            station: r.value.name,
            elevationM: r.value.elevationM,
            recent3mRainMm: r.value.valueMm,
            climatologyTestRmseMm: clim?.testMetrics.rmseMm ?? null,
            ridgeTestRmseMm: ridge?.testMetrics.rmseMm ?? null,
            ridgeTestSkill: ridge?.testMetrics.skillScoreVsClimatology ?? null,
            evaluatedMonths: rep.evaluatedMonthlyObservations,
          };
        });

      res.json({
        unavailable: false,
        cached: era5Valid ? era5Outcome!.state === 'cached' : false,
        retrievedAt,
        coordinates: { lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000 },
        location: locationRes.status === 'fulfilled' ? locationRes.value : null,
        validation,
        spatialAggregation,
        geographicPerformance,
      });
    } catch (error) {
      res.status(500).json({
        unavailable: true,
        statusState: 'service_unavailable',
        error: error instanceof Error ? error.message : 'Chronological validation failed.',
      });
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
    const { createServer: createViteServer } = await import('vite');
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
