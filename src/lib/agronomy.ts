export type LanguageCode = 'en' | 'am' | 'om' | 'ti';

export type AgroZone = 'Dega' | 'Weyna Dega' | 'Kolla';

export type SoilTypeId = 'vertisol' | 'nitisol' | 'andosol' | 'cambisol' | 'fluvisol';

export type CropId = 'teff' | 'coffee' | 'maize' | 'wheat' | 'sorghum' | 'enset';

export type EthiopianSeason = 'Kiremt' | 'Belg' | 'Bega';

export interface RegionProfile {
  id: string;
  name: string;
  localNames: Record<LanguageCode, string>;
  adminRegion: string;
  lat: number;
  lon: number;
  elevationM: number;
  agroZone: AgroZone;
  dominantSoil: SoilTypeId;
  annualRainfallMm: number;
  meanTempC: number;
  primaryCrops: CropId[];
  svgX: number;
  svgY: number;
}

export interface CropProfile {
  id: CropId;
  scientificName: string;
  varieties: string;
  minElevationM: number;
  maxElevationM: number;
  optimalTempMinC: number;
  optimalTempMaxC: number;
  seasonalWaterNeedMm: number;
  kcMid: number;
  growingDays: number;
  baseYieldTonsPerHa: number;
  pricePerQuintalEtb: number;
  droughtTolerance: 'Low' | 'Moderate' | 'High';
  waterloggingSensitive: boolean;
}

export interface SoilProfile {
  id: SoilTypeId;
  localName: string;
  waterHoldingMmPerM: number;
  drainage: 'Slow' | 'Moderate' | 'Fast';
  phRange: string;
  managementNote: string;
}

export interface DailyWeatherPoint {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationMm: number;
  et0Mm: number;
  humidityPct: number;
  windKmh: number;
}

export interface WaterBalanceSummary {
  totalPrecip7dMm: number;
  totalEt07dMm: number;
  netBalanceMm: number;
  avgTempMaxC: number;
  avgTempMinC: number;
  avgHumidityPct: number;
  growingDegreeDays7d: number;
  status: 'Nominal' | 'Watch' | 'Alert';
  statusReason: string;
}

export interface SuitabilityAssessment {
  score: number;
  rating: 'Optimal' | 'Suitable' | 'Marginal' | 'High Risk';
  elevationMatch: boolean;
  thermalMatch: boolean;
  moistureStatus: 'Surplus' | 'Balanced' | 'Deficit';
  riskFlags: string[];
  recommendedAction: string;
}

export interface ScenarioInput {
  region: RegionProfile;
  crop: CropProfile;
  soil: SoilProfile;
  hectares: number;
  rainfallAnomalyPct: number; // -40 to +40
  tempShiftC: number; // 0 to +3.5
  irrigationEfficiencyPct: number; // 0 to 85
}

export interface MonthlySimulationPoint {
  monthLabel: string;
  baselineRainMm: number;
  scenarioRainMm: number;
  cropWaterNeedMm: number;
  soilMoisturePct: number;
  projectedYieldFactor: number;
}

export interface ScenarioResult {
  seasonalRainMm: number;
  effectiveWaterMm: number;
  cropWaterDemandMm: number;
  waterDeficitMm: number;
  projectedYieldTonsPerHa: number;
  totalHarvestQuintals: number;
  baselineHarvestQuintals: number;
  yieldChangePct: number;
  estimatedRevenueEtb: number;
  droughtRisk: 'Low' | 'Moderate' | 'Severe';
  monthlySeries: MonthlySimulationPoint[];
}

