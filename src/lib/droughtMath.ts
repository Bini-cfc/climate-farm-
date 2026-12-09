export type SpiClassification =
  | 'Extremely wet'
  | 'Very wet'
  | 'Moderately wet'
  | 'Near normal'
  | 'Moderately dry'
  | 'Severely dry'
  | 'Extremely dry';

export interface MonthlyPrecipPoint {
  year: number;
  month: number; // 1..12
  precipMm: number; // total monthly mm
}

export interface MonthlyWaterBalancePoint {
  year: number;
  month: number; // 1..12
  precipMm: number;
  et0Mm: number;
  balanceMm: number; // precipMm - et0Mm
  soil0To7Mean: number | null;
  soil7To28Mean: number | null;
  validDays: number;
}

export interface DailyArchivePoint {
  date: string;
  precipMm: number | null;
  et0Mm: number | null;
  tempMeanC: number | null;
  soilMoisture0To7: number | null;
  soilMoisture7To28: number | null;
}

export interface ModisNdviObservation {
  modisDate: string;
  calendarDate: string;
  ndvi: number | null; // scaled -0.2..1.0, null if masked/fill
  isValid: boolean;
}

export type DroughtRiskCategoryLabel =
  | 'Extremely wet'
  | 'Severely wet'
  | 'Moderately wet'
  | 'Near normal'
  | 'Moderate drought'
  | 'Severe drought'
  | 'Extreme drought';

export interface SpiIndicatorResult {
  timescaleMonths: 1 | 3 | 6 | 12;
  available: boolean;
  dataState?: DroughtDataState;
  value: number | null;
  classification: SpiClassification | 'Insufficient data' | 'Rate limited' | 'Service unavailable';
  droughtCategory?: DroughtRiskCategoryLabel;
  targetPeriodLabel: string;
  observedAccumulatedMm: number | null;
  baselineMeanMm: number | null;
  anomalyPct: number | null;
  sampleYears: number;
  referencePeriod: string;
  methodology: string;
  reason?: string;
}

export type DroughtDataState =
  | 'success'
  | 'cached'
  | 'rate_limited'
  | 'insufficient_data'
  | 'service_unavailable';

export interface SpeiIndicatorResult {
  timescaleMonths: 1 | 3 | 6 | 12;
  available: boolean;
  dataState?: DroughtDataState;
  value: number | null;
  classification: SpiClassification | 'Insufficient data' | 'Rate limited' | 'Service unavailable';
  droughtCategory?: DroughtRiskCategoryLabel;
  targetPeriodLabel: string;
  observedBalanceMm: number | null;
  baselineMeanBalanceMm: number | null;
  sampleYears: number;
  missingObservationsCount?: number;
  referencePeriod: string;
  methodology: string;
  reason?: string;
}

export interface SoilMoistureAnomalyResult {
  available: boolean;
  dataState?: DroughtDataState;
  provider: string;
  depthLabel: string;
  currentMeanM3M3: number | null;
  baselineMeanM3M3: number | null;
  anomalyM3M3: number | null;
  anomalyPct: number | null;
  zScore: number | null;
  status:
    | 'Severely dry soil'
    | 'Abnormally dry soil'
    | 'Normal soil moisture'
    | 'Wet soil anomaly'
    | 'Insufficient data'
    | 'Rate limited'
    | 'Service unavailable';
  currentWindowLabel: string;
  referencePeriod: string;
  sampleYears: number;
  missingObservationsCount?: number;
  methodology: string;
  reason?: string;
}

export interface VegetationAnomalyResult {
  available: boolean;
  provider: string;
  latestDate: string | null;
  latestNdvi: number | null;
  seasonalBaselineMeanNdvi: number | null;
  anomalyNdvi: number | null;
  anomalyPct: number | null;
  zScore: number | null;
  vciPct: number | null;
  validBaselineYears: number;
  missingObservationsCount: number;
  status: 'Stressed vegetation' | 'Below seasonal normal' | 'Normal vegetation' | 'Above seasonal normal' | 'Insufficient data';
  methodology: string;
  reason?: string;
}

export interface RecentWaterBalanceWindow {
  windowDays: number;
  precipMm: number | null;
  et0Mm: number | null;
  balanceMm: number | null;
  aridityRatio: number | null; // P / ET0 over recent 60 days
  soilMoisture7To28Mean: number | null;
  soilMoisture0To7Mean: number | null;
  latestDate: string | null;
  source: string;
}

export interface AridityAssessment {
  available: boolean;
  annualMeanPrecipMm: number | null;
  annualMeanEt0Mm: number | null;
  aridityIndex: number | null; // UNEP AI = P_annual / ET0_annual
  classification: 'Hyper-arid' | 'Arid' | 'Semi-arid' | 'Dry sub-humid' | 'Humid' | 'Insufficient data';
  recent60dPrecipMm: number | null;
  recent60dEt0Mm: number | null;
  recent60dBalanceMm: number | null;
  recent60dAridityRatio: number | null;
}

export interface DroughtCategoryAssessment {
  available: boolean;
  dataState?: DroughtDataState;
  status:
    | 'No drought'
    | 'Watch / Short-term dryness'
    | 'Moderately dry'
    | 'Severely dry'
    | 'Extremely dry'
    | 'Insufficient data'
    | 'Rate limited'
    | 'Service unavailable';
  summary: string;
  basis: string;
}

export interface MultiTypeDroughtAssessment {
  overall?: DroughtCategoryAssessment;
  meteorological: DroughtCategoryAssessment;
  agricultural: DroughtCategoryAssessment;
  hydrological: DroughtCategoryAssessment;
}

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function classifyStandardizedIndex(value: number): SpiClassification {
  if (value >= 2.0) return 'Extremely wet';
  if (value >= 1.5) return 'Very wet';
  if (value >= 1.0) return 'Moderately wet';
  if (value > -1.0) return 'Near normal';
  if (value > -1.5) return 'Moderately dry';
  if (value > -2.0) return 'Severely dry';
  return 'Extremely dry';
}

export function classifyDroughtRiskCategory(value: number): DroughtRiskCategoryLabel {
  if (value >= 2.0) return 'Extremely wet';
  if (value >= 1.5) return 'Severely wet';
  if (value >= 1.0) return 'Moderately wet';
  if (value > -1.0) return 'Near normal';
  if (value > -1.5) return 'Moderate drought';
  if (value > -2.0) return 'Severe drought';
  return 'Extreme drought';
}

/**
 * Lanczos log-gamma approximation for positive real x.
 */
function logGamma(z: number): number {
  const p = [
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const t0 = z - 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < p.length; i++) {
    x += p[i] / (t0 + i + 1);
  }
  const t = t0 + p.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (t0 + 0.5) * Math.log(t) - t + Math.log(x);
}

/**
 * Regularized lower incomplete gamma P(a, x) = gamma(a, x) / Gamma(a).
 */
export function regularizedGammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  if (a <= 0) return 0;

  const gln = logGamma(a);
  if (x < a + 1) {
    let ap = a;
    let del = 1 / a;
    let sum = del;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-10) {
        return Math.min(1, Math.max(0, sum * Math.exp(-x + a * Math.log(x) - gln)));
      }
    }
    return Math.min(1, Math.max(0, sum * Math.exp(-x + a * Math.log(x) - gln)));
  }

  // Continued fraction representation for Q(a, x) = 1 - P(a, x)
  let b = x + 1 - a;
  let c = 1 / 1e-30;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = b + an / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-10) break;
  }
  const q = Math.exp(-x + a * Math.log(x) - gln) * h;
  return Math.min(1, Math.max(0, 1 - q));
}

/**
 * Abramowitz & Stegun (1964) / WMO SPI inverse standard normal approximation.
 */
export function inverseNormalCdf(pRaw: number): number {
  const p = Math.min(0.9995, Math.max(0.0005, pRaw));
  const c0 = 2.515517;
  const c1 = 0.802853;
  const c2 = 0.010328;
  const d1 = 1.432788;
  const d2 = 0.189269;
  const d3 = 0.001308;

  const isUpper = p > 0.5;
  const q = isUpper ? 1 - p : p;
  const t = Math.sqrt(-2.0 * Math.log(q));
  const zMag = t - (c0 + c1 * t + c2 * t * t) / (1 + d1 * t + d2 * t * t + d3 * t * t * t);
  return isUpper ? zMag : -zMag;
}

function rollingSumByTargetEndMonth(
  series: MonthlyPrecipPoint[],
  timescale: 1 | 3 | 6 | 12,
  targetYear: number,
  targetMonth: number
): Array<{ year: number; sumMm: number }> {
  const lookup = new Map<string, number>();
  for (const pt of series) {
    lookup.set(`${pt.year}-${pt.month}`, pt.precipMm);
  }

  const years = Array.from(new Set(series.map((s) => s.year))).sort((a, b) => a - b);
  const out: Array<{ year: number; sumMm: number }> = [];

  for (const yr of years) {
    if (yr > targetYear) continue;
    let sum = 0;
    let complete = true;
    for (let offset = 0; offset < timescale; offset++) {
      let m = targetMonth - offset;
      let y = yr;
      while (m <= 0) {
        m += 12;
        y -= 1;
      }
      const val = lookup.get(`${y}-${m}`);
      if (val === undefined || !Number.isFinite(val)) {
        complete = false;
        break;
      }
      sum += val;
    }
    if (complete) {
      out.push({ year: yr, sumMm: Math.round(sum * 100) / 100 });
    }
  }
  return out;
}

function formatWindowLabel(targetYear: number, targetMonth: number, timescale: 1 | 3 | 6 | 12): string {
  const endLabel = `${MONTH_ABBR[targetMonth - 1]} ${targetYear}`;
  if (timescale === 1) return endLabel;
  let startM = targetMonth - (timescale - 1);
  let startY = targetYear;
  while (startM <= 0) {
    startM += 12;
    startY -= 1;
  }
  return `${MONTH_ABBR[startM - 1]} ${startY} – ${endLabel}`;
}

