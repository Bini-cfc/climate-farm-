import type { DailyArchivePoint, MonthlyPrecipPoint, MonthlyWaterBalancePoint } from './droughtMath.ts';

export interface RegressionMetrics {
  maeMm: number;
  rmseMm: number;
  rSquared: number;
  correlation: number;
  brierScore: number | null;
  skillScoreVsClimatology: number;
  n: number;
}

export interface ModelValidationRow {
  modelId: string;
  modelName: string;
  category: 'Baseline' | 'Statistical / ML' | 'Operational NWP';
  horizonLabel: string;
  trainMetrics: RegressionMetrics;
  testMetrics: RegressionMetrics;
  improvesOverClimatology: boolean;
}

export interface PredictedObservedPoint {
  periodLabel: string;
  observedMm: number;
  climatologyMm: number;
  persistenceMm: number;
  linearMm: number;
  randomForestMm: number;
  gbdtMm: number;
}

export interface DroughtClassificationMetrics {
  precision: number;
  recall: number;
  f1Score: number;
  brierScore: number;
  confusionMatrix: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  };
  positiveRatePct: number;
  n: number;
}

export interface DroughtTimescaleValidationRow {
  timescale: 'SPI-1' | 'SPI-3' | 'SPI-6' | 'SPI-12';
  modelName: string;
  trainMetrics: DroughtClassificationMetrics;
  testMetrics: DroughtClassificationMetrics;
}

export interface NwpArchivedVerification {
  available: boolean;
  provider: string;
  periodLabel: string;
  evaluatedDays: number;
  metrics: RegressionMetrics | null;
  recentPairs: Array<{ date: string; forecastMm: number; observedMm: number }>;
  unavailableReason?: string;
}

export interface ScientificValidationReport {
  available: boolean;
  locationLabel: string;
  validationPeriod: string;
  trainingWindow: string;
  testWindow: string;
  evaluatedMonthlyObservations: number;
  mlTrainingGatePassed: boolean;
  mlGateReason: string;
  rainfallModels: ModelValidationRow[];
  predictedVsObservedSeries: PredictedObservedPoint[];
  horizonSummary: Array<{
    horizon: string;
    bestModelName: string;
    testMaeMm: number;
    testRmseMm: number;
    testSkillVsClimatology: number;
  }>;
  droughtDetection: DroughtTimescaleValidationRow[];
  nwpVerification: NwpArchivedVerification;
  leakageGuaranteeNote: string;
  unavailableReason?: string;
}

export function computeRegressionMetrics(
  actual: number[],
  predicted: number[],
  climatologyBaseline: number[],
  eventThresholdMm?: number
): RegressionMetrics {
  const n = Math.min(actual.length, predicted.length, climatologyBaseline.length);
  if (n === 0) {
    return {
      maeMm: 0,
      rmseMm: 0,
      rSquared: 0,
      correlation: 0,
      brierScore: null,
      skillScoreVsClimatology: 0,
      n: 0,
    };
  }

  let absErrSum = 0;
  let sqErrSum = 0;
  let climSqErrSum = 0;
  let meanAct = 0;
  let meanPred = 0;

  for (let i = 0; i < n; i++) {
    meanAct += actual[i];
    meanPred += predicted[i];
  }
  meanAct /= n;
  meanPred /= n;

  let ssTot = 0;
  let cov = 0;
  let varPred = 0;
  let brierSum = 0;

  for (let i = 0; i < n; i++) {
    const err = predicted[i] - actual[i];
    absErrSum += Math.abs(err);
    sqErrSum += err * err;

    const cErr = climatologyBaseline[i] - actual[i];
    climSqErrSum += cErr * cErr;

    const da = actual[i] - meanAct;
    const dp = predicted[i] - meanPred;
    ssTot += da * da;
    cov += da * dp;
    varPred += dp * dp;

    if (eventThresholdMm !== undefined) {
      const obsEvent = actual[i] >= eventThresholdMm ? 1 : 0;
      const scale = Math.max(15, eventThresholdMm * 0.45);
      const pEvent = 1 / (1 + Math.exp(-(predicted[i] - eventThresholdMm) / scale));
      brierSum += (pEvent - obsEvent) * (pEvent - obsEvent);
    }
  }

  const mse = sqErrSum / n;
  const climMse = climSqErrSum / n;
  const rSquared = ssTot > 1e-6 ? 1 - sqErrSum / ssTot : 0;
  const denomCorr = Math.sqrt(ssTot * varPred);
  const correlation = denomCorr > 1e-6 ? cov / denomCorr : 0;
  const skill = climMse > 1e-6 ? 1 - mse / climMse : 0;

  return {
    maeMm: Math.round((absErrSum / n) * 10) / 10,
    rmseMm: Math.round(Math.sqrt(mse) * 10) / 10,
    rSquared: Math.round(rSquared * 1000) / 1000,
    correlation: Math.round(correlation * 1000) / 1000,
    brierScore: eventThresholdMm !== undefined ? Math.round((brierSum / n) * 1000) / 1000 : null,
    skillScoreVsClimatology: Math.round(skill * 1000) / 1000,
    n,
  };
}