export const ETHIOPIA_REGIONS: RegionProfile[] = [
  {
    id: 'debre-markos',
    name: 'Debre Markos',
    localNames: { en: 'Debre Markos', am: 'ደብረ ማርቆስ', om: 'Dabra Marqos', ti: 'ደብረ ማርቆስ' },
    adminRegion: 'Amhara · East Gojjam',
    lat: 10.35,
    lon: 37.73,
    elevationM: 2446,
    agroZone: 'Dega',
    dominantSoil: 'vertisol',
    annualRainfallMm: 1320,
    meanTempC: 16.4,
    primaryCrops: ['teff', 'wheat', 'maize'],
    svgX: 255,
    svgY: 205,
  },
  {
    id: 'bahir-dar',
    name: 'Bahir Dar',
    localNames: { en: 'Bahir Dar', am: 'ባህር ዳር', om: 'Baahir Daar', ti: 'ባህር ዳር' },
    adminRegion: 'Amhara · Lake Tana Basin',
    lat: 11.59,
    lon: 37.39,
    elevationM: 1800,
    agroZone: 'Weyna Dega',
    dominantSoil: 'nitisol',
    annualRainfallMm: 1410,
    meanTempC: 20.1,
    primaryCrops: ['teff', 'maize', 'sorghum'],
    svgX: 240,
    svgY: 160,
  },
  {
    id: 'jimma',
    name: 'Jimma',
    localNames: { en: 'Jimma', am: 'ጅማ', om: 'Jimmaa', ti: 'ጅማ' },
    adminRegion: 'Oromia · Southwest Highlands',
    lat: 7.67,
    lon: 36.83,
    elevationM: 1780,
    agroZone: 'Weyna Dega',
    dominantSoil: 'nitisol',
    annualRainfallMm: 1560,
    meanTempC: 19.6,
    primaryCrops: ['coffee', 'maize', 'enset'],
    svgX: 215,
    svgY: 315,
  },
  {
    id: 'adama',
    name: 'Adama',
    localNames: { en: 'Adama', am: 'አዳማ', om: 'Adaamaa', ti: 'ኣዳማ' },
    adminRegion: 'Oromia · Central Rift Valley',
    lat: 8.54,
    lon: 39.27,
    elevationM: 1622,
    agroZone: 'Weyna Dega',
    dominantSoil: 'andosol',
    annualRainfallMm: 810,
    meanTempC: 21.8,
    primaryCrops: ['teff', 'sorghum', 'maize'],
    svgX: 325,
    svgY: 280,
  },
  {
    id: 'hawassa',
    name: 'Hawassa',
    localNames: { en: 'Hawassa', am: 'ሀዋሳ', om: 'Hawaasaa', ti: 'ሃዋሳ' },
    adminRegion: 'Sidama · Rift Valley Lake',
    lat: 7.06,
    lon: 38.48,
    elevationM: 1708,
    agroZone: 'Weyna Dega',
    dominantSoil: 'andosol',
    annualRainfallMm: 1020,
    meanTempC: 20.4,
    primaryCrops: ['coffee', 'enset', 'maize'],
    svgX: 295,
    svgY: 345,
  },
  {
    id: 'mekelle',
    name: 'Mekelle',
    localNames: { en: 'Mekelle', am: 'መቀሌ', om: 'Maqalee', ti: 'መቐለ' },
    adminRegion: 'Tigray · Northern Highlands',
    lat: 13.5,
    lon: 39.47,
    elevationM: 2254,
    agroZone: 'Weyna Dega',
    dominantSoil: 'cambisol',
    annualRainfallMm: 615,
    meanTempC: 18.2,
    primaryCrops: ['wheat', 'teff', 'sorghum'],
    svgX: 335,
    svgY: 85,
  },
  {
    id: 'gode',
    name: 'Gode',
    localNames: { en: 'Gode', am: 'ጎዴ', om: 'Godee', ti: 'ጎዴ' },
    adminRegion: 'Somali · Shebelle Basin',
    lat: 5.95,
    lon: 43.45,
    elevationM: 290,
    agroZone: 'Kolla',
    dominantSoil: 'fluvisol',
    annualRainfallMm: 295,
    meanTempC: 28.9,
    primaryCrops: ['sorghum', 'maize'],
    svgX: 495,
    svgY: 385,
  },
  {
    id: 'asaita',
    name: 'Asaita',
    localNames: { en: 'Asaita', am: 'አሳይታ', om: 'Asaayitaa', ti: 'ኣሳይታ' },
    adminRegion: 'Afar · Lower Awash Basin',
    lat: 11.57,
    lon: 41.44,
    elevationM: 350,
    agroZone: 'Kolla',
    dominantSoil: 'fluvisol',
    annualRainfallMm: 220,
    meanTempC: 30.2,
    primaryCrops: ['sorghum', 'maize'],
    svgX: 425,
    svgY: 165,
  },
];