export function computeSPI(
  series: MonthlyPrecipPoint[],
  timescale: 1 | 3 | 6 | 12,
  targetYear?: number,
  targetMonth?: number
): SpiIndicatorResult {
  const sorted = [...series].sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
  const last = sorted[sorted.length - 1];
  const resolvedYear = targetYear ?? last?.year;
  const resolvedMonth = targetMonth ?? last?.month;

  if (!resolvedYear || !resolvedMonth) {
    return {
      timescaleMonths: timescale,
      available: false,
      value: null,
      classification: 'Insufficient data',
      targetPeriodLabel: 'N/A',
      observedAccumulatedMm: null,
      baselineMeanMm: null,
      anomalyPct: null,
      sampleYears: 0,
      referencePeriod: 'N/A',
      methodology: 'WMO 2-Parameter Gamma MLE + Zero-Inflation',
      reason: 'No monthly precipitation observations available.',
    };
  }

  const samples = rollingSumByTargetEndMonth(sorted, timescale, resolvedYear, resolvedMonth);
  const targetSample = samples.find((s) => s.year === resolvedYear);
  const targetLabel = formatWindowLabel(resolvedYear, resolvedMonth, timescale);

  if (!targetSample || samples.length < 15) {
    return {
      timescaleMonths: timescale,
      available: false,
      value: null,
      classification: 'Insufficient data',
      targetPeriodLabel: targetLabel,
      observedAccumulatedMm: targetSample ? targetSample.sumMm : null,
      baselineMeanMm: null,
      anomalyPct: null,
      sampleYears: samples.length,
      referencePeriod: samples.length > 0 ? `${samples[0].year}–${samples[samples.length - 1].year}` : 'N/A',
      methodology: 'WMO 2-Parameter Gamma MLE + Zero-Inflation',
      reason: `Minimum 15 historical years required for valid ${timescale}-month Gamma standardization (found ${samples.length}).`,
    };
  }

  const values = samples.map((s) => s.sumMm);
  const baselineMean = values.reduce((a, b) => a + b, 0) / values.length;
  const zeroCount = values.filter((v) => v <= 0.1).length;
  const positives = values.filter((v) => v > 0.1);
  const qZero = zeroCount / values.length;
  const refPeriod = `${samples[0].year}–${samples[samples.length - 1].year} (${samples.length} yrs)`;

  let cumulativeProb: number;
  if (positives.length < 5 || baselineMean <= 0.5) {
    // Hyper-arid dry month climatology: rank-based Weibull empirical probability
    const rankLessOrEq = values.filter((v) => v <= targetSample.sumMm).length;
    cumulativeProb = rankLessOrEq / (values.length + 1);
  } else {
    const posMean = positives.reduce((a, b) => a + b, 0) / positives.length;
    const meanLog = positives.reduce((a, b) => a + Math.log(b), 0) / positives.length;
    const A = Math.log(posMean) - meanLog;

    if (A <= 1e-6) {
      const rankLessOrEq = values.filter((v) => v <= targetSample.sumMm).length;
      cumulativeProb = rankLessOrEq / (values.length + 1);
    } else {
      const alpha = (1 + Math.sqrt(1 + (4 * A) / 3)) / (4 * A);
      const beta = posMean / alpha;
      if (targetSample.sumMm <= 0.1) {
        cumulativeProb = qZero > 0 ? qZero * 0.5 : 1 / (2 * values.length);
      } else {
        const gProb = regularizedGammaP(alpha, targetSample.sumMm / beta);
        cumulativeProb = qZero + (1 - qZero) * gProb;
      }
    }
  }

  const spi = Math.round(inverseNormalCdf(cumulativeProb) * 100) / 100;
  const anomalyPct =
    baselineMean > 0.5 ? Math.round(((targetSample.sumMm - baselineMean) / baselineMean) * 1000) / 10 : null;

  return {
    timescaleMonths: timescale,
    available: true,
    value: spi,
    classification: classifyStandardizedIndex(spi),
    droughtCategory: classifyDroughtRiskCategory(spi),
    targetPeriodLabel: targetLabel,
    observedAccumulatedMm: Math.round(targetSample.sumMm * 10) / 10,
    baselineMeanMm: Math.round(baselineMean * 10) / 10,
    anomalyPct,
    sampleYears: samples.length,
    referencePeriod: refPeriod,
    methodology: 'WMO 2-Parameter Gamma MLE with Zero-Inflation (Thom 1958)',
  };
}

/**
 * Computes SPEI (Standardized Precipitation Evapotranspiration Index)
 * using Vicente-Serrano et al. (2010) 3-parameter Log-Logistic distribution
 * fitted via Probability Weighted Moments (PWM) on D = P - ET0.
 */
export function computeSPEI(
  series: MonthlyWaterBalancePoint[],
  timescale: 1 | 3 | 6 | 12,
  targetYear?: number,
  targetMonth?: number
): SpeiIndicatorResult {
  const sorted = [...series].sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
  const last = sorted[sorted.length - 1];
  const resolvedYear = targetYear ?? last?.year;
  const resolvedMonth = targetMonth ?? last?.month;

  if (!resolvedYear || !resolvedMonth) {
    return {
      timescaleMonths: timescale,
      available: false,
      value: null,
      classification: 'Insufficient data',
      targetPeriodLabel: 'N/A',
      observedBalanceMm: null,
      baselineMeanBalanceMm: null,
      sampleYears: 0,
      referencePeriod: 'N/A',
      methodology: 'Vicente-Serrano Log-Logistic PWM on (P - FAO-56 ET0)',
      reason: 'No monthly water balance observations available.',
    };
  }

  const completeMonths = sorted.filter(
    (pt) =>
      pt.validDays >= 20 &&
      Number.isFinite(pt.precipMm) &&
      Number.isFinite(pt.et0Mm) &&
      Number.isFinite(pt.balanceMm)
  );
  const excludedPartialMonths = sorted.length - completeMonths.length;

  const lookup = new Map<string, number>();
  for (const pt of completeMonths) {
    lookup.set(`${pt.year}-${pt.month}`, pt.balanceMm);
  }
  const years = Array.from(new Set(completeMonths.map((s) => s.year))).sort((a, b) => a - b);
  const samples: Array<{ year: number; balanceMm: number }> = [];

  for (const yr of years) {
    if (yr > resolvedYear) continue;
    let sum = 0;
    let complete = true;
    for (let offset = 0; offset < timescale; offset++) {
      let m = resolvedMonth - offset;
      let y = yr;
      while (m <= 0) {
        m += 12;
        y -= 1;
      }
      const val = lookup.get(`${y}-${m}`);
      if (val === undefined || !Number.isFinite(val)) {
        complete = false;
        break;
      }
      sum += val;
    }
    if (complete) {
      samples.push({ year: yr, balanceMm: Math.round(sum * 100) / 100 });
    }
  }

  const targetSample = samples.find((s) => s.year === resolvedYear);
  const targetLabel = formatWindowLabel(resolvedYear, resolvedMonth, timescale);

  if (!targetSample || samples.length < 15) {
    return {
      timescaleMonths: timescale,
      available: false,
      dataState: 'insufficient_data',
      value: null,
      classification: 'Insufficient data',
      targetPeriodLabel: targetLabel,
      observedBalanceMm: targetSample ? targetSample.balanceMm : null,
      baselineMeanBalanceMm: null,
      sampleYears: samples.length,
      missingObservationsCount: excludedPartialMonths,
      referencePeriod: samples.length > 0 ? `${samples[0].year}–${samples[samples.length - 1].year}` : 'N/A',
      methodology: 'Vicente-Serrano Log-Logistic PWM on (P - FAO-56 ET0)',
      reason: `Minimum 15 historical years of complete monthly P & ET0 required for ${timescale}-month SPEI calibration (found ${samples.length}${excludedPartialMonths > 0 ? `, ${excludedPartialMonths} incomplete month(s) excluded` : ''}).`,
    };
  }

  const N = samples.length;
  const sortedVals = [...samples.map((s) => s.balanceMm)].sort((a, b) => a - b);
  const baselineMean = sortedVals.reduce((a, b) => a + b, 0) / N;

  // Unbiased Probability Weighted Moments w_0, w_1, w_2 (Hosking 1990 plotting position F_i = (i - 0.35)/N)
  let w0 = 0;
  let w1 = 0;
  let w2 = 0;
  for (let i = 0; i < N; i++) {
    const f = (i + 1 - 0.35) / N;
    const x = sortedVals[i];
    w0 += x;
    w1 += x * (1 - f);
    w2 += x * (1 - f) * (1 - f);
  }
  w0 /= N;
  w1 /= N;
  w2 /= N;

  const denom = 6 * w1 - w0 - 6 * w2;
  let prob: number;
  if (Math.abs(denom) < 1e-6) {
    const rank = sortedVals.filter((v) => v <= targetSample.balanceMm).length;
    prob = (rank - 0.35) / N;
  } else {
    const beta = (2 * w1 - w0) / denom;
    if (beta <= 1.05 || !Number.isFinite(beta)) {
      const rank = sortedVals.filter((v) => v <= targetSample.balanceMm).length;
      prob = (rank - 0.35) / N;
    } else {
      const g1 = Math.exp(logGamma(1 + 1 / beta));
      const g2 = Math.exp(logGamma(1 - 1 / beta));
      const alpha = ((w0 - 2 * w1) * beta) / (g1 * g2);
      const gamma = w0 - alpha * g1 * g2;

      if (alpha <= 0 || targetSample.balanceMm <= gamma) {
        const rank = sortedVals.filter((v) => v <= targetSample.balanceMm).length;
        prob = Math.max(0.002, (rank - 0.35) / N);
      } else {
        const ratio = alpha / (targetSample.balanceMm - gamma);
        prob = 1 / (1 + Math.pow(ratio, beta));
      }
    }
  }

  const spei = Math.round(inverseNormalCdf(prob) * 100) / 100;
  return {
    timescaleMonths: timescale,
    available: true,
    value: spei,
    classification: classifyStandardizedIndex(spei),
    droughtCategory: classifyDroughtRiskCategory(spei),
    targetPeriodLabel: targetLabel,
    observedBalanceMm: Math.round(targetSample.balanceMm * 10) / 10,
    baselineMeanBalanceMm: Math.round(baselineMean * 10) / 10,
    sampleYears: N,
    missingObservationsCount: excludedPartialMonths,
    referencePeriod: `${samples[0].year}–${samples[samples.length - 1].year} (${N} yrs)`,
    methodology: 'Vicente-Serrano Log-Logistic PWM on (P - FAO-56 ET0)',
  };
}