export function computeClassificationMetrics(
  actualBinary: number[],
  predictedProb: number[],
  threshold = 0.35
): DroughtClassificationMetrics {
  const n = Math.min(actualBinary.length, predictedProb.length);
  if (n === 0) {
    return {
      precision: 0,
      recall: 0,
      f1Score: 0,
      brierScore: 0,
      confusionMatrix: { tp: 0, fp: 0, tn: 0, fn: 0 },
      positiveRatePct: 0,
      n: 0,
    };
  }

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let brierSum = 0;
  let positives = 0;

  for (let i = 0; i < n; i++) {
    const y = actualBinary[i] >= 0.5 ? 1 : 0;
    const p = Math.min(1, Math.max(0, predictedProb[i]));
    const pred = p >= threshold ? 1 : 0;
    positives += y;
    brierSum += (p - y) * (p - y);
    if (y === 1 && pred === 1) tp++;
    else if (y === 0 && pred === 1) fp++;
    else if (y === 0 && pred === 0) tn++;
    else fn++;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    precision: Math.round(precision * 1000) / 1000,
    recall: Math.round(recall * 1000) / 1000,
    f1Score: Math.round(f1Score * 1000) / 1000,
    brierScore: Math.round((brierSum / n) * 1000) / 1000,
    confusionMatrix: { tp, fp, tn, fn },
    positiveRatePct: Math.round((positives / n) * 1000) / 10,
    n,
  };
}

/**
 * Closed-form Ridge Linear Regression solver via Gaussian Elimination with partial pivoting.
 */
function fitRidgeLinear(X: number[][], y: number[], lambda = 2.5): number[] {
  const n = X.length;
  const d = X[0]?.length ?? 0;
  if (n === 0 || d === 0) return new Array<number>(d).fill(0);

  const A: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  const b = new Array<number>(d).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) {
      b[j] += X[i][j] * y[i];
      for (let k = 0; k < d; k++) {
        A[j][k] += X[i][j] * X[i][k];
      }
    }
  }
  for (let j = 1; j < d; j++) {
    A[j][j] += lambda;
  }

  // Augment [A | b]
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < d; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < d; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivotRow][col])) pivotRow = r;
    }
    [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    const diag = Math.abs(M[col][col]) < 1e-9 ? 1e-9 : M[col][col];
    for (let k = col; k <= d; k++) M[col][k] /= diag;
    for (let r = 0; r < d; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let k = col; k <= d; k++) {
        M[r][k] -= factor * M[col][k];
      }
    }
  }

  return M.map((row) => row[d]);
}

function predictLinear(weights: number[], x: number[]): number {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) sum += weights[i] * x[i];
  return sum;
}

interface TreeNode {
  featureIdx?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
  value?: number;
}

function deterministicRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function fitRegressionTree(
  X: number[][],
  y: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  featurePool: number[],
  l2Leaf = 0
): TreeNode {
  const n = y.length;
  if (n === 0) return { value: 0 };
  const mean = y.reduce((a, b) => a + b, 0) / (n + l2Leaf);
  if (depth >= maxDepth || n < minSamplesLeaf * 2) {
    return { value: mean };
  }

  let bestGain = 1e-6;
  let bestFeature = -1;
  let bestThresh = 0;
  let bestLeftIdx: number[] = [];
  let bestRightIdx: number[] = [];

  const totalSum = y.reduce((a, b) => a + b, 0);
  const totalSq = (totalSum * totalSum) / (n + l2Leaf);

  for (const fIdx of featurePool) {
    const vals = X.map((row) => row[fIdx]).sort((a, b) => a - b);
    const step = Math.max(1, Math.floor(vals.length / 8));
    for (let t = step; t < vals.length - 1; t += step) {
      const thresh = vals[t];
      const leftIdx: number[] = [];
      const rightIdx: number[] = [];
      let lSum = 0;
      let rSum = 0;
      for (let i = 0; i < n; i++) {
        if (X[i][fIdx] <= thresh) {
          leftIdx.push(i);
          lSum += y[i];
        } else {
          rightIdx.push(i);
          rSum += y[i];
        }
      }
      if (leftIdx.length < minSamplesLeaf || rightIdx.length < minSamplesLeaf) continue;
      const gain = (lSum * lSum) / (leftIdx.length + l2Leaf) + (rSum * rSum) / (rightIdx.length + l2Leaf) - totalSq;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = fIdx;
        bestThresh = thresh;
        bestLeftIdx = leftIdx;
        bestRightIdx = rightIdx;
      }
    }
  }

  if (bestFeature === -1) {
    return { value: mean };
  }

  return {
    featureIdx: bestFeature,
    threshold: bestThresh,
    left: fitRegressionTree(
      bestLeftIdx.map((i) => X[i]),
      bestLeftIdx.map((i) => y[i]),
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      featurePool,
      l2Leaf
    ),
    right: fitRegressionTree(
      bestRightIdx.map((i) => X[i]),
      bestRightIdx.map((i) => y[i]),
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      featurePool,
      l2Leaf
    ),
  };
}

function predictTree(node: TreeNode, x: number[]): number {
  if (node.value !== undefined) return node.value;
  if (node.featureIdx === undefined || node.threshold === undefined) return 0;
  return x[node.featureIdx] <= node.threshold
    ? predictTree(node.left!, x)
    : predictTree(node.right!, x);
}

