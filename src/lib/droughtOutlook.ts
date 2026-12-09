import type {
  MonthlyPrecipPoint,
  MonthlyWaterBalancePoint,
  SoilMoistureAnomalyResult,
  SpeiIndicatorResult,
  SpiIndicatorResult,
} from './droughtMath.ts';
import type { SeasonalOutlookSummary, ValidatedRainfallForecast } from './rainfallForecast.ts';

export type DroughtOutlookRiskTier =
  | 'Low Drought Risk'
  | 'Watch / Emerging Dryness'
  | 'Elevated Drought Risk'
  | 'High Drought Risk'
  | 'Monitoring Only (Forecast Unavailable)';

export interface DroughtHorizonOutlook {
  horizonLabel: string;
  targetPeriodLabel: string;
  available: boolean;
  forecastMode: 'Statistical + Climate Forcing' | 'Statistical Land-Memory Only' | 'Unavailable';
  droughtProbabilityPct: number | null; // P(SPI-3 <= -1.0)
  uncertaintyRangePct: [number, number] | null;
  riskTier: DroughtOutlookRiskTier;
  climatologicalBaseRatePct: number | null;
  expectedPrecipitationAnomalyPct: number | null;
  evaporativeDemandSignal: string;
  drivers: string[];
  validationBrierScore: number | null;
  validationSampleSize: number;
  limitationNote: string;
}

export interface DroughtOutlookResult {
  available: boolean;
  issuedAt: string;
  dataDistinctionNotice: string;
  currentMonitoringSnapshot: {
    spi3: number | null;
    spei3: number | null;
    spi12: number | null;
    soilMoistureZ: number | null;
  };
  oneMonthOutlook: DroughtHorizonOutlook;
  threeMonthOutlook: DroughtHorizonOutlook;
  methodSummary: string;
  unavailableReason?: string;
}

function sigmoid(z: number): number {
  const clamped = Math.max(-20, Math.min(20, z));
  return 1 / (1 + Math.exp(-clamped));
}

function logit(p: number): number {
  const safe = Math.min(0.99, Math.max(0.01, p));
  return Math.log(safe / (1 - safe));
}

interface TransitionExample {
  year: number;
  month: number;
  x: number[]; // [1, spi3_z, balance1_z, soil_z, sinM, cosM]
  targetDry: number; // 1 if future 3-month precip z <= -1.0, else 0
}

function fitLogisticRegression(
  examples: TransitionExample[],
  lambda = 0.08,
  epochs = 220,
  lr = 0.08
): number[] {
  const dims = examples[0]?.x.length ?? 6;
  const weights = new Array<number>(dims).fill(0);
  if (examples.length === 0) return weights;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const grad = new Array<number>(dims).fill(0);
    for (const ex of examples) {
      let z = 0;
      for (let j = 0; j < dims; j++) z += weights[j] * ex.x[j];
      const pred = sigmoid(z);
      const err = pred - ex.targetDry;
      for (let j = 0; j < dims; j++) {
        grad[j] += err * ex.x[j];
      }
    }
    for (let j = 0; j < dims; j++) {
      const reg = j === 0 ? 0 : lambda * weights[j];
      weights[j] -= lr * (grad[j] / examples.length + reg);
    }
  }
  return weights;
}

function predictLogistic(weights: number[], x: number[]): number {
  let z = 0;
  for (let j = 0; j < weights.length && j < x.length; j++) {
    z += weights[j] * x[j];
  }
  return sigmoid(z);
}

/**
 * Builds chronological transition training examples from real historical observations
 * using strictly expanding historical stats (years <= t) so no future leakage occurs.
 */