/**
 * Computes Root-Zone or Topsoil Moisture Anomaly comparing the most recent
 * 14-day window against the identical calendar day-of-year window across historical years.
 */
export function computeSoilMoistureAnomaly(
  daily: DailyArchivePoint[],
  depth: '0-7cm' | '7-28cm' = '7-28cm'
): SoilMoistureAnomalyResult {
  const depthLabel = depth === '0-7cm' ? 'Topsoil (0–7 cm)' : 'Root-zone (7–28 cm)';
  const validDaily = daily.filter((d) => {
    const val = depth === '0-7cm' ? d.soilMoisture0To7 : d.soilMoisture7To28;
    return val !== null && Number.isFinite(val);
  });

  const missingSoilDays = daily.length - validDaily.length;

  if (validDaily.length < 365) {
    return {
      available: false,
      dataState: 'insufficient_data',
      provider: 'Copernicus ERA5-Land Reanalysis (via Open-Meteo Archive)',
      depthLabel,
      currentMeanM3M3: null,
      baselineMeanM3M3: null,
      anomalyM3M3: null,
      anomalyPct: null,
      zScore: null,
      status: 'Insufficient data',
      currentWindowLabel: 'N/A',
      referencePeriod: 'N/A',
      sampleYears: 0,
      missingObservationsCount: missingSoilDays,
      methodology: '14-day Same-Calendar-Window Z-Score & % Departure',
      reason: 'Insufficient multi-year ERA5-Land soil moisture archive records.',
    };
  }

  const recent14 = validDaily.slice(-14);
  const currentMean =
    recent14.reduce(
      (sum, d) => sum + ((depth === '0-7cm' ? d.soilMoisture0To7 : d.soilMoisture7To28) ?? 0),
      0
    ) / recent14.length;

  const endDateStr = recent14[recent14.length - 1].date;
  const startDateStr = recent14[0].date;
  const latestYear = Number(endDateStr.slice(0, 4));
  const targetMmDdSet = new Set(recent14.map((d) => d.date.slice(5))); // MM-DD set

  const byYear = new Map<number, number[]>();
  for (const d of validDaily) {
    const yr = Number(d.date.slice(0, 4));
    const mmdd = d.date.slice(5);
    if (yr < latestYear && targetMmDdSet.has(mmdd)) {
      const val = depth === '0-7cm' ? d.soilMoisture0To7! : d.soilMoisture7To28!;
      const arr = byYear.get(yr) ?? [];
      arr.push(val);
      byYear.set(yr, arr);
    }
  }

  const yearlyMeans: number[] = [];
  const validYears: number[] = [];
  for (const [yr, vals] of Array.from(byYear.entries()).sort((a, b) => a[0] - b[0])) {
    if (vals.length >= 10) {
      yearlyMeans.push(vals.reduce((a, b) => a + b, 0) / vals.length);
      validYears.push(yr);
    }
  }

  if (yearlyMeans.length < 10) {
    return {
      available: false,
      dataState: 'insufficient_data',
      provider: 'Copernicus ERA5-Land Reanalysis (via Open-Meteo Archive)',
      depthLabel,
      currentMeanM3M3: Math.round(currentMean * 1000) / 1000,
      baselineMeanM3M3: null,
      anomalyM3M3: null,
      anomalyPct: null,
      zScore: null,
      status: 'Insufficient data',
      currentWindowLabel: `${startDateStr} to ${endDateStr}`,
      referencePeriod: 'N/A',
      sampleYears: yearlyMeans.length,
      missingObservationsCount: missingSoilDays,
      methodology: '14-day Same-Calendar-Window Z-Score & % Departure',
      reason: `Minimum 10 baseline years required (found ${yearlyMeans.length}).`,
    };
  }

  const baseMean = yearlyMeans.reduce((a, b) => a + b, 0) / yearlyMeans.length;
  const variance =
    yearlyMeans.reduce((sum, x) => sum + (x - baseMean) * (x - baseMean), 0) /
    (yearlyMeans.length - 1);
  const stdDev = Math.sqrt(variance);

  const anomalyAbs = currentMean - baseMean;
  const anomalyPct = baseMean > 0 ? Math.round((anomalyAbs / baseMean) * 1000) / 10 : null;
  const zScore = stdDev > 0.002 ? Math.round((anomalyAbs / stdDev) * 100) / 100 : 0;

  let status: SoilMoistureAnomalyResult['status'] = 'Normal soil moisture';
  if (zScore <= -1.5) status = 'Severely dry soil';
  else if (zScore <= -1.0) status = 'Abnormally dry soil';
  else if (zScore >= 1.0) status = 'Wet soil anomaly';

  return {
    available: true,
    provider: 'Copernicus ERA5-Land Reanalysis (via Open-Meteo Archive)',
    depthLabel,
    currentMeanM3M3: Math.round(currentMean * 1000) / 1000,
    baselineMeanM3M3: Math.round(baseMean * 1000) / 1000,
    anomalyM3M3: Math.round(anomalyAbs * 1000) / 1000,
    anomalyPct,
    zScore,
    status,
    currentWindowLabel: `${startDateStr} to ${endDateStr}`,
    referencePeriod: `${validYears[0]}–${validYears[validYears.length - 1]} (${validYears.length} yrs)`,
    sampleYears: yearlyMeans.length,
    missingObservationsCount: missingSoilDays,
    methodology: '14-day Same-Calendar-Window Z-Score on ERA5-Land Volumetric Soil Water',
  };
}

export function computeNdviAnomaly(
  latestValid: ModisNdviObservation | null,
  historicalSameSeason: ModisNdviObservation[],
  totalRequestedCount: number
): VegetationAnomalyResult {
  const validHist = historicalSameSeason.filter(
    (o): o is ModisNdviObservation & { ndvi: number } => o.isValid && o.ndvi !== null
  );
  const missingObservationsCount = Math.max(0, totalRequestedCount - validHist.length - (latestValid?.isValid ? 1 : 0));

  if (!latestValid || !latestValid.isValid || latestValid.ndvi === null || validHist.length < 4) {
    return {
      available: false,
      provider: 'NASA MODIS Terra MOD13Q1 (250m 16-Day NDVI via ORNL DAAC)',
      latestDate: latestValid?.calendarDate ?? null,
      latestNdvi: latestValid?.ndvi ?? null,
      seasonalBaselineMeanNdvi: null,
      anomalyNdvi: null,
      anomalyPct: null,
      zScore: null,
      vciPct: null,
      validBaselineYears: validHist.length,
      missingObservationsCount,
      status: 'Insufficient data',
      methodology: 'Same-DOY Multi-Year MODIS Seasonal Anomaly & VCI',
      reason:
        !latestValid || !latestValid.isValid
          ? 'Latest satellite composite pixel is masked or missing.'
          : `Only ${validHist.length} unmasked same-season historical composites available (need at least 4).`,
    };
  }

  const vals = validHist.map((v) => v.ndvi);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const variance = vals.reduce((s, x) => s + (x - mean) * (x - mean), 0) / (vals.length - 1);
  const stdDev = Math.sqrt(variance);

  const anomalyNdvi = Math.round((latestValid.ndvi - mean) * 1000) / 1000;
  const anomalyPct = mean > 0.05 ? Math.round(((latestValid.ndvi - mean) / mean) * 1000) / 10 : null;
  const zScore = stdDev >= 0.015 ? Math.round(((latestValid.ndvi - mean) / stdDev) * 100) / 100 : null;
  const vciPct =
    max - min >= 0.04
      ? Math.max(0, Math.min(100, Math.round(((latestValid.ndvi - min) / (max - min)) * 100)))
      : null;

  let status: VegetationAnomalyResult['status'] = 'Normal vegetation';
  if ((zScore !== null && zScore <= -1.5) || (anomalyPct !== null && anomalyPct <= -20)) {
    status = 'Stressed vegetation';
  } else if ((zScore !== null && zScore <= -0.8) || (anomalyPct !== null && anomalyPct <= -10)) {
    status = 'Below seasonal normal';
  } else if ((zScore !== null && zScore >= 0.8) || (anomalyPct !== null && anomalyPct >= 10)) {
    status = 'Above seasonal normal';
  }

  return {
    available: true,
    provider: 'NASA MODIS Terra MOD13Q1 (250m 16-Day NDVI via ORNL DAAC)',
    latestDate: latestValid.calendarDate,
    latestNdvi: Math.round(latestValid.ndvi * 1000) / 1000,
    seasonalBaselineMeanNdvi: Math.round(mean * 1000) / 1000,
    anomalyNdvi,
    anomalyPct,
    zScore,
    vciPct,
    validBaselineYears: validHist.length,
    missingObservationsCount,
    status,
    methodology: 'Same-DOY Multi-Year MODIS Seasonal Anomaly & VCI (cloud/fill pixels filtered)',
  };
}

/**
 * Computes UNEP Aridity Index (Annual P / Annual ET0) from multi-year monthly water balance
 * and pairs it with the most recent 60-day acute water balance window.
 */