export const ETHIOPIA_CROPS: CropProfile[] = [
  {
    id: 'teff',
    scientificName: 'Eragrostis tef',
    varieties: 'Quncho (DZ-Cr-387) · Magna',
    minElevationM: 1400,
    maxElevationM: 2800,
    optimalTempMinC: 15,
    optimalTempMaxC: 25,
    seasonalWaterNeedMm: 480,
    kcMid: 0.95,
    growingDays: 110,
    baseYieldTonsPerHa: 2.1,
    pricePerQuintalEtb: 11500,
    droughtTolerance: 'Moderate',
    waterloggingSensitive: false,
  },
  {
    id: 'coffee',
    scientificName: 'Coffea arabica',
    varieties: 'Jimma 74110 · Yirgacheffe Heirloom',
    minElevationM: 1400,
    maxElevationM: 2250,
    optimalTempMinC: 16,
    optimalTempMaxC: 23,
    seasonalWaterNeedMm: 1150,
    kcMid: 1.05,
    growingDays: 240,
    baseYieldTonsPerHa: 1.4,
    pricePerQuintalEtb: 28500,
    droughtTolerance: 'Low',
    waterloggingSensitive: true,
  },
  {
    id: 'maize',
    scientificName: 'Zea mays',
    varieties: 'BH-540 · BH-661 · Melkassa-2',
    minElevationM: 500,
    maxElevationM: 2350,
    optimalTempMinC: 18,
    optimalTempMaxC: 29,
    seasonalWaterNeedMm: 620,
    kcMid: 1.15,
    growingDays: 135,
    baseYieldTonsPerHa: 4.8,
    pricePerQuintalEtb: 4800,
    droughtTolerance: 'Moderate',
    waterloggingSensitive: true,
  },
  {
    id: 'wheat',
    scientificName: 'Triticum aestivum',
    varieties: 'Danda’a · Kakaba · Kingbird',
    minElevationM: 1700,
    maxElevationM: 2950,
    optimalTempMinC: 12,
    optimalTempMaxC: 22,
    seasonalWaterNeedMm: 500,
    kcMid: 1.1,
    growingDays: 125,
    baseYieldTonsPerHa: 3.9,
    pricePerQuintalEtb: 6400,
    droughtTolerance: 'Moderate',
    waterloggingSensitive: true,
  },
  {
    id: 'sorghum',
    scientificName: 'Sorghum bicolor',
    varieties: 'Melkam · Teshale · Dekeba',
    minElevationM: 250,
    maxElevationM: 2100,
    optimalTempMinC: 21,
    optimalTempMaxC: 34,
    seasonalWaterNeedMm: 410,
    kcMid: 0.9,
    growingDays: 115,
    baseYieldTonsPerHa: 3.1,
    pricePerQuintalEtb: 5200,
    droughtTolerance: 'High',
    waterloggingSensitive: false,
  },
  {
    id: 'enset',
    scientificName: 'Ensete ventricosum',
    varieties: 'Mazia · Nobo (Drought Buffer)',
    minElevationM: 1500,
    maxElevationM: 2800,
    optimalTempMinC: 14,
    optimalTempMaxC: 24,
    seasonalWaterNeedMm: 950,
    kcMid: 1.0,
    growingDays: 365,
    baseYieldTonsPerHa: 7.5,
    pricePerQuintalEtb: 4200,
    droughtTolerance: 'High',
    waterloggingSensitive: true,
  },
];