function buildChronologicalDroughtTransitions(
  waterSeries: MonthlyWaterBalancePoint[],
  precipSeries: MonthlyPrecipPoint[],
  leadMonths: 1 | 3
): TransitionExample[] {
  const waterMap = new Map<string, MonthlyWaterBalancePoint>();
  for (const w of waterSeries) {
    waterMap.set(`${w.year}-${w.month}`, w);
  }

  const precipMap = new Map<string, number>();
  for (const p of precipSeries) {
    precipMap.set(`${p.year}-${p.month}`, p.precipMm);
  }
  for (const w of waterSeries) {
    const k = `${w.year}-${w.month}`;
    if (!precipMap.has(k)) precipMap.set(k, w.precipMm);
  }

  const ordered = [...waterSeries].sort((a, b) =>
    a.year !== b.year ? a.year - b.year : a.month - b.month
  );
  const examples: TransitionExample[] = [];

  const getWindow3mPrecip = (y: number, m: number): number | null => {
    let sum = 0;
    for (let off = 0; off < 3; off++) {
      let cm = m - off;
      let cy = y;
      while (cm <= 0) {
        cm += 12;
        cy -= 1;
      }
      const val = precipMap.get(`${cy}-${cm}`);
      if (val === undefined) return null;
      sum += val;
    }
    return sum;
  };

  const addMonths = (y: number, m: number, delta: number): { year: number; month: number } => {
    const total = y * 12 + (m - 1) + delta;
    return { year: Math.floor(total / 12), month: (total % 12) + 1 };
  };

  for (const cur of ordered) {
    const targetYm = addMonths(cur.year, cur.month, leadMonths);
    const future3m = getWindow3mPrecip(targetYm.year, targetYm.month);
    const cur3m = getWindow3mPrecip(cur.year, cur.month);
    if (future3m === null || cur3m === null) continue;

    // Expanding statistics using strictly years < cur.year (at least 10 prior years)
    const past3mForCur: number[] = [];
    const past3mForTarget: number[] = [];
    const pastBalForCur: number[] = [];
    const pastSoilForCur: number[] = [];

    for (let y = cur.year - 35; y < cur.year; y++) {
      const p3Cur = getWindow3mPrecip(y, cur.month);
      if (p3Cur !== null) past3mForCur.push(p3Cur);

      const pastTargetYear = targetYm.year - (cur.year - y);
      const p3Fut = getWindow3mPrecip(pastTargetYear, targetYm.month);
      if (p3Fut !== null) past3mForTarget.push(p3Fut);

      const wPast = waterMap.get(`${y}-${cur.month}`);
      if (wPast) {
        pastBalForCur.push(wPast.balanceMm);
        if (wPast.soil7To28Mean !== null) pastSoilForCur.push(wPast.soil7To28Mean);
      }
    }

    if (past3mForCur.length < 10 || past3mForTarget.length < 10 || pastBalForCur.length < 10) {
      continue;
    }

    const zScore = (val: number, arr: number[]): number => {
      const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
      const variance =
        arr.reduce((s, v) => s + (v - mean) * (v - mean), 0) / Math.max(1, arr.length - 1);
      const sd = Math.sqrt(variance);
      return sd > 1e-4 ? Math.max(-3, Math.min(3, (val - mean) / sd)) : 0;
    };

    const cur3mZ = zScore(cur3m, past3mForCur);
    const bal1Z = zScore(cur.balanceMm, pastBalForCur);
    const soilZ =
      cur.soil7To28Mean !== null && pastSoilForCur.length >= 8
        ? zScore(cur.soil7To28Mean, pastSoilForCur)
        : bal1Z;

    // Future dry outcome: standardized departure <= -1.0 relative to expanding prior climatology
    const futureZ = zScore(future3m, past3mForTarget);
    const targetDry = futureZ <= -1.0 ? 1 : 0;

    const angle = (2 * Math.PI * cur.month) / 12;
    examples.push({
      year: cur.year,
      month: cur.month,
      x: [1, cur3mZ, bal1Z, soilZ, Math.sin(angle), Math.cos(angle)],
      targetDry,
    });
  }

  return examples;
}