export function computeAridityProfile(
  waterSeries: MonthlyWaterBalancePoint[],
  recentWindow?: RecentWaterBalanceWindow | null
): AridityAssessment {
  const byYear = new Map<number, { p: number; et0: number; months: number }>();
  for (const pt of waterSeries) {
    if (pt.validDays < 20 || !Number.isFinite(pt.precipMm) || !Number.isFinite(pt.et0Mm)) continue;
    const cur = byYear.get(pt.year) ?? { p: 0, et0: 0, months: 0 };
    cur.p += pt.precipMm;
    cur.et0 += pt.et0Mm;
    cur.months += 1;
    byYear.set(pt.year, cur);
  }

  const completeYears = Array.from(byYear.values()).filter((y) => y.months === 12 && y.et0 > 50);
  if (completeYears.length < 3) {
    return {
      available: false,
      annualMeanPrecipMm: null,
      annualMeanEt0Mm: null,
      aridityIndex: null,
      classification: 'Insufficient data',
      recent60dPrecipMm: recentWindow?.precipMm ?? null,
      recent60dEt0Mm: recentWindow?.et0Mm ?? null,
      recent60dBalanceMm: recentWindow?.balanceMm ?? null,
      recent60dAridityRatio: recentWindow?.aridityRatio ?? null,
    };
  }

  const meanP = completeYears.reduce((s, y) => s + y.p, 0) / completeYears.length;
  const meanEt0 = completeYears.reduce((s, y) => s + y.et0, 0) / completeYears.length;
  const ai = Math.round((meanP / Math.max(1, meanEt0)) * 1000) / 1000;

  let classification: AridityAssessment['classification'] = 'Humid';
  if (ai < 0.05) classification = 'Hyper-arid';
  else if (ai < 0.2) classification = 'Arid';
  else if (ai < 0.5) classification = 'Semi-arid';
  else if (ai < 0.65) classification = 'Dry sub-humid';

  return {
    available: true,
    annualMeanPrecipMm: Math.round(meanP * 10) / 10,
    annualMeanEt0Mm: Math.round(meanEt0 * 10) / 10,
    aridityIndex: ai,
    classification,
    recent60dPrecipMm: recentWindow?.precipMm ?? null,
    recent60dEt0Mm: recentWindow?.et0Mm ?? null,
    recent60dBalanceMm: recentWindow?.balanceMm ?? null,
    recent60dAridityRatio: recentWindow?.aridityRatio ?? null,
  };
}

/**
 * Multi-type drought assessment separating Meteorological, Agricultural,
 * and Hydrological drought alongside a synthesized Overall drought status.
 * Incorporates standardized deficits (SPI, SPEI), root-zone soil moisture,
 * MODIS NDVI, aridity water deficit (P - ET0), and recent 60-day observations
 * so arid/pastoral regions (e.g., Afar & Somali) never falsely report "No drought"
 * under active soil, evaporative, hydrological, or chronic moisture stress.
 */