export const ETHIOPIA_SOILS: SoilProfile[] = [
  {
    id: 'vertisol',
    localName: 'Walka / Black Cotton Clay',
    waterHoldingMmPerM: 195,
    drainage: 'Slow',
    phRange: '6.4 – 7.8',
    managementNote: 'Use Broad-Bed & Furrow (BBF) shaping to prevent Kiremt waterlogging.',
  },
  {
    id: 'nitisol',
    localName: 'Key Afer / Red Highland Loam',
    waterHoldingMmPerM: 155,
    drainage: 'Moderate',
    phRange: '5.2 – 6.2',
    managementNote: 'Apply lime + NPSB fertilizer to counter mild acidity and P-fixation.',
  },
  {
    id: 'andosol',
    localName: 'Rift Volcanic Ash Soil',
    waterHoldingMmPerM: 135,
    drainage: 'Fast',
    phRange: '6.2 – 7.3',
    managementNote: 'Retain crop residue mulch to reduce rapid topsoil evaporation.',
  },
  {
    id: 'cambisol',
    localName: 'Terraced Northern Loam',
    waterHoldingMmPerM: 125,
    drainage: 'Moderate',
    phRange: '6.0 – 7.4',
    managementNote: 'Pair stone bunds and tied ridges to capture short Belg & Kiremt rains.',
  },
  {
    id: 'fluvisol',
    localName: 'Alluvial River Basin Silt',
    waterHoldingMmPerM: 165,
    drainage: 'Moderate',
    phRange: '7.1 – 8.2',
    managementNote: 'Schedule deficit furrow irrigation and monitor salinity build-up.',
  },
];

export function getEthiopianSeason(date: Date): {
  season: EthiopianSeason;
  monthsLabel: string;
} {
  const month = date.getUTCMonth() + 1; // 1..12
  if (month >= 6 && month <= 9) {
    return { season: 'Kiremt', monthsLabel: 'Jun – Sep' };
  }
  if (month >= 2 && month <= 5) {
    return { season: 'Belg', monthsLabel: 'Feb – May' };
  }
  return { season: 'Bega', monthsLabel: 'Oct – Jan' };
}

export function computeWaterBalanceSummary(daily: DailyWeatherPoint[]): WaterBalanceSummary {
  if (daily.length === 0) {
    return {
      totalPrecip7dMm: 0,
      totalEt07dMm: 0,
      netBalanceMm: 0,
      avgTempMaxC: 0,
      avgTempMinC: 0,
      avgHumidityPct: 0,
      growingDegreeDays7d: 0,
      status: 'Watch',
      statusReason: 'No telemetry points available',
    };
  }

  let totalPrecip = 0;
  let totalEt0 = 0;
  let sumMax = 0;
  let sumMin = 0;
  let sumHum = 0;
  let gdd = 0;

  for (const day of daily) {
    totalPrecip += day.precipitationMm;
    totalEt0 += day.et0Mm;
    sumMax += day.tempMaxC;
    sumMin += day.tempMinC;
    sumHum += day.humidityPct;
    const meanDayTemp = (day.tempMaxC + day.tempMinC) / 2;
    gdd += Math.max(0, meanDayTemp - 10);
  }

  const count = daily.length;
  const netBalance = totalPrecip - totalEt0;
  const avgMax = sumMax / count;
  const avgMin = sumMin / count;
  const avgHum = sumHum / count;

  let status: 'Nominal' | 'Watch' | 'Alert' = 'Nominal';
  let statusReason = 'Balanced evapotranspiration and rainfall moisture window';

  if (totalPrecip > 110) {
    status = 'Alert';
    statusReason = 'Heavy rainfall anomaly — elevated fungal & waterlogging risk';
  } else if (netBalance < -26 || avgMax >= 34) {
    status = 'Alert';
    statusReason = 'High moisture deficit & heat stress — irrigation advised';
  } else if (netBalance < -14 || avgHum > 82) {
    status = 'Watch';
    statusReason =
      avgHum > 82
        ? 'High canopy humidity — monitor coffee rust & leaf blight'
        : 'Mild soil moisture drawdown — apply surface mulch';
  }

  return {
    totalPrecip7dMm: round1(totalPrecip),
    totalEt07dMm: round1(totalEt0),
    netBalanceMm: round1(netBalance),
    avgTempMaxC: round1(avgMax),
    avgTempMinC: round1(avgMin),
    avgHumidityPct: Math.round(avgHum),
    growingDegreeDays7d: round1(gdd),
    status,
    statusReason,
  };
}