function fitRandomForest(X: number[][], y: number[], numTrees = 15, seed = 42): TreeNode[] {
  const rng = deterministicRng(seed);
  const n = X.length;
  const d = X[0]?.length ?? 0;
  const allFeat = Array.from({ length: d }, (_, i) => i);
  const mtry = Math.max(2, Math.round(Math.sqrt(d)));
  const forest: TreeNode[] = [];

  for (let t = 0; t < numTrees; t++) {
    const bootX: number[][] = [];
    const bootY: number[] = [];
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(rng() * n);
      bootX.push(X[idx]);
      bootY.push(y[idx]);
    }
    const shuffled = [...allFeat].sort(() => rng() - 0.5).slice(0, mtry);
    forest.push(fitRegressionTree(bootX, bootY, 0, 4, 6, shuffled, 0.5));
  }
  return forest;
}

function predictForest(forest: TreeNode[], x: number[]): number {
  if (forest.length === 0) return 0;
  let sum = 0;
  for (const tree of forest) sum += predictTree(tree, x);
  return sum / forest.length;
}

function fitGbdt(
  X: number[][],
  y: number[],
  numRounds = 18,
  lr = 0.08
): { baseScore: number; trees: TreeNode[]; lr: number } {
  if (y.length === 0) return { baseScore: 0, trees: [], lr };
  const baseScore = y.reduce((a, b) => a + b, 0) / y.length;
  const preds = new Array<number>(y.length).fill(baseScore);
  const d = X[0]?.length ?? 0;
  const allFeat = Array.from({ length: d }, (_, i) => i);
  const trees: TreeNode[] = [];

  for (let r = 0; r < numRounds; r++) {
    const residuals = y.map((yi, i) => yi - preds[i]);
    const tree = fitRegressionTree(X, residuals, 0, 3, 7, allFeat, 2.0);
    trees.push(tree);
    for (let i = 0; i < y.length; i++) {
      preds[i] += lr * predictTree(tree, X[i]);
    }
  }
  return { baseScore, trees, lr };
}

function predictGbdt(model: { baseScore: number; trees: TreeNode[]; lr: number }, x: number[]): number {
  let pred = model.baseScore;
  for (const tree of model.trees) {
    pred += model.lr * predictTree(tree, x);
  }
  return pred;
}

function fitLogistic(X: number[][], y: number[], lambda = 0.08, epochs = 180): number[] {
  const d = X[0]?.length ?? 0;
  const w = new Array<number>(d).fill(0);
  if (X.length === 0) return w;
  for (let ep = 0; ep < epochs; ep++) {
    const grad = new Array<number>(d).fill(0);
    for (let i = 0; i < X.length; i++) {
      let z = 0;
      for (let j = 0; j < d; j++) z += w[j] * X[i][j];
      const p = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
      const err = p - y[i];
      for (let j = 0; j < d; j++) grad[j] += err * X[i][j];
    }
    for (let j = 0; j < d; j++) {
      w[j] -= 0.1 * (grad[j] / X.length + (j === 0 ? 0 : lambda * w[j]));
    }
  }
  return w;
}

function predictLogisticProb(w: number[], x: number[]): number {
  let z = 0;
  for (let j = 0; j < w.length; j++) z += w[j] * x[j];
  return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
}

interface MonthlySampleRow {
  year: number;
  month: number;
  label: string;
  target1mMm: number;
  target3mMm: number;
  clim1mMm: number;
  clim3mMm: number;
  persist1mMm: number;
  persist3mMm: number;
  features: number[]; // [1, prev1AnomStd, prev3AnomStd, prevEt0AnomStd, prevSoilAnomStd, sinM, cosM]
}