export function assessMultiTypeDrought(input: {
  spi1: SpiIndicatorResult;
  spi3: SpiIndicatorResult;
  spi6: SpiIndicatorResult;
  spi12?: SpiIndicatorResult;
  spei1: SpeiIndicatorResult;
  spei3: SpeiIndicatorResult;
  spei6: SpeiIndicatorResult;
  spei12?: SpeiIndicatorResult;
  soilRoot: SoilMoistureAnomalyResult;
  vegetation: VegetationAnomalyResult;
  aridity?: AridityAssessment | null;
  recentWindow?: RecentWaterBalanceWindow | null;
}): MultiTypeDroughtAssessment {
  const mapSeverity = (val: number): DroughtCategoryAssessment['status'] => {
    if (val <= -2.0) return 'Extremely dry';
    if (val <= -1.5) return 'Severely dry';
    if (val <= -1.0) return 'Moderately dry';
    return 'No drought';
  };

  const severityRank: Record<DroughtCategoryAssessment['status'], number> = {
    'No drought': 0,
    'Insufficient data': 0,
    'Rate limited': 0,
    'Service unavailable': 0,
    'Watch / Short-term dryness': 1,
    'Moderately dry': 2,
    'Severely dry': 3,
    'Extremely dry': 4,
  };

  const aridity = input.aridity ?? null;
  const recentWin = input.recentWindow ?? null;
  const isAridClimate =
    aridity?.available === true &&
    (aridity.classification === 'Hyper-arid' || aridity.classification === 'Arid');
  const isSemiAridClimate = aridity?.available === true && aridity.classification === 'Semi-arid';
  const recent60dSevereDeficit =
    recentWin?.balanceMm !== null &&
    recentWin?.balanceMm !== undefined &&
    recentWin?.aridityRatio !== null &&
    recentWin?.aridityRatio !== undefined &&
    recentWin.balanceMm <= -250 &&
    recentWin.aridityRatio <= 0.15;
  const recentDrySoilM3 =
    recentWin?.soilMoisture7To28Mean ?? (input.soilRoot.available ? input.soilRoot.currentMeanM3M3 : null);

  // 1. Meteorological Drought: Requires multi-month SPI-3/SPEI-3 persistence OR arid acute water-balance deficit
  let meteorological: DroughtCategoryAssessment;
  if (!input.spi3.available || input.spi3.value === null) {
    const state = input.spi3.dataState;
    meteorological =
      state === 'rate_limited'
        ? {
            available: false,
            dataState: 'rate_limited',
            status: 'Rate limited',
            summary: input.spi3.reason ?? 'Rainfall archive API temporarily restricting requests (HTTP 429).',
            basis: 'SPI-3 provider rate-limited',
          }
        : state === 'service_unavailable'
          ? {
              available: false,
              dataState: 'service_unavailable',
              status: 'Service unavailable',
              summary: input.spi3.reason ?? 'Rainfall archive provider is currently unavailable.',
              basis: 'SPI-3 provider unavailable',
            }
          : {
              available: false,
              dataState: 'insufficient_data',
              status: 'Insufficient data',
              summary:
                'Reliable meteorological drought classification requires at least 15 years of 3-month seasonal rainfall records.',
              basis: 'SPI-3 unavailable',
            };
  } else {
    const spi3Val = input.spi3.value;
    const spi1Val = input.spi1.value;
    const spei3Val = input.spei3.available ? input.spei3.value : null;
    const spei1Val = input.spei1.available ? input.spei1.value : null;
    const worst3m = spei3Val !== null ? Math.min(spi3Val, spei3Val) : spi3Val;
    const worst1m = spi1Val !== null && spei1Val !== null ? Math.min(spi1Val, spei1Val) : spi1Val ?? spei1Val;

    if (worst3m <= -1.0) {
      meteorological = {
        available: true,
        status: mapSeverity(worst3m),
        summary: `Persistent 3-month ${spei3Val !== null && spei3Val < spi3Val ? 'moisture & evaporative' : 'precipitation'} deficit (SPI-3 = ${spi3Val.toFixed(2)}${
          spei3Val !== null ? `, SPEI-3 = ${spei3Val.toFixed(2)}` : ''
        }).`,
        basis: `SPI-3 (${spi3Val.toFixed(2)})${spei3Val !== null ? ` + SPEI-3 (${spei3Val.toFixed(2)})` : ''}`,
      };
    } else if (worst1m !== null && worst1m <= -1.0) {
      const driverLabel =
        spei1Val !== null && (spi1Val === null || spei1Val < spi1Val)
          ? `SPEI-1 = ${spei1Val.toFixed(2)}`
          : `SPI-1 = ${spi1Val !== null ? spi1Val.toFixed(2) : 'N/A'}`;
      meteorological = {
        available: true,
        status: 'Watch / Short-term dryness',
        summary: `Single-month rainfall anomaly detected (${driverLabel}), while 3-month cumulative rainfall remains near normal (SPI-3 = ${spi3Val.toFixed(2)}). Not classified as drought from an isolated month.`,
        basis: `${driverLabel} vs SPI-3 (${spi3Val.toFixed(2)})`,
      };
    } else if (
      (isAridClimate || isSemiAridClimate) &&
      recentWin?.balanceMm !== null &&
      recentWin?.balanceMm !== undefined &&
      recentWin.balanceMm <= -180 &&
      ((worst1m !== null && worst1m <= -0.6) || recent60dSevereDeficit)
    ) {
      meteorological = {
        available: true,
        status: recent60dSevereDeficit && isAridClimate ? 'Moderately dry' : 'Watch / Short-term dryness',
        summary: `Acute ${recentWin.windowDays}-day evaporative water deficit in ${aridity?.classification.toLowerCase()} zone (${recentWin.precipMm ?? 0} mm rain vs ${recentWin.et0Mm ?? 0} mm ET0; balance ${recentWin.balanceMm} mm).`,
        basis: `60d P-ET0 (${recentWin.balanceMm} mm) · Aridity Index (${aridity?.aridityIndex ?? 'N/A'})`,
      };
    } else {
      meteorological = {
        available: true,
        status: 'No drought',
        summary: `3-month precipitation is ${input.spi3.classification.toLowerCase()} (SPI-3 = ${spi3Val.toFixed(2)}) against the ${input.spi3.referencePeriod} baseline.`,
        basis: `SPI-3 (${spi3Val.toFixed(2)})`,
      };
    }
  }

  // 2. Agricultural Drought: Synthesizes Root-zone Soil Moisture + SPEI-3 + NDVI + Arid wilting moisture
  let agricultural: DroughtCategoryAssessment;
  if (!input.soilRoot.available || input.soilRoot.zScore === null) {
    const state = input.soilRoot.dataState;
    agricultural =
      state === 'rate_limited'
        ? {
            available: false,
            dataState: 'rate_limited',
            status: 'Rate limited',
            summary:
              input.soilRoot.reason ??
              'Open-Meteo ERA5-Land API temporarily restricting requests (HTTP 429). Retry after cooldown.',
            basis: 'ERA5-Land Soil Moisture temporarily rate-limited',
          }
        : state === 'service_unavailable'
          ? {
              available: false,
              dataState: 'service_unavailable',
              status: 'Service unavailable',
              summary:
                input.soilRoot.reason ??
                'Open-Meteo ERA5-Land historical archive service is temporarily unavailable.',
              basis: 'ERA5-Land service unavailable',
            }
          : {
              available: false,
              dataState: 'insufficient_data',
              status: 'Insufficient data',
              summary:
                'Reliable agricultural drought classification requires multi-year root-zone soil moisture baseline data.',
              basis: 'Root-zone soil moisture baseline unavailable',
            };
  } else {
    const soilZ = input.soilRoot.zScore;
    const vegStressed =
      input.vegetation.available &&
      (input.vegetation.status === 'Stressed vegetation' || input.vegetation.status === 'Below seasonal normal');
    const vegAridLow =
      input.vegetation.available &&
      input.vegetation.latestNdvi !== null &&
      input.vegetation.latestNdvi < 0.22;
    const speiDry = input.spei3.available && input.spei3.value !== null && input.spei3.value <= -1.0;
    const soilCriticallyDry = recentDrySoilM3 !== null && recentDrySoilM3 > 0.005 && recentDrySoilM3 <= 0.165;
    const soilClearlyMoist = recentDrySoilM3 !== null && recentDrySoilM3 >= 0.32 && !vegStressed && !speiDry;

    if (!soilClearlyMoist && soilZ <= -1.0 && (vegStressed || speiDry || soilZ <= -1.5)) {
      const status = soilZ <= -2.0 ? 'Extremely dry' : soilZ <= -1.5 ? 'Severely dry' : 'Moderately dry';
      agricultural = {
        available: true,
        status,
        summary: `Root-zone soil moisture is ${input.soilRoot.anomalyPct}% relative to normal (z = ${soilZ.toFixed(2)})${
          input.vegetation.available ? ` and MODIS NDVI is ${input.vegetation.status.toLowerCase()}` : ''
        }.`,
        basis: `Soil z = ${soilZ.toFixed(2)}${input.vegetation.available ? `, NDVI Δ = ${input.vegetation.anomalyPct}%` : ''}`,
      };
    } else if ((isAridClimate || isSemiAridClimate) && soilCriticallyDry && (recent60dSevereDeficit || vegAridLow || vegStressed)) {
      agricultural = {
        available: true,
        status: recentDrySoilM3 <= 0.135 ? 'Severely dry' : 'Moderately dry',
        summary: `Root-zone volumetric moisture is critically depleted (${recentDrySoilM3} m³/m³) under severe ${recentWin?.windowDays ?? 60}-day evaporative deficit (${recentWin?.balanceMm ?? 'N/A'} mm).`,
        basis: `Root-zone ${recentDrySoilM3} m³/m³ · P-ET0 ${recentWin?.balanceMm ?? 'N/A'} mm`,
      };
    } else if (
      (isAridClimate || isSemiAridClimate) &&
      soilCriticallyDry &&
      recentWin?.balanceMm !== null &&
      recentWin?.balanceMm !== undefined &&
      recentWin.balanceMm <= -150
    ) {
      agricultural = {
        available: true,
        status: recentDrySoilM3 <= 0.135 ? 'Moderately dry' : 'Watch / Short-term dryness',
        summary: `Root-zone volumetric moisture is abnormally low (${recentDrySoilM3} m³/m³) under ${recentWin.windowDays}-day evaporative deficit (${recentWin.balanceMm} mm).`,
        basis: `Root-zone ${recentDrySoilM3} m³/m³ · P-ET0 ${recentWin.balanceMm} mm`,
      };
    } else if (soilZ <= -1.0 || vegStressed) {
      agricultural = {
        available: true,
        status: 'Watch / Short-term dryness',
        summary: `Isolated root-zone moisture or canopy signal detected without multi-indicator agricultural drought convergence.`,
        basis: `Soil z = ${soilZ.toFixed(2)}${input.vegetation.available ? `, NDVI = ${input.vegetation.latestNdvi}` : ''}`,
      };
    } else {
      agricultural = {
        available: true,
        status: 'No drought',
        summary: `Root-zone soil moisture is within seasonal norms (z = ${soilZ.toFixed(2)}, ${input.soilRoot.currentMeanM3M3} m³/m³).`,
        basis: `Soil z = ${soilZ.toFixed(2)}`,
      };
    }
  }

  // 3. Hydrological Drought: Evaluates 6-month to 12-month cumulative deficit (SPI-6/12 & SPEI-6/12)
  let hydrological: DroughtCategoryAssessment;
  if (!input.spi6.available || input.spi6.value === null) {
    const state = input.spi6.dataState;
    hydrological =
      state === 'rate_limited'
        ? {
            available: false,
            dataState: 'rate_limited',
            status: 'Rate limited',
            summary: input.spi6.reason ?? 'Rainfall archive API temporarily restricting requests (HTTP 429).',
            basis: 'SPI-6 provider rate-limited',
          }
        : state === 'service_unavailable'
          ? {
              available: false,
              dataState: 'service_unavailable',
              status: 'Service unavailable',
              summary: input.spi6.reason ?? 'Rainfall archive provider is currently unavailable.',
              basis: 'SPI-6 provider unavailable',
            }
          : {
              available: false,
              dataState: 'insufficient_data',
              status: 'Insufficient data',
              summary:
                'Reliable hydrological drought classification requires at least 15 years of 6-month rainfall records.',
              basis: 'SPI-6 unavailable',
            };
  } else {
    const spi6Val = input.spi6.value;
    const spei6Val = input.spei6.available ? input.spei6.value : null;
    const spi12Val = input.spi12?.available ? input.spi12.value : null;
    const spei12Val = input.spei12?.available ? input.spei12.value : null;
    const candidates = [spi6Val, spei6Val, spi12Val, spei12Val].filter((v): v is number => v !== null);
    const worstVal = Math.min(...candidates);
    const annualTag =
      spi12Val !== null
        ? `, SPI-12 = ${spi12Val.toFixed(2)}${spei12Val !== null ? `, SPEI-12 = ${spei12Val.toFixed(2)}` : ''}`
        : '';
    if (worstVal <= -1.0) {
      hydrological = {
        available: true,
        status: mapSeverity(worstVal),
        summary: `Multi-month to 12-month accumulation shows prolonged basin moisture deficit (SPI-6 = ${spi6Val.toFixed(2)}${
          spei6Val !== null ? `, SPEI-6 = ${spei6Val.toFixed(2)}` : ''
        }${annualTag}).`,
        basis: `SPI-6 (${spi6Val.toFixed(2)})${spei6Val !== null ? ` · SPEI-6 (${spei6Val.toFixed(2)})` : ''}${
          spi12Val !== null ? ` · SPI-12 (${spi12Val.toFixed(2)})` : ''
        }`,
      };
    } else {
      hydrological = {
        available: true,
        status: 'No drought',
        summary: `6-to-12-month accumulated moisture remains ${input.spi6.classification.toLowerCase()} (SPI-6 = ${spi6Val.toFixed(2)}${annualTag}).`,
        basis: `SPI-6 (${spi6Val.toFixed(2)})${spi12Val !== null ? ` · SPI-12 (${spi12Val.toFixed(2)})` : ''}`,
      };
    }
  }

  // 4. Overall Synthesized Drought Status (combines Meteorological, Agricultural, Hydrological, & Arid Deficit)
  const pillars = [
    { name: 'Meteorological', item: meteorological },
    { name: 'Agricultural', item: agricultural },
    { name: 'Hydrological', item: hydrological },
  ];

  let topPillar = pillars[0];
  for (const p of pillars) {
    if (severityRank[p.item.status] > severityRank[topPillar.item.status]) {
      topPillar = p;
    }
  }

  let overall: DroughtCategoryAssessment;
  if (severityRank[topPillar.item.status] >= 2) {
    overall = {
      available: true,
      status: topPillar.item.status,
      summary: topPillar.item.summary,
      basis: `${topPillar.name}: ${topPillar.item.basis}`,
    };
  } else if (isAridClimate) {
    // Hyper-arid / Arid pastoral belt check: high chronic evaporative deficit + low moisture or recent Nov deficit
    const recentDryRatio = recentWin?.aridityRatio ?? null;
    const recentBal = recentWin?.balanceMm ?? null;
    const hasSevereSoilOrBal =
      (recentDrySoilM3 !== null && recentDrySoilM3 <= 0.145) ||
      (recentBal !== null && recentBal <= -320 && recentDryRatio !== null && recentDryRatio <= 0.08);
    const hasModerateAridStress =
      hasSevereSoilOrBal ||
      (recentDrySoilM3 !== null && recentDrySoilM3 <= 0.175) ||
      (input.spi1.available && input.spi1.value !== null && input.spi1.value <= -0.6) ||
      (input.spei1.available && input.spei1.value !== null && input.spei1.value <= -1.0) ||
      (input.spi6.available && input.spi6.value !== null && input.spi6.value <= -0.6) ||
      (recentBal !== null && recentBal <= -180 && (input.vegetation.latestNdvi === null || input.vegetation.latestNdvi < 0.28));

    if (hasSevereSoilOrBal) {
      overall = {
        available: true,
        status: 'Severely dry',
        summary: `Severe arid water-balance deficit (${recentWin?.precipMm ?? 0} mm rain vs ${recentWin?.et0Mm ?? 0} mm ET0 over ${recentWin?.windowDays ?? 60} days; Aridity Index ${aridity?.aridityIndex})${
          recentDrySoilM3 !== null ? ` with critically dry soil (${recentDrySoilM3} m³/m³)` : ''
        }.`,
        basis: `Aridity Index ${aridity?.aridityIndex} · 60d P-ET0 ${recentBal ?? 'N/A'} mm`,
      };
    } else if (hasModerateAridStress) {
      const aridDriverNote =
        input.spei1.available && input.spei1.value !== null && input.spei1.value <= -1.0
          ? ` with latest month water balance below normal (SPEI-1 = ${input.spei1.value.toFixed(2)})`
          : input.spi1.available && input.spi1.value !== null && input.spi1.value <= -0.6
            ? ` with latest month below normal (SPI-1 = ${input.spi1.value.toFixed(2)})`
            : '';
      overall = {
        available: true,
        status: 'Moderately dry',
        summary: `Active arid-zone moisture deficit (${aridity?.classification}, AI = ${aridity?.aridityIndex}; ${recentWin?.windowDays ?? 60}-day P-ET0 = ${recentBal ?? 'N/A'} mm)${aridDriverNote}.`,
        basis: `Aridity Index ${aridity?.aridityIndex} · 60d P-ET0 ${recentBal ?? 'N/A'} mm`,
      };
    } else {
      overall = {
        available: true,
        status: 'Watch / Short-term dryness',
        summary: `Chronically arid pastoral climate (annual AI = ${aridity?.aridityIndex}, high evaporative demand vs rainfall); localized moisture stress exposure persists.`,
        basis: `Aridity Index ${aridity?.aridityIndex}`,
      };
    }
  } else if (severityRank[topPillar.item.status] === 1) {
    overall = {
      available: true,
      status: 'Watch / Short-term dryness',
      summary: topPillar.item.summary,
      basis: `${topPillar.name}: ${topPillar.item.basis}`,
    };
  } else if (!meteorological.available && !agricultural.available && !hydrological.available) {
    overall = meteorological;
  } else {
    overall = {
      available: meteorological.available,
      dataState: meteorological.dataState,
      status: meteorological.status,
      summary: meteorological.summary,
      basis: meteorological.basis,
    };
  }

  return { overall, meteorological, agricultural, hydrological };
}