export function calculateCropSuitability(
  region: RegionProfile,
  crop: CropProfile,
  soil: SoilProfile,
  summary: WaterBalanceSummary
): SuitabilityAssessment {
  let score = 88;
  const riskFlags: string[] = [];

  const elevationMatch =
    region.elevationM >= crop.minElevationM && region.elevationM <= crop.maxElevationM;
  if (!elevationMatch) {
    const dist =
      region.elevationM < crop.minElevationM
        ? crop.minElevationM - region.elevationM
        : region.elevationM - crop.maxElevationM;
    score -= Math.min(34, Math.round(dist / 35) + 12);
    riskFlags.push(
      region.elevationM < crop.minElevationM
        ? `Elevation (${region.elevationM}m) below optimal ${crop.minElevationM}m zone`
        : `Elevation (${region.elevationM}m) exceeds ${crop.maxElevationM}m thermal ceiling`
    );
  }

  const currentMeanTemp =
    summary.avgTempMaxC > 0 ? (summary.avgTempMaxC + summary.avgTempMinC) / 2 : region.meanTempC;
  const thermalMatch =
    currentMeanTemp >= crop.optimalTempMinC && currentMeanTemp <= crop.optimalTempMaxC;

  if (!thermalMatch) {
    const tempDelta =
      currentMeanTemp < crop.optimalTempMinC
        ? crop.optimalTempMinC - currentMeanTemp
        : currentMeanTemp - crop.optimalTempMaxC;
    score -= Math.min(24, Math.round(tempDelta * 4));
    riskFlags.push(
      currentMeanTemp < crop.optimalTempMinC
        ? `Cool temperature (${round1(currentMeanTemp)}°C) slows germination`
        : `Heat stress (${round1(currentMeanTemp)}°C > ${crop.optimalTempMaxC}°C optimal)`
    );
  }

  let moistureStatus: 'Surplus' | 'Balanced' | 'Deficit' = 'Balanced';
  if (summary.netBalanceMm > 20) {
    moistureStatus = 'Surplus';
  } else if (summary.netBalanceMm < -16) {
    moistureStatus = 'Deficit';
  }

  // Soil interaction checks
  if (soil.id === 'vertisol' && crop.waterloggingSensitive && moistureStatus === 'Surplus') {
    score -= 14;
    riskFlags.push('Vertisol drainage risk under excess rainfall — construct broad-bed furrows');
  }

  if (region.annualRainfallMm < crop.seasonalWaterNeedMm * 0.72) {
    if (soil.id === 'fluvisol') {
      score -= 6;
      riskFlags.push('Arid rainfall profile — requires basin furrow irrigation schedule');
    } else {
      score -= 18;
      riskFlags.push(
        `Annual rainfall (${region.annualRainfallMm}mm) below crop seasonal need (${crop.seasonalWaterNeedMm}mm)`
      );
    }
  }

  if (crop.id === 'coffee' && summary.avgHumidityPct >= 80) {
    score -= 6;
    riskFlags.push('High humidity window (>80%) elevates Coffee Leaf Rust spore germination');
  }

  if (region.primaryCrops.includes(crop.id)) {
    score += 7;
  }

  const boundedScore = Math.max(15, Math.min(98, Math.round(score)));

  let rating: SuitabilityAssessment['rating'] = 'Optimal';
  if (boundedScore < 45) rating = 'High Risk';
  else if (boundedScore < 65) rating = 'Marginal';
  else if (boundedScore < 80) rating = 'Suitable';

  let recommendedAction = 'Proceed with recommended sowing density and basal NPSB application.';
  if (rating === 'High Risk') {
    recommendedAction =
      'Switch to drought-tolerant Sorghum or supplement with drip/furrow irrigation before planting.';
  } else if (rating === 'Marginal') {
    recommendedAction =
      'Use early-maturing certified seed and pair with tied-ridging or residue mulching.';
  } else if (soil.id === 'vertisol' && crop.waterloggingSensitive) {
    recommendedAction =
      'Prepare broad-bed furrows (BBF) prior to onset of Kiremt showers to protect root zone aeration.';
  }

  return {
    score: boundedScore,
    rating,
    elevationMatch,
    thermalMatch,
    moistureStatus,
    riskFlags,
    recommendedAction,
  };
}