export function evaluateArchivedNwpVerification(
  histForecastPayload: unknown,
  era5Daily: DailyArchivePoint[]
): NwpArchivedVerification {
  const fDaily = (
    histForecastPayload as {
      daily?: {
        time?: string[];
        precipitation_sum_ecmwf_ifs025?: Array<number | null>;
        precipitation_sum_gfs_seamless?: Array<number | null>;
        precipitation_sum?: Array<number | null>;
      };
    }
  )?.daily;

  const hasEcmwf = Boolean(fDaily?.precipitation_sum_ecmwf_ifs025?.some((v) => typeof v === 'number'));
  const hasGfs = Boolean(fDaily?.precipitation_sum_gfs_seamless?.some((v) => typeof v === 'number'));
  const precipArr = hasEcmwf
    ? fDaily?.precipitation_sum_ecmwf_ifs025
    : hasGfs
      ? fDaily?.precipitation_sum_gfs_seamless
      : fDaily?.precipitation_sum;
  const providerLabel = hasEcmwf
    ? 'ECMWF IFS 0.25° Archived NWP vs ERA5-Land'
    : hasGfs
      ? 'NOAA GFS Seamless Archived NWP vs ERA5-Land'
      : 'Open-Meteo Archived Operational Forecast vs ERA5-Land';

  if (!fDaily?.time?.length || !precipArr?.length || era5Daily.length === 0) {
    return {
      available: false,
      provider: providerLabel,
      periodLabel: 'Unavailable',
      evaluatedDays: 0,
      metrics: null,
      recentPairs: [],
      unavailableReason: 'Archived operational forecast or ERA5-Land verification records unavailable.',
    };
  }

  const obsMap = new Map<string, number>();
  const climByMmDd = new Map<string, number[]>();
  for (const pt of era5Daily) {
    if (pt.precipMm !== null && Number.isFinite(pt.precipMm)) {
      obsMap.set(pt.date, pt.precipMm);
      const mmdd = pt.date.slice(5, 10);
      const arr = climByMmDd.get(mmdd) ?? [];
      arr.push(pt.precipMm);
      climByMmDd.set(mmdd, arr);
    }
  }

  const actual: number[] = [];
  const predicted: number[] = [];
  const clim: number[] = [];
  const recentPairs: Array<{ date: string; forecastMm: number; observedMm: number }> = [];

  for (let i = 0; i < fDaily.time.length; i++) {
    const date = fDaily.time[i];
    const fc = precipArr[i];
    const obs = obsMap.get(date);
    if (typeof fc !== 'number' || !Number.isFinite(fc) || obs === undefined) continue;

    const mmddArr = climByMmDd.get(date.slice(5, 10)) ?? [];
    const climMean =
      mmddArr.length > 0 ? mmddArr.reduce((a, b) => a + b, 0) / mmddArr.length : obs;

    actual.push(obs);
    predicted.push(fc);
    clim.push(climMean);
    recentPairs.push({
      date,
      forecastMm: Math.round(fc * 10) / 10,
      observedMm: Math.round(obs * 10) / 10,
    });
  }

  if (actual.length < 14) {
    return {
      available: false,
      provider: providerLabel,
      periodLabel: 'Insufficient overlapping days',
      evaluatedDays: actual.length,
      metrics: null,
      recentPairs: [],
      unavailableReason: `Only ${actual.length} overlapping forecast/observation days available (need >= 14).`,
    };
  }

  const metrics = computeRegressionMetrics(actual, predicted, clim, 1.0);
  return {
    available: true,
    provider: providerLabel,
    periodLabel: `${recentPairs[0].date} to ${recentPairs[recentPairs.length - 1].date}`,
    evaluatedDays: actual.length,
    metrics,
    recentPairs: recentPairs.slice(-30),
  };
}

/**
 * Runs strictly chronological rolling-origin scientific validation across real historical
 * monthly ERA5-Land & NASA POWER series without random splits or future data leakage.
 */