/**
 * Parses NASA POWER `/api/temporal/monthly/point` response.
 * Note: NASA POWER monthly `PRECTOTCORR` is reported in mm/day average for the month;
 * multiplying by actual calendar days in that month converts accurately to total mm/month.
 */
export function parseNasaPowerMonthlyPrecip(payload: unknown): MonthlyPrecipPoint[] {
  const prectot = (
    payload as { properties?: { parameter?: { PRECTOTCORR?: Record<string, number> } } }
  )?.properties?.parameter?.PRECTOTCORR;

  if (!prectot || typeof prectot !== 'object') return [];

  const points: MonthlyPrecipPoint[] = [];
  for (const [ym, rawVal] of Object.entries(prectot)) {
    if (!/^\d{6}$/.test(ym)) continue;
    const month = Number(ym.slice(4, 6));
    const year = Number(ym.slice(0, 4));
    if (month < 1 || month > 12) continue; // skips YYYY13 annual summary key
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || rawVal < -900) continue;

    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    points.push({
      year,
      month,
      precipMm: Math.round(rawVal * daysInMonth * 10) / 10,
    });
  }

  return points.sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
}

/**
 * Parses Open-Meteo Historical Archive (Copernicus ERA5-Land) daily response into
 * both daily records and monthly water-balance aggregates. Missing values remain null.
 */
export function parseOpenMeteoArchive(payload: unknown): {
  daily: DailyArchivePoint[];
  monthly: MonthlyWaterBalancePoint[];
  excludedPartialMonthsCount: number;
} {
  const d = (
    payload as {
      daily?: {
        time?: string[];
        precipitation_sum?: Array<number | null>;
        et0_fao_evapotranspiration?: Array<number | null>;
        temperature_2m_mean?: Array<number | null>;
        soil_moisture_0_to_7cm_mean?: Array<number | null>;
        soil_moisture_7_to_28cm_mean?: Array<number | null>;
      };
    }
  )?.daily;

  if (!d?.time || !Array.isArray(d.time)) {
    return { daily: [], monthly: [], excludedPartialMonthsCount: 0 };
  }

  const daily: DailyArchivePoint[] = [];
  const monthAccum = new Map<
    string,
    {
      year: number;
      month: number;
      precipSum: number;
      et0Sum: number;
      soil0Sum: number;
      soil0Count: number;
      soil7Sum: number;
      soil7Count: number;
      validDays: number;
    }
  >();

  for (let i = 0; i < d.time.length; i++) {
    const date = d.time[i];
    const p = typeof d.precipitation_sum?.[i] === 'number' ? d.precipitation_sum[i]! : null;
    const et0 =
      typeof d.et0_fao_evapotranspiration?.[i] === 'number' ? d.et0_fao_evapotranspiration[i]! : null;
    const temp = typeof d.temperature_2m_mean?.[i] === 'number' ? d.temperature_2m_mean[i]! : null;
    const s0 =
      typeof d.soil_moisture_0_to_7cm_mean?.[i] === 'number'
        ? d.soil_moisture_0_to_7cm_mean[i]!
        : null;
    const s7 =
      typeof d.soil_moisture_7_to_28cm_mean?.[i] === 'number'
        ? d.soil_moisture_7_to_28cm_mean[i]!
        : null;

    daily.push({
      date,
      precipMm: p,
      et0Mm: et0,
      tempMeanC: temp,
      soilMoisture0To7: s0,
      soilMoisture7To28: s7,
    });

    if (p !== null && et0 !== null) {
      const year = Number(date.slice(0, 4));
      const month = Number(date.slice(5, 7));
      const key = `${year}-${month}`;
      const cur = monthAccum.get(key) ?? {
        year,
        month,
        precipSum: 0,
        et0Sum: 0,
        soil0Sum: 0,
        soil0Count: 0,
        soil7Sum: 0,
        soil7Count: 0,
        validDays: 0,
      };
      cur.precipSum += p;
      cur.et0Sum += et0;
      cur.validDays += 1;
      if (s0 !== null) {
        cur.soil0Sum += s0;
        cur.soil0Count += 1;
      }
      if (s7 !== null) {
        cur.soil7Sum += s7;
        cur.soil7Count += 1;
      }
      monthAccum.set(key, cur);
    }
  }

  const allMonths = Array.from(monthAccum.values());
  const completeMonths = allMonths.filter((m) => m.validDays >= 20);
  const excludedPartialMonthsCount = allMonths.length - completeMonths.length;

  const monthly: MonthlyWaterBalancePoint[] = completeMonths
    .map((m) => ({
      year: m.year,
      month: m.month,
      precipMm: Math.round(m.precipSum * 10) / 10,
      et0Mm: Math.round(m.et0Sum * 10) / 10,
      balanceMm: Math.round((m.precipSum - m.et0Sum) * 10) / 10,
      soil0To7Mean: m.soil0Count > 0 ? Math.round((m.soil0Sum / m.soil0Count) * 1000) / 1000 : null,
      soil7To28Mean: m.soil7Count > 0 ? Math.round((m.soil7Sum / m.soil7Count) * 1000) / 1000 : null,
      validDays: m.validDays,
    }))
    .sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));

  return { daily, monthly, excludedPartialMonthsCount };
}

export function parseModisNdviSubset(payload: unknown): ModisNdviObservation[] {
  const p = payload as {
    scale?: string | number;
    subset?: Array<{
      modis_date?: string;
      calendar_date?: string;
      data?: number[];
    }>;
  };
  if (!Array.isArray(p?.subset)) return [];
  const scale = Number(p.scale) || 0.0001;

  return p.subset.map((entry) => {
    const raw = entry.data?.[0];
    // MODIS MOD13Q1 valid range is -2000..10000; -3000 is fill/masked observation
    const isValid = typeof raw === 'number' && Number.isFinite(raw) && raw >= -2000 && raw <= 10000;
    return {
      modisDate: entry.modis_date ?? '',
      calendarDate: entry.calendar_date ?? '',
      ndvi: isValid ? Math.round(raw * scale * 1000) / 1000 : null,
      isValid,
    };
  });
}

function getMidMonthDoy(year: number, month: number): number {
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mid = Math.ceil(days / 2);
  const startOfYear = Date.UTC(year, 0, 0);
  const target = Date.UTC(year, month - 1, mid);
  return Math.round((target - startOfYear) / 86400000);
}

/**
 * Computes FAO-56 Penman-Monteith daily reference evapotranspiration (mm/day)
 * and optionally estimates solar radiation via Hargreaves (0.16 * sqrt(Tmax - Tmin) * Ra)
 * only when ALLSKY_SFC_SW_DWN is missing in recent lagged NASA POWER monthly feeds.
 */
export function computeFao56DailyEt0Mm(input: {
  latDeg: number;
  year: number;
  month: number;
  tMaxC: number;
  tMinC: number;
  rhMeanPct: number;
  wind2mMs?: number | null;
  solarRadMJm2Day?: number | null;
  elevationM?: number;
}): number {
  const { latDeg, year, month, tMaxC, tMinC, rhMeanPct } = input;
  const elev = Math.max(0, Math.min(4500, input.elevationM ?? 900));
  const tMean = (tMaxC + tMinC) / 2;
  const doy = getMidMonthDoy(year, month);

  // Extraterrestrial radiation Ra (MJ m^-2 day^-1), Allen et al. (1998) Eq. 21-25
  const phi = (Math.PI / 180) * latDeg;
  const dr = 1 + 0.033 * Math.cos(((2 * Math.PI) / 365) * doy);
  const delta = 0.409 * Math.sin(((2 * Math.PI) / 365) * doy - 1.39);
  const arg = Math.max(-0.999, Math.min(0.999, -Math.tan(phi) * Math.tan(delta)));
  const ws = Math.acos(arg);
  const ra =
    ((24 * 60) / Math.PI) *
    0.082 *
    dr *
    (ws * Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.sin(ws));
  const rso = (0.75 + 2e-5 * elev) * ra;

  const rsRaw =
    input.solarRadMJm2Day !== undefined &&
    input.solarRadMJm2Day !== null &&
    Number.isFinite(input.solarRadMJm2Day) &&
    input.solarRadMJm2Day > 1
      ? input.solarRadMJm2Day
      : Math.min(rso, 0.16 * Math.sqrt(Math.max(0.5, tMaxC - tMinC)) * ra);
  const rs = Math.max(1, Math.min(rso * 1.05, rsRaw));

  const rns = (1 - 0.23) * rs;

  const svp = (t: number) => 0.6108 * Math.exp((17.27 * t) / (t + 237.3));
  const es = (svp(tMaxC) + svp(tMinC)) / 2;
  const rh = Math.max(5, Math.min(100, rhMeanPct));
  const ea = es * (rh / 100);

  const stefanBoltzmann = 4.903e-9;
  const tkMax = tMaxC + 273.16;
  const tkMin = tMinC + 273.16;
  const rnl =
    stefanBoltzmann *
    ((Math.pow(tkMax, 4) + Math.pow(tkMin, 4)) / 2) *
    (0.34 - 0.14 * Math.sqrt(Math.max(0.05, ea))) *
    (1.35 * Math.min(1, rs / Math.max(0.5, rso)) - 0.35);
  const rn = rns - rnl;

  const pressureKpa = 101.3 * Math.pow((293 - 0.0065 * elev) / 293, 5.26);
  const gamma = 0.000665 * pressureKpa;
  const deltaSlope = (4098 * svp(tMean)) / Math.pow(tMean + 237.3, 2);
  const u2 =
    input.wind2mMs !== undefined &&
    input.wind2mMs !== null &&
    Number.isFinite(input.wind2mMs) &&
    input.wind2mMs >= 0.2
      ? input.wind2mMs
      : 2.0;

  const numerator = 0.408 * deltaSlope * rn + gamma * (900 / (tMean + 273)) * u2 * (es - ea);
  const denominator = deltaSlope + gamma * (1 + 0.34 * u2);
  const et0Daily = Math.max(0.5, Math.min(15.0, numerator / Math.max(0.05, denominator)));
  return Math.round(et0Daily * 100) / 100;
}