export function simulateSeasonalScenario(input: ScenarioInput): ScenarioResult {
  const { region, crop, soil, hectares, rainfallAnomalyPct, tempShiftC, irrigationEfficiencyPct } =
    input;

  // Approximate 6-month main growing season share (~74% of annual rainfall during Kiremt/Belg)
  const baselineSeasonalRain = region.annualRainfallMm * 0.74;
  const rainMultiplier = 1 + rainfallAnomalyPct / 100;
  const scenarioSeasonalRain = Math.max(40, baselineSeasonalRain * rainMultiplier);

  // Temperature warming increases crop evapotranspiration (~4.5% per +1°C)
  const etMultiplier = 1 + tempShiftC * 0.045;
  const adjustedWaterDemand = crop.seasonalWaterNeedMm * etMultiplier;

  // Effective moisture captured by soil + supplemental irrigation/mulching
  const soilCaptureFactor =
    soil.id === 'vertisol' ? 0.78 : soil.id === 'nitisol' ? 0.84 : soil.id === 'andosol' ? 0.74 : 0.8;
  const irrigationSupplyMm =
    (irrigationEfficiencyPct / 100) * Math.max(0, adjustedWaterDemand - scenarioSeasonalRain * soilCaptureFactor) * 0.85;

  const effectiveWater = scenarioSeasonalRain * soilCaptureFactor + irrigationSupplyMm;
  const waterDeficitMm = Math.max(0, round1(adjustedWaterDemand - effectiveWater));

  // FAO Ky yield-response factor approximation
  const ky = crop.droughtTolerance === 'High' ? 0.75 : crop.droughtTolerance === 'Moderate' ? 1.05 : 1.25;
  const waterSatisfactionRatio = Math.min(1.06, effectiveWater / adjustedWaterDemand);
  const thermalPenalty =
    tempShiftC > 1.8 && region.meanTempC + tempShiftC > crop.optimalTempMaxC ? (tempShiftC - 1.5) * 0.08 : 0;

  const yieldMultiplier = Math.max(
    0.22,
    Math.min(1.12, 1 - ky * Math.max(0, 1 - waterSatisfactionRatio) - thermalPenalty)
  );

  // Baseline reference under 0% anomaly, 0°C shift, 20% baseline management
  const baselineEffective = baselineSeasonalRain * soilCaptureFactor + 0.15 * Math.max(0, crop.seasonalWaterNeedMm - baselineSeasonalRain * soilCaptureFactor);
  const baselineRatio = Math.min(1.05, baselineEffective / crop.seasonalWaterNeedMm);
  const baselineYieldMult = Math.max(0.28, Math.min(1.08, 1 - ky * Math.max(0, 1 - baselineRatio)));

  const projectedYieldTonsPerHa = round2(crop.baseYieldTonsPerHa * yieldMultiplier);
  const baselineYieldTonsPerHa = round2(crop.baseYieldTonsPerHa * baselineYieldMult);

  const safeHectares = Math.max(0.25, hectares);
  const totalHarvestQuintals = round1(projectedYieldTonsPerHa * 10 * safeHectares);
  const baselineHarvestQuintals = round1(baselineYieldTonsPerHa * 10 * safeHectares);

  const yieldChangePct =
    baselineHarvestQuintals > 0
      ? round1(((totalHarvestQuintals - baselineHarvestQuintals) / baselineHarvestQuintals) * 100)
      : 0;

  const estimatedRevenueEtb = Math.round(totalHarvestQuintals * crop.pricePerQuintalEtb);

  let droughtRisk: ScenarioResult['droughtRisk'] = 'Low';
  if (waterDeficitMm > 160 || yieldMultiplier < 0.62) {
    droughtRisk = 'Severe';
  } else if (waterDeficitMm > 70 || yieldMultiplier < 0.82) {
    droughtRisk = 'Moderate';
  }

  // Generate 6-month seasonal curve (May -> Oct)
  const monthNames = ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'];
  const rainWeights = [0.11, 0.17, 0.26, 0.25, 0.14, 0.07];
  const demandWeights = [0.1, 0.16, 0.23, 0.24, 0.17, 0.1];

  let runningMoisture = 55;
  const monthlySeries: MonthlySimulationPoint[] = monthNames.map((monthLabel, idx) => {
    const baseRain = round1(baselineSeasonalRain * rainWeights[idx]);
    const scenRain = round1(scenarioSeasonalRain * rainWeights[idx]);
    const demand = round1(adjustedWaterDemand * demandWeights[idx]);
    const monthlySupply = scenRain * soilCaptureFactor + irrigationSupplyMm * demandWeights[idx];
    const delta = (monthlySupply - demand) * 0.28;
    runningMoisture = Math.max(15, Math.min(96, round1(runningMoisture + delta)));
    const monthYieldFactor = round2(
      Math.max(0.3, Math.min(1.1, (monthlySupply / Math.max(1, demand)) * (1 - thermalPenalty)))
    );

    return {
      monthLabel,
      baselineRainMm: baseRain,
      scenarioRainMm: scenRain,
      cropWaterNeedMm: demand,
      soilMoisturePct: runningMoisture,
      projectedYieldFactor: monthYieldFactor,
    };
  });

  return {
    seasonalRainMm: round1(scenarioSeasonalRain),
    effectiveWaterMm: round1(effectiveWater),
    cropWaterDemandMm: round1(adjustedWaterDemand),
    waterDeficitMm,
    projectedYieldTonsPerHa,
    totalHarvestQuintals,
    baselineHarvestQuintals,
    yieldChangePct,
    estimatedRevenueEtb,
    droughtRisk,
    monthlySeries,
  };
}