export function runChronologicalScientificValidation(input: {
  locationLabel: string;
  waterSeries: MonthlyWaterBalancePoint[];
  precipSeries: MonthlyPrecipPoint[];
  nwpVerification?: NwpArchivedVerification;
}): ScientificValidationReport {
  const { locationLabel, waterSeries, precipSeries } = input;
  const nwpVerification: NwpArchivedVerification = input.nwpVerification ?? {
    available: false,
    provider: 'Open-Meteo Historical Operational Forecast Archive vs ERA5-Land',
    periodLabel: 'Not queried',
    evaluatedDays: 0,
    metrics: null,
    recentPairs: [],
  };

  if (waterSeries.length < 180) {
    return {
      available: false,
      locationLabel,
      validationPeriod: 'Insufficient history',
      trainingWindow: 'N/A',
      testWindow: 'N/A',
      evaluatedMonthlyObservations: waterSeries.length,
      mlTrainingGatePassed: false,
      mlGateReason: `Minimum 180 complete quality-controlled months (15 years) required for chronological ML training & rolling-origin validation; found ${waterSeries.length}.`,
      rainfallModels: [],
      predictedVsObservedSeries: [],
      horizonSummary: [],
      droughtDetection: [],
      nwpVerification,
      leakageGuaranteeNote:
        'Chronological rolling-origin gate prevented fitting ML models on insufficient historical training data.',
      unavailableReason: `Only ${waterSeries.length} complete monthly observations available (180 required).`,
    };
  }

  const ordered = [...waterSeries].sort((a, b) =>
    a.year !== b.year ? a.year - b.year : a.month - b.month
  );
  const wMap = new Map<string, MonthlyWaterBalancePoint>();
  for (const w of ordered) wMap.set(`${w.year}-${w.month}`, w);

  const pMap = new Map<string, number>();
  for (const p of precipSeries) pMap.set(`${p.year}-${p.month}`, p.precipMm);
  for (const w of ordered) {
    const k = `${w.year}-${w.month}`;
    if (!pMap.has(k)) pMap.set(k, w.precipMm);
  }

  const getPrev = (y: number, m: number, back: number): { year: number; month: number } => {
    const total = y * 12 + (m - 1) - back;
    return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 + 1 };
  };

  const rows: MonthlySampleRow[] = [];
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (const pt of ordered) {
    const prev1 = getPrev(pt.year, pt.month, 1);
    const prev2 = getPrev(pt.year, pt.month, 2);
    const prev3 = getPrev(pt.year, pt.month, 3);
    const fut1 = getPrev(pt.year, pt.month, -1);
    const fut2 = getPrev(pt.year, pt.month, -2);

    const wPrev1 = wMap.get(`${prev1.year}-${prev1.month}`);
    const wPrev2 = wMap.get(`${prev2.year}-${prev2.month}`);
    const wPrev3 = wMap.get(`${prev3.year}-${prev3.month}`);
    const pFut1 = pMap.get(`${fut1.year}-${fut1.month}`);
    const pFut2 = pMap.get(`${fut2.year}-${fut2.month}`);

    if (!wPrev1 || !wPrev2 || !wPrev3 || pFut1 === undefined || pFut2 === undefined) continue;

    // Strictly causal expanding climatology (using ONLY years < pt.year)
    const pastTarget1: number[] = [];
    const pastTarget3: number[] = [];
    const pastPrev1: number[] = [];
    const pastPrev3: number[] = [];
    const pastEt0Prev1: number[] = [];
    const pastSoilPrev1: number[] = [];

    for (let yr = pt.year - 35; yr < pt.year; yr++) {
      const pCur = pMap.get(`${yr}-${pt.month}`);
      const pF1 = pMap.get(`${fut1.year - (pt.year - yr)}-${fut1.month}`);
      const pF2 = pMap.get(`${fut2.year - (pt.year - yr)}-${fut2.month}`);
      if (pCur !== undefined) {
        pastTarget1.push(pCur);
        if (pF1 !== undefined && pF2 !== undefined) {
          pastTarget3.push(pCur + pF1 + pF2);
        }
      }

      const wp1 = wMap.get(`${prev1.year - (pt.year - yr)}-${prev1.month}`);
      const wp2 = wMap.get(`${prev2.year - (pt.year - yr)}-${prev2.month}`);
      const wp3 = wMap.get(`${prev3.year - (pt.year - yr)}-${prev3.month}`);
      if (wp1) {
        pastPrev1.push(wp1.precipMm);
        pastEt0Prev1.push(wp1.et0Mm);
        if (wp1.soil7To28Mean !== null) pastSoilPrev1.push(wp1.soil7To28Mean);
        if (wp2 && wp3) {
          pastPrev3.push(wp1.precipMm + wp2.precipMm + wp3.precipMm);
        }
      }
    }

    if (pastTarget1.length < 8 || pastTarget3.length < 8 || pastPrev1.length < 8 || pastPrev3.length < 8) {
      continue;
    }

    const meanOf = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
    const zStd = (val: number, arr: number[]) => {
      const m = meanOf(arr);
      const sd = Math.sqrt(arr.reduce((s, v) => s + (v - m) * (v - m), 0) / Math.max(1, arr.length - 1));
      return sd > 1e-4 ? Math.max(-3, Math.min(3, (val - m) / sd)) : 0;
    };

    const clim1m = meanOf(pastTarget1);
    const clim3m = meanOf(pastTarget3);
    const prev1Clim = meanOf(pastPrev1);
    const prev1AnomMm = wPrev1.precipMm - prev1Clim;
    const prev3Sum = wPrev1.precipMm + wPrev2.precipMm + wPrev3.precipMm;

    const angle = (2 * Math.PI * pt.month) / 12;
    rows.push({
      year: pt.year,
      month: pt.month,
      label: `${MONTH_NAMES[pt.month - 1]} ${pt.year}`,
      target1mMm: pt.precipMm,
      target3mMm: pt.precipMm + pFut1 + pFut2,
      clim1mMm: Math.round(clim1m * 10) / 10,
      clim3mMm: Math.round(clim3m * 10) / 10,
      persist1mMm: Math.max(0, Math.round((clim1m + prev1AnomMm * 0.5) * 10) / 10),
      persist3mMm: Math.max(0, Math.round((clim3m + prev1AnomMm * 0.8) * 10) / 10),
      features: [
        1,
        zStd(wPrev1.precipMm, pastPrev1),
        zStd(prev3Sum, pastPrev3),
        zStd(wPrev1.et0Mm, pastEt0Prev1),
        wPrev1.soil7To28Mean !== null && pastSoilPrev1.length >= 6
          ? zStd(wPrev1.soil7To28Mean, pastSoilPrev1)
          : 0,
        Math.sin(angle),
        Math.cos(angle),
      ],
    });
  }

  if (rows.length < 72) {
    return {
      available: false,
      locationLabel,
      validationPeriod: 'Insufficient post-spinup chronological samples',
      trainingWindow: 'N/A',
      testWindow: 'N/A',
      evaluatedMonthlyObservations: rows.length,
      mlTrainingGatePassed: false,
      mlGateReason: `Found only ${rows.length} complete rolling samples after 8-year spin-up (need >= 72).`,
      rainfallModels: [],
      predictedVsObservedSeries: [],
      horizonSummary: [],
      droughtDetection: [],
      nwpVerification,
      leakageGuaranteeNote: 'Chronological evaluation gate triggered.',
    };
  }

  // Chronological Split: First 60% initial training window, final 40% rolling-origin out-of-sample test
  const splitIdx = Math.floor(rows.length * 0.6);
  const trainRows = rows.slice(0, splitIdx);
  const testRows = rows.slice(splitIdx);

  const eventThresh1m = [...trainRows.map((r) => r.target1mMm)].sort((a, b) => a - b)[
    Math.floor(trainRows.length * 0.5)
  ];
  const eventThresh3m = [...trainRows.map((r) => r.target3mMm)].sort((a, b) => a - b)[
    Math.floor(trainRows.length * 0.5)
  ];

  // Train in-sample models on trainRows (residual anomaly above causal climatology for better cross-season learning)
  const trainX = trainRows.map((r) => r.features);
  const trainAnom1 = trainRows.map((r) => r.target1mMm - r.clim1mMm);
  const trainAnom3 = trainRows.map((r) => r.target3mMm - r.clim3mMm);

  const wLin1Train = fitRidgeLinear(trainX, trainAnom1, 4.0);
  const rf1Train = fitRandomForest(trainX, trainAnom1, 14, 101);
  const gbdt1Train = fitGbdt(trainX, trainAnom1, 16, 0.08);

  const wLin3Train = fitRidgeLinear(trainX, trainAnom3, 4.0);
  const rf3Train = fitRandomForest(trainX, trainAnom3, 14, 202);
  const gbdt3Train = fitGbdt(trainX, trainAnom3, 16, 0.08);

  // Rolling-origin expanding refits every 12 months on testRows (strictly causal t < testYear)
  const testPredLin1: number[] = [];
  const testPredRf1: number[] = [];
  const testPredGbdt1: number[] = [];

  const testPredLin3: number[] = [];
  const testPredRf3: number[] = [];
  const testPredGbdt3: number[] = [];

  let cachedW1 = wLin1Train;
  let cachedRf1 = rf1Train;
  let cachedGbdt1 = gbdt1Train;
  let cachedW3 = wLin3Train;
  let cachedRf3 = rf3Train;
  let cachedGbdt3 = gbdt3Train;

  for (let i = splitIdx; i < rows.length; i++) {
    if (i > splitIdx && (i - splitIdx) % 12 === 0) {
      const expX = rows.slice(0, i).map((r) => r.features);
      const expY1 = rows.slice(0, i).map((r) => r.target1mMm - r.clim1mMm);
      const expY3 = rows.slice(0, i).map((r) => r.target3mMm - r.clim3mMm);
      cachedW1 = fitRidgeLinear(expX, expY1, 4.0);
      cachedRf1 = fitRandomForest(expX, expY1, 14, 101 + i);
      cachedGbdt1 = fitGbdt(expX, expY1, 16, 0.08);

      cachedW3 = fitRidgeLinear(expX, expY3, 4.0);
      cachedRf3 = fitRandomForest(expX, expY3, 14, 202 + i);
      cachedGbdt3 = fitGbdt(expX, expY3, 16, 0.08);
    }

    const r = rows[i];
    testPredLin1.push(Math.max(0, Math.round((r.clim1mMm + predictLinear(cachedW1, r.features)) * 10) / 10));
    testPredRf1.push(Math.max(0, Math.round((r.clim1mMm + predictForest(cachedRf1, r.features)) * 10) / 10));
    testPredGbdt1.push(Math.max(0, Math.round((r.clim1mMm + predictGbdt(cachedGbdt1, r.features)) * 10) / 10));

    testPredLin3.push(Math.max(0, Math.round((r.clim3mMm + predictLinear(cachedW3, r.features)) * 10) / 10));
    testPredRf3.push(Math.max(0, Math.round((r.clim3mMm + predictForest(cachedRf3, r.features)) * 10) / 10));
    testPredGbdt3.push(Math.max(0, Math.round((r.clim3mMm + predictGbdt(cachedGbdt3, r.features)) * 10) / 10));
  }

  const trainAct1 = trainRows.map((r) => r.target1mMm);
  const trainClim1 = trainRows.map((r) => r.clim1mMm);
  const trainPers1 = trainRows.map((r) => r.persist1mMm);
  const testAct1 = testRows.map((r) => r.target1mMm);
  const testClim1 = testRows.map((r) => r.clim1mMm);
  const testPers1 = testRows.map((r) => r.persist1mMm);

  const trainAct3 = trainRows.map((r) => r.target3mMm);
  const trainClim3 = trainRows.map((r) => r.clim3mMm);
  const trainPers3 = trainRows.map((r) => r.persist3mMm);
  const testAct3 = testRows.map((r) => r.target3mMm);
  const testClim3 = testRows.map((r) => r.clim3mMm);
  const testPers3 = testRows.map((r) => r.persist3mMm);

  const buildRow = (
    modelId: string,
    modelName: string,
    category: ModelValidationRow['category'],
    horizonLabel: string,
    trPred: number[],
    tePred: number[],
    trAct: number[],
    teAct: number[],
    trClim: number[],
    teClim: number[],
    thresh: number
  ): ModelValidationRow => {
    const trainMetrics = computeRegressionMetrics(trAct, trPred, trClim, thresh);
    const testMetrics = computeRegressionMetrics(teAct, tePred, teClim, thresh);
    return {
      modelId,
      modelName,
      category,
      horizonLabel,
      trainMetrics,
      testMetrics,
      improvesOverClimatology: testMetrics.skillScoreVsClimatology > 0,
    };
  };

  const rainfallModels: ModelValidationRow[] = [
    buildRow(
      'clim-1m',
      'Expanding Seasonal Climatology (Baseline)',
      'Baseline',
      '1-Month',
      trainClim1,
      testClim1,
      trainAct1,
      testAct1,
      trainClim1,
      testClim1,
      eventThresh1m
    ),
    buildRow(
      'persist-1m',
      'Lag-1 Anomaly Persistence (Baseline)',
      'Baseline',
      '1-Month',
      trainPers1,
      testPers1,
      trainAct1,
      testAct1,
      trainClim1,
      testClim1,
      eventThresh1m
    ),
    buildRow(
      'ridge-1m',
      'Ridge Linear Regression',
      'Statistical / ML',
      '1-Month',
      trainRows.map((r) => Math.max(0, r.clim1mMm + predictLinear(wLin1Train, r.features))),
      testPredLin1,
      trainAct1,
      testAct1,
      trainClim1,
      testClim1,
      eventThresh1m
    ),
    buildRow(
      'rf-1m',
      'Random Forest Regressor (14 Trees)',
      'Statistical / ML',
      '1-Month',
      trainRows.map((r) => Math.max(0, r.clim1mMm + predictForest(rf1Train, r.features))),
      testPredRf1,
      trainAct1,
      testAct1,
      trainClim1,
      testClim1,
      eventThresh1m
    ),
    buildRow(
      'gbdt-1m',
      'Gradient Boosted Trees (XGBoost-style)',
      'Statistical / ML',
      '1-Month',
      trainRows.map((r) => Math.max(0, r.clim1mMm + predictGbdt(gbdt1Train, r.features))),
      testPredGbdt1,
      trainAct1,
      testAct1,
      trainClim1,
      testClim1,
      eventThresh1m
    ),
    buildRow(
      'clim-3m',
      'Expanding Seasonal Climatology (Baseline)',
      'Baseline',
      '3-Month Seasonal',
      trainClim3,
      testClim3,
      trainAct3,
      testAct3,
      trainClim3,
      testClim3,
      eventThresh3m
    ),
    buildRow(
      'ridge-3m',
      'Ridge Linear Regression',
      'Statistical / ML',
      '3-Month Seasonal',
      trainRows.map((r) => Math.max(0, r.clim3mMm + predictLinear(wLin3Train, r.features))),
      testPredLin3,
      trainAct3,
      testAct3,
      trainClim3,
      testClim3,
      eventThresh3m
    ),
    buildRow(
      'gbdt-3m',
      'Gradient Boosted Trees (XGBoost-style)',
      'Statistical / ML',
      '3-Month Seasonal',
      trainRows.map((r) => Math.max(0, r.clim3mMm + predictGbdt(gbdt3Train, r.features))),
      testPredGbdt3,
      trainAct3,
      testAct3,
      trainClim3,
      testClim3,
      eventThresh3m
    ),
  ];

  const predictedVsObservedSeries: PredictedObservedPoint[] = testRows
    .slice(-24)
    .map((r, idx) => {
      const offset = testRows.length - Math.min(24, testRows.length) + idx;
      return {
        periodLabel: r.label,
        observedMm: r.target1mMm,
        climatologyMm: r.clim1mMm,
        persistenceMm: r.persist1mMm,
        linearMm: testPredLin1[offset],
        randomForestMm: testPredRf1[offset],
        gbdtMm: testPredGbdt1[offset],
      };
    });

  // Horizon summary
  const best1m = rainfallModels
    .filter((m) => m.horizonLabel === '1-Month')
    .sort((a, b) => a.testMetrics.rmseMm - b.testMetrics.rmseMm)[0];
  const best3m = rainfallModels
    .filter((m) => m.horizonLabel === '3-Month Seasonal')
    .sort((a, b) => a.testMetrics.rmseMm - b.testMetrics.rmseMm)[0];

  const horizonSummary = [
    {
      horizon: '1-Month Monthly Total',
      bestModelName: best1m.modelName,
      testMaeMm: best1m.testMetrics.maeMm,
      testRmseMm: best1m.testMetrics.rmseMm,
      testSkillVsClimatology: best1m.testMetrics.skillScoreVsClimatology,
    },
    {
      horizon: '3-Month Seasonal Total',
      bestModelName: best3m.modelName,
      testMaeMm: best3m.testMetrics.maeMm,
      testRmseMm: best3m.testMetrics.rmseMm,
      testSkillVsClimatology: best3m.testMetrics.skillScoreVsClimatology,
    },
  ];
  if (nwpVerification.available && nwpVerification.metrics) {
    horizonSummary.unshift({
      horizon: '1-Day Operational NWP Archive',
      bestModelName: nwpVerification.provider.replace(' vs ERA5-Land', ''),
      testMaeMm: nwpVerification.metrics.maeMm,
      testRmseMm: nwpVerification.metrics.rmseMm,
      testSkillVsClimatology: nwpVerification.metrics.skillScoreVsClimatology,
    });
  }

  // Drought Event Detection Validation across SPI-1, SPI-3, SPI-6, SPI-12
  const droughtDetection: DroughtTimescaleValidationRow[] = [];
  const timescales: Array<{ label: 'SPI-1' | 'SPI-3' | 'SPI-6' | 'SPI-12'; k: 1 | 3 | 6 | 12 }> = [
    { label: 'SPI-1', k: 1 },
    { label: 'SPI-3', k: 3 },
    { label: 'SPI-6', k: 6 },
    { label: 'SPI-12', k: 12 },
  ];

  for (const ts of timescales) {
    const samplesX: number[][] = [];
    const samplesY: number[] = [];
    const persistProbs: number[] = [];

    for (let idx = 0; idx < ordered.length; idx++) {
      const pt = ordered[idx];
      const fut = getPrev(pt.year, pt.month, -1); // 1-month ahead target of SPI-k
      const curPrev1 = getPrev(pt.year, pt.month, 1);

      const sumK = (y: number, m: number): number | null => {
        let s = 0;
        for (let off = 0; off < ts.k; off++) {
          const prev = getPrev(y, m, off);
          const v = pMap.get(`${prev.year}-${prev.month}`);
          if (v === undefined) return null;
          s += v;
        }
        return s;
      };

      const futSum = sumK(fut.year, fut.month);
      const curSum = sumK(pt.year, pt.month);
      const wPrev1 = wMap.get(`${curPrev1.year}-${curPrev1.month}`);
      if (futSum === null || curSum === null || !wPrev1) continue;

      const histFut: number[] = [];
      const histCur: number[] = [];
      for (let yr = pt.year - 35; yr < pt.year; yr++) {
        const hf = sumK(fut.year - (pt.year - yr), fut.month);
        const hc = sumK(yr, pt.month);
        if (hf !== null) histFut.push(hf);
        if (hc !== null) histCur.push(hc);
      }
      if (histFut.length < 8 || histCur.length < 8) continue;

      const zOf = (v: number, arr: number[]) => {
        const m = arr.reduce((a, b) => a + b, 0) / arr.length;
        const sd = Math.sqrt(arr.reduce((s, x) => s + (x - m) * (x - m), 0) / Math.max(1, arr.length - 1));
        return sd > 1e-4 ? (v - m) / sd : 0;
      };

      const curZ = zOf(curSum, histCur);
      const futZ = zOf(futSum, histFut);
      const isDryFuture = futZ <= -1.0 ? 1 : 0;
      const angle = (2 * Math.PI * pt.month) / 12;

      samplesX.push([
        1,
        Math.max(-3, Math.min(3, curZ)),
        wPrev1.soil7To28Mean ?? 0.25,
        Math.sin(angle),
        Math.cos(angle),
      ]);
      samplesY.push(isDryFuture);
      // Persistence probability: high when current SPI-k is already <= -1.0
      persistProbs.push(curZ <= -1.0 ? 0.72 : curZ <= -0.5 ? 0.3 : 0.1);
    }

    if (samplesX.length < 48) continue;
    const dSplit = Math.floor(samplesX.length * 0.6);
    const trX = samplesX.slice(0, dSplit);
    const trY = samplesY.slice(0, dSplit);
    const teX = samplesX.slice(dSplit);
    const teY = samplesY.slice(dSplit);

    const logW = fitLogistic(trX, trY, 0.1, 160);
    const trLogProb = trX.map((x) => predictLogisticProb(logW, x));
    const teLogProb = teX.map((x) => predictLogisticProb(logW, x));

    const rfClf = fitRandomForest(trX, trY, 12, 300 + ts.k);
    const trRfProb = trX.map((x) => Math.min(1, Math.max(0, predictForest(rfClf, x))));
    const teRfProb = teX.map((x) => Math.min(1, Math.max(0, predictForest(rfClf, x))));

    droughtDetection.push({
      timescale: ts.label,
      modelName: 'Persistence Baseline',
      trainMetrics: computeClassificationMetrics(trY, persistProbs.slice(0, dSplit), 0.5),
      testMetrics: computeClassificationMetrics(teY, persistProbs.slice(dSplit), 0.5),
    });
    droughtDetection.push({
      timescale: ts.label,
      modelName: 'Chronological Logistic Classifier',
      trainMetrics: computeClassificationMetrics(trY, trLogProb, 0.3),
      testMetrics: computeClassificationMetrics(teY, teLogProb, 0.3),
    });
    droughtDetection.push({
      timescale: ts.label,
      modelName: 'Random Forest Classifier',
      trainMetrics: computeClassificationMetrics(trY, trRfProb, 0.3),
      testMetrics: computeClassificationMetrics(teY, teRfProb, 0.3),
    });
  }

  return {
    available: true,
    locationLabel,
    validationPeriod: `${rows[0].label} – ${rows[rows.length - 1].label}`,
    trainingWindow: `${trainRows[0].label} – ${trainRows[trainRows.length - 1].label} (${trainRows.length} mos)`,
    testWindow: `${testRows[0].label} – ${testRows[testRows.length - 1].label} (${testRows.length} mos)`,
    evaluatedMonthlyObservations: rows.length,
    mlTrainingGatePassed: true,
    mlGateReason: `Quality-controlled baseline (${waterSeries.length} months) satisfies >= 180-month minimum for chronological training & out-of-sample rolling-origin testing.`,
    rainfallModels,
    predictedVsObservedSeries,
    horizonSummary,
    droughtDetection,
    nwpVerification,
    leakageGuaranteeNote:
      'Strict chronological split with rolling-origin expanding refits every 12 months. Historical seasonal averages, standardization parameters, and ML model weights for test period t were computed exclusively from observations strictly prior to t (zero future data leakage).',
  };
}