export interface NasaMonthlyWetnessPoint {
  year: number;
  month: number;
  gwetRoot: number | null; // 0..1 wetness index
  gwetTop: number | null; // 0..1 wetness index
}

interface NasaDailyAccumBucket {
  year: number;
  month: number;
  precipSum: number;
  precipDays: number;
  tMaxSum: number;
  tMinSum: number;
  rhSum: number;
  wsSum: number;
  wsCount: number;
  swSum: number;
  swCount: number;
  gwetRootSum: number;
  gwetRootCount: number;
  gwetTopSum: number;
  gwetTopCount: number;
  climateDays: number;
}

/**
 * Parses NASA POWER `/api/temporal/daily/point` payload into complete calendar months
 * (at least 28 valid days in the month) so recent completed months like Nov 2026 are captured
 * immediately without waiting for the monthly table update.
 */
export function parseNasaPowerDailyToCompleteMonths(
  payload: unknown,
  latDeg: number,
  elevationM?: number
): {
  monthlyPrecip: MonthlyPrecipPoint[];
  monthlyWater: MonthlyWaterBalancePoint[];
  monthlyWetness: NasaMonthlyWetnessPoint[];
} {
  const params = (
    payload as {
      properties?: {
        parameter?: {
          PRECTOTCORR?: Record<string, number>;
          T2M_MAX?: Record<string, number>;
          T2M_MIN?: Record<string, number>;
          RH2M?: Record<string, number>;
          WS2M?: Record<string, number>;
          ALLSKY_SFC_SW_DWN?: Record<string, number>;
          GWETROOT?: Record<string, number>;
          GWETTOP?: Record<string, number>;
        };
      };
    }
  )?.properties?.parameter;

  const prectot = params?.PRECTOTCORR;
  if (!prectot || typeof prectot !== 'object') {
    return { monthlyPrecip: [], monthlyWater: [], monthlyWetness: [] };
  }

  const isValidVal = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v > -900;

  const buckets = new Map<string, NasaDailyAccumBucket>();
  for (const [ymd, pRaw] of Object.entries(prectot)) {
    if (!/^\d{8}$/.test(ymd)) continue;
    const year = Number(ymd.slice(0, 4));
    const month = Number(ymd.slice(4, 6));
    if (month < 1 || month > 12) continue;

    const key = `${year}-${month}`;
    const b = buckets.get(key) ?? {
      year,
      month,
      precipSum: 0,
      precipDays: 0,
      tMaxSum: 0,
      tMinSum: 0,
      rhSum: 0,
      wsSum: 0,
      wsCount: 0,
      swSum: 0,
      swCount: 0,
      gwetRootSum: 0,
      gwetRootCount: 0,
      gwetTopSum: 0,
      gwetTopCount: 0,
      climateDays: 0,
    };

    if (isValidVal(pRaw)) {
      b.precipSum += Math.max(0, pRaw);
      b.precipDays += 1;
    }

    const tmax = params.T2M_MAX?.[ymd];
    const tmin = params.T2M_MIN?.[ymd];
    const rh = params.RH2M?.[ymd];
    if (isValidVal(tmax) && isValidVal(tmin) && isValidVal(rh)) {
      b.tMaxSum += tmax;
      b.tMinSum += tmin;
      b.rhSum += rh;
      b.climateDays += 1;
    }

    const ws = params.WS2M?.[ymd];
    if (isValidVal(ws)) {
      b.wsSum += ws;
      b.wsCount += 1;
    }

    const sw = params.ALLSKY_SFC_SW_DWN?.[ymd];
    if (isValidVal(sw)) {
      b.swSum += sw;
      b.swCount += 1;
    }

    const gwRoot = params.GWETROOT?.[ymd];
    if (isValidVal(gwRoot)) {
      b.gwetRootSum += gwRoot;
      b.gwetRootCount += 1;
    }

    const gwTop = params.GWETTOP?.[ymd];
    if (isValidVal(gwTop)) {
      b.gwetTopSum += gwTop;
      b.gwetTopCount += 1;
    }

    buckets.set(key, b);
  }

  const monthlyPrecip: MonthlyPrecipPoint[] = [];
  const monthlyWater: MonthlyWaterBalancePoint[] = [];
  const monthlyWetness: NasaMonthlyWetnessPoint[] = [];

  for (const b of buckets.values()) {
    const daysInMonth = new Date(Date.UTC(b.year, b.month, 0)).getUTCDate();
    if (b.precipDays < Math.min(28, daysInMonth)) continue; // Only completed calendar months

    const precipMm = Math.round(b.precipSum * 10) / 10;
    monthlyPrecip.push({ year: b.year, month: b.month, precipMm });

    const gwetRoot =
      b.gwetRootCount >= 20 ? Math.round((b.gwetRootSum / b.gwetRootCount) * 1000) / 1000 : null;
    const gwetTop =
      b.gwetTopCount >= 20 ? Math.round((b.gwetTopSum / b.gwetTopCount) * 1000) / 1000 : null;

    if (gwetRoot !== null || gwetTop !== null) {
      monthlyWetness.push({ year: b.year, month: b.month, gwetRoot, gwetTop });
    }

    if (b.climateDays >= Math.min(25, daysInMonth)) {
      const et0Daily = computeFao56DailyEt0Mm({
        latDeg,
        year: b.year,
        month: b.month,
        tMaxC: b.tMaxSum / b.climateDays,
        tMinC: b.tMinSum / b.climateDays,
        rhMeanPct: b.rhSum / b.climateDays,
        wind2mMs: b.wsCount > 0 ? b.wsSum / b.wsCount : 2.0,
        solarRadMJm2Day: b.swCount >= 20 ? b.swSum / b.swCount : null,
        elevationM,
      });
      const et0Mm = Math.round(et0Daily * daysInMonth * 10) / 10;
      monthlyWater.push({
        year: b.year,
        month: b.month,
        precipMm,
        et0Mm,
        balanceMm: Math.round((precipMm - et0Mm) * 10) / 10,
        soil0To7Mean: null,
        soil7To28Mean: null,
        validDays: b.precipDays,
      });
    }
  }

  monthlyPrecip.sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
  monthlyWater.sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
  monthlyWetness.sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));

  return { monthlyPrecip, monthlyWater, monthlyWetness };
}

/**
 * Parses NASA POWER `/api/temporal/monthly/point` response into multi-decade
 * precipitation, FAO-56 Penman-Monteith water balance (SPEI input), and MERRA-2 soil wetness series,
 * seamlessly appending any completed calendar months present in recent NASA daily observations.
 */
export function parseNasaPowerWaterBalance(
  monthlyPayload: unknown,
  latDeg: number,
  dailyPayload?: unknown,
  elevationM?: number
): {
  monthlyPrecip: MonthlyPrecipPoint[];
  monthlyWater: MonthlyWaterBalancePoint[];
  monthlyWetness: NasaMonthlyWetnessPoint[];
} {
  const params = (
    monthlyPayload as {
      properties?: {
        parameter?: {
          PRECTOTCORR?: Record<string, number>;
          T2M_MAX?: Record<string, number>;
          T2M_MIN?: Record<string, number>;
          RH2M?: Record<string, number>;
          WS2M?: Record<string, number>;
          ALLSKY_SFC_SW_DWN?: Record<string, number>;
          GWETROOT?: Record<string, number>;
          GWETTOP?: Record<string, number>;
        };
      };
    }
  )?.properties?.parameter;

  const precipMap = new Map<string, MonthlyPrecipPoint>();
  const waterMap = new Map<string, MonthlyWaterBalancePoint>();
  const wetnessMap = new Map<string, NasaMonthlyWetnessPoint>();

  const isValid = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v > -900;

  if (params?.PRECTOTCORR && typeof params.PRECTOTCORR === 'object') {
    for (const [ym, rawP] of Object.entries(params.PRECTOTCORR)) {
      if (!/^\d{6}$/.test(ym)) continue;
      const year = Number(ym.slice(0, 4));
      const month = Number(ym.slice(4, 6));
      if (month < 1 || month > 12 || !isValid(rawP)) continue;

      const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const precipMm = Math.round(Math.max(0, rawP) * daysInMonth * 10) / 10;
      const key = `${year}-${month}`;
      precipMap.set(key, { year, month, precipMm });

      const tMax = params.T2M_MAX?.[ym];
      const tMin = params.T2M_MIN?.[ym];
      const rh = params.RH2M?.[ym];
      const ws = params.WS2M?.[ym];
      const sw = params.ALLSKY_SFC_SW_DWN?.[ym];

      if (isValid(tMax) && isValid(tMin) && isValid(rh)) {
        const et0Daily = computeFao56DailyEt0Mm({
          latDeg,
          year,
          month,
          tMaxC: tMax,
          tMinC: tMin,
          rhMeanPct: rh,
          wind2mMs: isValid(ws) ? ws : 2.0,
          solarRadMJm2Day: isValid(sw) ? sw : null,
          elevationM,
        });
        const et0Mm = Math.round(et0Daily * daysInMonth * 10) / 10;
        waterMap.set(key, {
          year,
          month,
          precipMm,
          et0Mm,
          balanceMm: Math.round((precipMm - et0Mm) * 10) / 10,
          soil0To7Mean: null,
          soil7To28Mean: null,
          validDays: daysInMonth,
        });
      }

      const gwRoot = params.GWETROOT?.[ym];
      const gwTop = params.GWETTOP?.[ym];
      if (isValid(gwRoot) || isValid(gwTop)) {
        wetnessMap.set(key, {
          year,
          month,
          gwetRoot: isValid(gwRoot) ? Math.round(gwRoot * 1000) / 1000 : null,
          gwetTop: isValid(gwTop) ? Math.round(gwTop * 1000) / 1000 : null,
        });
      }
    }
  }

  if (dailyPayload) {
    const dailyComplete = parseNasaPowerDailyToCompleteMonths(dailyPayload, latDeg, elevationM);
    for (const pt of dailyComplete.monthlyPrecip) {
      const key = `${pt.year}-${pt.month}`;
      if (!precipMap.has(key)) precipMap.set(key, pt);
    }
    for (const pt of dailyComplete.monthlyWater) {
      const key = `${pt.year}-${pt.month}`;
      if (!waterMap.has(key)) waterMap.set(key, pt);
    }
    // Keep monthlyWetness strictly on the finalized homogeneous MERRA-2 monthly baseline
    // because NASA POWER near-real-time daily GWETROOT switches to GEOS-FP land porosity scaling.
  }

  const sortFn = <T extends { year: number; month: number }>(arr: T[]) =>
    arr.sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));

  return {
    monthlyPrecip: sortFn(Array.from(precipMap.values())),
    monthlyWater: sortFn(Array.from(waterMap.values())),
    monthlyWetness: sortFn(Array.from(wetnessMap.values())),
  };
}