function evaluateChronologicalBrier(examples: TransitionExample[]): {
  brier: number | null;
  n: number;
} {
  if (examples.length < 36) return { brier: null, n: 0 };
  const minTrain = Math.max(24, Math.floor(examples.length * 0.45));
  let brierSum = 0;
  let count = 0;

  for (let i = minTrain; i < examples.length; i++) {
    const train = examples.slice(0, i);
    const testEx = examples[i];
    const w = fitLogisticRegression(train, 0.1, 140, 0.08);
    const p = predictLogistic(w, testEx.x);
    brierSum += (p - testEx.targetDry) * (p - testEx.targetDry);
    count++;
  }

  return {
    brier: count > 0 ? Math.round((brierSum / count) * 1000) / 1000 : null,
    n: count,
  };
}

function classifyRiskTier(probPct: number | null, available: boolean): DroughtOutlookRiskTier {
  if (!available || probPct === null) return 'Monitoring Only (Forecast Unavailable)';
  if (probPct >= 55) return 'High Drought Risk';
  if (probPct >= 35) return 'Elevated Drought Risk';
  if (probPct >= 20) return 'Watch / Emerging Dryness';
  return 'Low Drought Risk';
}

export function computeDroughtOutlook(input: {
  issuedAt: string;
  waterSeries: MonthlyWaterBalancePoint[];
  precipSeries: MonthlyPrecipPoint[];
  spi1: SpiIndicatorResult;
  spi3: SpiIndicatorResult;
  spi12: SpiIndicatorResult;
  spei1: SpeiIndicatorResult;
  spei3: SpeiIndicatorResult;
  soilRoot: SoilMoistureAnomalyResult;
  forecast14d: ValidatedRainfallForecast | null;
  seasonalOutlook: SeasonalOutlookSummary | null;
}): DroughtOutlookResult {
  const {
    issuedAt,
    waterSeries,
    precipSeries,
    spi3,
    spi12,
    spei1,
    spei3,
    soilRoot,
    forecast14d,
    seasonalOutlook,
  } = input;

  const spi3Val = spi3.available ? spi3.value : null;
  const spei3Val = spei3.available ? spei3.value : null;
  const spi12Val = spi12.available ? spi12.value : null;
  const soilZVal = soilRoot.available ? soilRoot.zScore : null;

  if (waterSeries.length < 156 || spi3Val === null) {
    const reason =
      'At least 13–15 years of continuous historical monthly precipitation, ET0, and soil moisture records are required to calibrate a statistical drought transition outlook.';
    return {
      available: false,
      issuedAt,
      dataDistinctionNotice:
        'Drought Monitoring measures current/past conditions; Drought Outlook estimates future transition probabilities and cannot run without historical training baselines.',
      currentMonitoringSnapshot: {
        spi3: spi3Val,
        spei3: spei3Val,
        spi12: spi12Val,
        soilMoistureZ: soilZVal,
      },
      oneMonthOutlook: {
        horizonLabel: '1-Month Drought Risk Outlook',
        targetPeriodLabel: 'Unavailable',
        available: false,
        forecastMode: 'Unavailable',
        droughtProbabilityPct: null,
        uncertaintyRangePct: null,
        riskTier: 'Monitoring Only (Forecast Unavailable)',
        climatologicalBaseRatePct: null,
        expectedPrecipitationAnomalyPct: null,
        evaporativeDemandSignal: 'Unavailable',
        drivers: [reason],
        validationBrierScore: null,
        validationSampleSize: 0,
        limitationNote: 'Insufficient historical baseline; showing monitoring results only without fabricating a forecast.',
      },
      threeMonthOutlook: {
        horizonLabel: '3-Month Seasonal Drought Risk Outlook',
        targetPeriodLabel: 'Unavailable',
        available: false,
        forecastMode: 'Unavailable',
        droughtProbabilityPct: null,
        uncertaintyRangePct: null,
        riskTier: 'Monitoring Only (Forecast Unavailable)',
        climatologicalBaseRatePct: null,
        expectedPrecipitationAnomalyPct: null,
        evaporativeDemandSignal: 'Unavailable',
        drivers: [reason],
        validationBrierScore: null,
        validationSampleSize: 0,
        limitationNote: 'Insufficient historical baseline; showing monitoring results only without fabricating a forecast.',
      },
      methodSummary: 'Chronological Logistic Drought Transition Model + NWP/Seasonal Ensemble Forcing',
      unavailableReason: reason,
    };
  }

  const nowDate = new Date(issuedAt);
  const curMonth = nowDate.getUTCMonth() + 1;
  const curYear = nowDate.getUTCFullYear();
  const angle = (2 * Math.PI * curMonth) / 12;
  const featureNow = [
    1,
    Math.max(-3, Math.min(3, spi3Val)),
    Math.max(-3, Math.min(3, spei1.available && spei1.value !== null ? spei1.value : spi3Val)),
    Math.max(-3, Math.min(3, soilZVal ?? spi3Val)),
    Math.sin(angle),
    Math.cos(angle),
  ];

  // 1-Month Transition Model
  const ex1m = buildChronologicalDroughtTransitions(waterSeries, precipSeries, 1);
  const val1m = evaluateChronologicalBrier(ex1m);
  const w1m = fitLogisticRegression(ex1m);
  const baseProb1m = ex1m.length >= 24 ? predictLogistic(w1m, featureNow) : 0.16;
  const climRate1m =
    ex1m.length > 0 ? Math.round((ex1m.reduce((s, e) => s + e.targetDry, 0) / ex1m.length) * 1000) / 10 : 15.9;

  // Apply real 14-day NWP precipitation anomaly forcing if available
  const w14 = forecast14d?.horizonWindows.find((h) => h.id === '1_14d') ?? null;
  const month1Seasonal = seasonalOutlook?.available ? seasonalOutlook.months[0] ?? null : null;

  let logOdds1m = logit(baseProb1m);
  const drivers1m: string[] = [
    `Current 3-month rainfall index (SPI-3 = ${spi3Val.toFixed(2)})`,
    soilZVal !== null
      ? `Root-zone soil moisture memory (z = ${soilZVal.toFixed(2)})`
      : 'Root-zone soil moisture z-score unavailable (using water-balance memory)',
  ];

  let precipAnomaly1mPct: number | null = null;
  let forecastMode1m: DroughtHorizonOutlook['forecastMode'] = 'Statistical Land-Memory Only';
  if (w14 && w14.anomalyPct !== null) {
    forecastMode1m = 'Statistical + Climate Forcing';
    const cappedAnom = Math.max(-80, Math.min(80, w14.anomalyPct));
    logOdds1m += (-cappedAnom / 100) * 0.85;
    precipAnomaly1mPct = w14.anomalyPct;
    drivers1m.push(
      `14-day NWP outlook: ${w14.expectedRainfallMm} mm vs ${w14.historicalSeasonalMeanMm} mm seasonal normal (${w14.anomalyPct >= 0 ? '+' : ''}${w14.anomalyPct}%)`
    );
  } else if (month1Seasonal && month1Seasonal.anomalyPct !== null) {
    forecastMode1m = 'Statistical + Climate Forcing';
    const cappedAnom = Math.max(-80, Math.min(80, month1Seasonal.anomalyPct));
    logOdds1m += (-cappedAnom / 100) * 0.7;
    precipAnomaly1mPct = month1Seasonal.anomalyPct;
    drivers1m.push(
      `Seasonal ensemble month-1 anomaly: ${month1Seasonal.anomalyPct >= 0 ? '+' : ''}${month1Seasonal.anomalyPct}%`
    );
  }

  const prob1mPct = Math.round(sigmoid(logOdds1m) * 100);
  const spread1m = w14?.uncertaintyMm && w14.historicalSeasonalMeanMm && w14.historicalSeasonalMeanMm > 5
    ? Math.min(22, Math.max(8, Math.round((w14.uncertaintyMm / w14.historicalSeasonalMeanMm) * 18)))
    : 12;

  // 3-Month Transition Model
  const ex3m = buildChronologicalDroughtTransitions(waterSeries, precipSeries, 3);
  const val3m = evaluateChronologicalBrier(ex3m);
  const w3m = fitLogisticRegression(ex3m);
  const baseProb3m = ex3m.length >= 24 ? predictLogistic(w3m, featureNow) : 0.16;
  const climRate3m =
    ex3m.length > 0 ? Math.round((ex3m.reduce((s, e) => s + e.targetDry, 0) / ex3m.length) * 1000) / 10 : 15.9;

  let logOdds3m = logit(baseProb3m);
  const drivers3m: string[] = [
    `Antecedent basin & soil state (SPI-3 = ${spi3Val.toFixed(2)}${spi12Val !== null ? `, SPI-12 = ${spi12Val.toFixed(2)}` : ''})`,
  ];

  let precipAnomaly3mPct: number | null = null;
  let forecastMode3m: DroughtHorizonOutlook['forecastMode'] = 'Statistical Land-Memory Only';
  let spread3m = 16;

  if (seasonalOutlook?.available && seasonalOutlook.months.length > 0) {
    const validMonths = seasonalOutlook.months.filter(
      (m) => m.ensembleMeanMm !== null && m.historicalMonthlyMeanMm !== null
    );
    if (validMonths.length > 0) {
      forecastMode3m = 'Statistical + Climate Forcing';
      const totalEns = validMonths.reduce((s, m) => s + (m.ensembleMeanMm ?? 0), 0);
      const totalHist = validMonths.reduce((s, m) => s + (m.historicalMonthlyMeanMm ?? 0), 0);
      if (totalHist >= 10) {
        precipAnomaly3mPct = Math.round(((totalEns - totalHist) / totalHist) * 1000) / 10;
        const capped = Math.max(-75, Math.min(75, precipAnomaly3mPct));
        logOdds3m += (-capped / 100) * 1.1;
        drivers3m.push(
          `Seasonal coupled ensemble (${validMonths[0].ensembleMembersCount} members): ${Math.round(totalEns)} mm vs ${Math.round(totalHist)} mm normal (${precipAnomaly3mPct >= 0 ? '+' : ''}${precipAnomaly3mPct}%)`
        );
      }
      const p10Sum = validMonths.reduce((s, m) => s + (m.ensembleP10Mm ?? 0), 0);
      const p90Sum = validMonths.reduce((s, m) => s + (m.ensembleP90Mm ?? 0), 0);
      if (totalHist >= 10) {
        spread3m = Math.min(28, Math.max(11, Math.round(((p90Sum - p10Sum) / totalHist) * 14)));
      }
    }
  } else {
    drivers3m.push('90-day seasonal climate ensemble unavailable; outlook relies strictly on land-surface persistence.');
  }

  // Temperature / ET0 demand check
  const recentWater = waterSeries.slice(-2);
  const recentEt0 = recentWater.length > 0 ? recentWater[recentWater.length - 1].et0Mm : null;
  const sameMonthEt0s = waterSeries
    .filter((w) => w.month === recentWater[recentWater.length - 1]?.month)
    .map((w) => w.et0Mm);
  const meanEt0 =
    sameMonthEt0s.length > 0 ? sameMonthEt0s.reduce((a, b) => a + b, 0) / sameMonthEt0s.length : null;
  let et0Signal = 'Near seasonal evaporative demand';
  if (recentEt0 !== null && meanEt0 !== null && meanEt0 > 5) {
    const et0Pct = Math.round(((recentEt0 - meanEt0) / meanEt0) * 1000) / 10;
    et0Signal = `FAO-56 ET₀ ${et0Pct >= 0 ? '+' : ''}${et0Pct}% vs seasonal mean (${recentEt0.toFixed(0)} vs ${meanEt0.toFixed(0)} mm/mo)`;
    if (et0Pct >= 8) {
      logOdds1m += 0.18;
      logOdds3m += 0.18;
      drivers3m.push(`Elevated evaporative demand (${et0Signal})`);
    }
  }

  const prob3mPct = Math.round(sigmoid(logOdds3m) * 100);
  const next1Label = `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][curMonth % 12]} ${curMonth === 12 ? curYear + 1 : curYear}`;
  const end3Idx = (curMonth + 2) % 12;
  const end3Year = curMonth + 3 > 12 ? curYear + 1 : curYear;
  const next3Label = `${next1Label} – ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][end3Idx]} ${end3Year}`;

  return {
    available: true,
    issuedAt,
    dataDistinctionNotice:
      'Monitoring indices (SPI, SPEI, Soil Moisture, NDVI) describe PAST/CURRENT moisture deficits. The Outlook below estimates FUTURE drought onset/persistence probability (SPI-3 <= -1.0) over upcoming 1-month and 3-month windows.',
    currentMonitoringSnapshot: {
      spi3: spi3Val,
      spei3: spei3Val,
      spi12: spi12Val,
      soilMoistureZ: soilZVal,
    },
    oneMonthOutlook: {
      horizonLabel: '1-Month Drought Transition Outlook',
      targetPeriodLabel: next1Label,
      available: ex1m.length >= 24,
      forecastMode: forecastMode1m,
      droughtProbabilityPct: prob1mPct,
      uncertaintyRangePct: [Math.max(1, prob1mPct - spread1m), Math.min(99, prob1mPct + spread1m)],
      riskTier: classifyRiskTier(prob1mPct, ex1m.length >= 24),
      climatologicalBaseRatePct: climRate1m,
      expectedPrecipitationAnomalyPct: precipAnomaly1mPct,
      evaporativeDemandSignal: et0Signal,
      drivers: drivers1m,
      validationBrierScore: val1m.brier,
      validationSampleSize: val1m.n,
      limitationNote:
        '1-month drought risk combines antecedent soil/rainfall memory with 14-day NWP forcing. Rapid onset convective rains in weeks 3–4 remain uncertain.',
    },
    threeMonthOutlook: {
      horizonLabel: '3-Month Seasonal Drought Risk Outlook',
      targetPeriodLabel: next3Label,
      available: ex3m.length >= 24 && seasonalOutlook?.available === true,
      forecastMode: forecastMode3m,
      droughtProbabilityPct: seasonalOutlook?.available ? prob3mPct : null,
      uncertaintyRangePct: seasonalOutlook?.available
        ? [Math.max(1, prob3mPct - spread3m), Math.min(99, prob3mPct + spread3m)]
        : null,
      riskTier: classifyRiskTier(prob3mPct, ex3m.length >= 24 && seasonalOutlook?.available === true),
      climatologicalBaseRatePct: climRate3m,
      expectedPrecipitationAnomalyPct: precipAnomaly3mPct,
      evaporativeDemandSignal: et0Signal,
      drivers: drivers3m,
      validationBrierScore: val3m.brier,
      validationSampleSize: val3m.n,
      limitationNote: seasonalOutlook?.available
        ? '3-month outlook combines calibrated land-memory logistic regression with multi-member seasonal climate anomalies. Seasonal skill varies by Ethiopian rainfall regime (higher in Kiremt ENSO-teleconnected highlands than Belg).'
        : 'Seasonal climate outlook unavailable; refuse to issue a 3-month drought forecast from land-surface persistence alone.',
    },
    methodSummary:
      'Expanding-Origin Chronological Logistic Regression (trained on historical SPI-3, SPEI-1, Soil Moisture z-scores, and seasonal harmonics) updated with 14-day NWP & Seasonal Ensemble Precipitation Forcing',
  };
}