export function buildBaselineWeatherSeries(region: RegionProfile): DailyWeatherPoint[] {
  // Deterministic regional climatology baseline used strictly as transparent fallback if live Open-Meteo is offline
  const seasonInfo = getEthiopianSeason(new Date());
  const rainBase =
    seasonInfo.season === 'Kiremt'
      ? region.annualRainfallMm / 95
      : seasonInfo.season === 'Belg'
        ? region.annualRainfallMm / 170
        : region.annualRainfallMm / 420;

  const points: DailyWeatherPoint[] = [];
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(today.getTime() + i * 86400000);
    const wave = Math.sin((i + region.lat) * 1.15);
    const maxT = round1(region.meanTempC + 5.8 + wave * 1.6);
    const minT = round1(region.meanTempC - 5.2 + wave * 1.1);
    const precip = round1(Math.max(0, rainBase * (0.85 + Math.cos(i * 1.3) * 0.6)));
    const et0 = round1(Math.max(2.2, 3.6 + (maxT - 20) * 0.16 - Math.min(1.2, precip * 0.05)));
    const hum = Math.round(
      Math.max(28, Math.min(92, (seasonInfo.season === 'Kiremt' ? 74 : 52) + Math.min(18, precip * 1.1)))
    );

    points.push({
      date: d.toISOString().slice(0, 10),
      tempMaxC: maxT,
      tempMinC: minT,
      precipitationMm: precip,
      et0Mm: et0,
      humidityPct: hum,
      windKmh: round1(9.5 + Math.abs(wave) * 5.5),
    });
  }
  return points;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