/**
 * Computes Soil Moisture Anomaly using NASA POWER MERRA-2 Root-Zone Wetness (GWETROOT)
 * when Open-Meteo ERA5-Land archive is unavailable or rate-limited, optionally pairing the
 * anomaly z-score with the real 0.1° Open-Meteo current volumetric soil moisture (m³/m³).
 */
export function computeNasaSoilWetnessAnomaly(
  wetnessSeries: NasaMonthlyWetnessPoint[],
  depth: '0-7cm' | '7-28cm' = '7-28cm',
  recentVolumetricM3M3?: number | null,
  recentWindowLabel?: string | null
): SoilMoistureAnomalyResult {
  const depthLabel = depth === '0-7cm' ? 'Topsoil (0–7 cm)' : 'Root-zone (7–28 cm)';
  const valid = wetnessSeries
    .filter((pt) => (depth === '0-7cm' ? pt.gwetTop !== null : pt.gwetRoot !== null))
    .sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));

  if (valid.length < 120) {
    return {
      available: false,
      dataState: 'insufficient_data',
      provider: 'NASA POWER MERRA-2 Root-Zone Wetness',
      depthLabel,
      currentMeanM3M3:
        recentVolumetricM3M3 !== undefined && recentVolumetricM3M3 !== null
          ? Math.round(recentVolumetricM3M3 * 1000) / 1000
          : null,
      baselineMeanM3M3: null,
      anomalyM3M3: null,
      anomalyPct: null,
      zScore: null,
      status: 'Insufficient data',
      currentWindowLabel: recentWindowLabel ?? 'N/A',
      referencePeriod: 'N/A',
      sampleYears: 0,
      methodology: 'Same-Calendar-Month Z-Score on MERRA-2 Soil Wetness Index (0–1)',
      reason: 'Insufficient multi-year MERRA-2 soil wetness observations.',
    };
  }

  const latest = valid[valid.length - 1];
  const currentWetness = (depth === '0-7cm' ? latest.gwetTop : latest.gwetRoot)!;
  const baseline = valid.filter((pt) => pt.month === latest.month && pt.year < latest.year);

  if (baseline.length < 10) {
    return {
      available: false,
      dataState: 'insufficient_data',
      provider: 'NASA POWER MERRA-2 Root-Zone Wetness',
      depthLabel,
      currentMeanM3M3:
        recentVolumetricM3M3 !== undefined && recentVolumetricM3M3 !== null
          ? Math.round(recentVolumetricM3M3 * 1000) / 1000
          : null,
      baselineMeanM3M3: null,
      anomalyM3M3: null,
      anomalyPct: null,
      zScore: null,
      status: 'Insufficient data',
      currentWindowLabel: `${MONTH_ABBR[latest.month - 1]} ${latest.year}`,
      referencePeriod: 'N/A',
      sampleYears: baseline.length,
      methodology: 'Same-Calendar-Month Z-Score on MERRA-2 Soil Wetness Index (0–1)',
      reason: `Minimum 10 baseline years required (found ${baseline.length}).`,
    };
  }

  const vals = baseline.map((pt) => (depth === '0-7cm' ? pt.gwetTop! : pt.gwetRoot!));
  const baseMean = vals.reduce((s, v) => s + v, 0) / vals.length;
  const variance = vals.reduce((s, v) => s + (v - baseMean) * (v - baseMean), 0) / (vals.length - 1);
  const stdDev = Math.sqrt(variance);

  const anomalyAbs = currentWetness - baseMean;
  const anomalyPct = baseMean > 0.02 ? Math.round((anomalyAbs / baseMean) * 1000) / 10 : null;
  const zScore = stdDev > 0.005 ? Math.round((anomalyAbs / stdDev) * 100) / 100 : 0;

  let status: SoilMoistureAnomalyResult['status'] = 'Normal soil moisture';
  if (zScore <= -1.5) status = 'Severely dry soil';
  else if (zScore <= -1.0) status = 'Abnormally dry soil';
  else if (zScore >= 1.0) status = 'Wet soil anomaly';

  // Guard statistical wetness z-score against physical 0.1° root-zone volumetric soil dryness (ignore open-water 0 masks)
  const hasVol = recentVolumetricM3M3 !== undefined && recentVolumetricM3M3 !== null && recentVolumetricM3M3 > 0.005;
  if (depth === '7-28cm' && hasVol) {
    if (recentVolumetricM3M3 <= 0.125) {
      status = 'Severely dry soil';
    } else if (recentVolumetricM3M3 <= 0.16 && status !== 'Severely dry soil') {
      status = 'Abnormally dry soil';
    }
  }
  return {
    available: true,
    provider: hasVol
      ? 'NASA POWER MERRA-2 Soil Wetness Baseline + Open-Meteo 0.1° Recent Soil Moisture'
      : 'NASA POWER MERRA-2 Root-Zone Soil Wetness (GWETROOT)',
    depthLabel,
    currentMeanM3M3: hasVol ? Math.round(recentVolumetricM3M3 * 1000) / 1000 : null,
    baselineMeanM3M3: null,
    anomalyM3M3: null,
    anomalyPct,
    zScore,
    status,
    currentWindowLabel: recentWindowLabel ?? `${MONTH_ABBR[latest.month - 1]} ${latest.year}`,
    referencePeriod: `${baseline[0].year}–${baseline[baseline.length - 1].year} (${baseline.length} yrs)`,
    sampleYears: baseline.length,
    methodology: 'Same-Calendar-Month Z-Score on MERRA-2 Wetness (0–1) with 0.1° Recent Volumetric Soil Water',
  };
}

/**
 * Summarizes the latest completed 60-day acute water balance (P, ET0, P - ET0)
 * and latest 14-day 0.1° volumetric soil moisture from Open-Meteo `/v1/forecast?past_days=62&forecast_days=1`.
 */
export function buildRecentWaterBalanceWindow(
  payload: unknown,
  todayIsoDate = new Date().toISOString().slice(0, 10)
): RecentWaterBalanceWindow | null {
  const d = (
    payload as {
      daily?: {
        time?: string[];
        precipitation_sum?: Array<number | null>;
        et0_fao_evapotranspiration?: Array<number | null>;
        soil_moisture_0_to_7cm_mean?: Array<number | null>;
        soil_moisture_7_to_28cm_mean?: Array<number | null>;
      };
    }
  )?.daily;

  if (!d?.time || !Array.isArray(d.time)) return null;

  const pastRows: Array<{
    date: string;
    p: number;
    et0: number;
    s0: number | null;
    s7: number | null;
  }> = [];

  for (let i = 0; i < d.time.length; i++) {
    const date = d.time[i];
    if (!date || date >= todayIsoDate) continue; // only completed past days, not today's forecast
    const p = d.precipitation_sum?.[i];
    const et0 = d.et0_fao_evapotranspiration?.[i];
    if (typeof p !== 'number' || !Number.isFinite(p) || typeof et0 !== 'number' || !Number.isFinite(et0)) {
      continue;
    }
    const s0 = d.soil_moisture_0_to_7cm_mean?.[i];
    const s7 = d.soil_moisture_7_to_28cm_mean?.[i];
    pastRows.push({
      date,
      p,
      et0,
      s0: typeof s0 === 'number' && Number.isFinite(s0) && s0 > 0.005 ? s0 : null,
      s7: typeof s7 === 'number' && Number.isFinite(s7) && s7 > 0.005 ? s7 : null,
    });
  }

  if (pastRows.length < 20) return null;

  const win = pastRows.slice(-60);
  const precipMm = Math.round(win.reduce((s, r) => s + r.p, 0) * 10) / 10;
  const et0Mm = Math.round(win.reduce((s, r) => s + r.et0, 0) * 10) / 10;
  const balanceMm = Math.round((precipMm - et0Mm) * 10) / 10;
  const aridityRatio = et0Mm > 5 ? Math.round((precipMm / et0Mm) * 1000) / 1000 : null;

  const last14 = win.slice(-14);
  const s7Vals = last14.map((r) => r.s7).filter((v): v is number => v !== null);
  const s0Vals = last14.map((r) => r.s0).filter((v): v is number => v !== null);

  return {
    windowDays: win.length,
    precipMm,
    et0Mm,
    balanceMm,
    aridityRatio,
    soilMoisture7To28Mean:
      s7Vals.length >= 7 ? Math.round((s7Vals.reduce((a, b) => a + b, 0) / s7Vals.length) * 1000) / 1000 : null,
    soilMoisture0To7Mean:
      s0Vals.length >= 7 ? Math.round((s0Vals.reduce((a, b) => a + b, 0) / s0Vals.length) * 1000) / 1000 : null,
    latestDate: win[win.length - 1].date,
    source: 'Open-Meteo 0.1° Past 60-Day Operational Archive',
  };
}

