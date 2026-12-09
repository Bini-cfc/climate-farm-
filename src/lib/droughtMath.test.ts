import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessMultiTypeDrought,
  classifyStandardizedIndex,
  computeAridityProfile,
  computeFao56DailyEt0Mm,
  computeNasaSoilWetnessAnomaly,
  computeNdviAnomaly,
  computeSoilMoistureAnomaly,
  computeSPEI,
  computeSPI,
  parseModisNdviSubset,
  parseNasaPowerMonthlyPrecip,
  parseNasaPowerWaterBalance,
  type DailyArchivePoint,
  type MonthlyPrecipPoint,
  type MonthlyWaterBalancePoint,
} from './droughtMath';

function buildMonthlyPrecipSeries(years = 25, targetLastYearValue = 220): MonthlyPrecipPoint[] {
  const out: MonthlyPrecipPoint[] = [];
  const startYear = 2001;
  for (let i = 0; i < years; i++) {
    const year = startYear + i;
    for (let month = 1; month <= 12; month++) {
      // Simulate Kiremt wet peak (Jul-Sep ~ 200-260mm), mild variability across years
      const baseSeasonal =
        month >= 7 && month <= 9 ? 200 + ((i % 7) - 3) * 18 : month >= 3 && month <= 5 ? 75 + (i % 5) * 8 : 15 + (i % 4) * 3;
      const val = year === startYear + years - 1 && month === 9 ? targetLastYearValue : baseSeasonal;
      out.push({ year, month, precipMm: val });
    }
  }
  return out;
}

test('classifyStandardizedIndex matches exact WMO SPI thresholds', () => {
  assert.equal(classifyStandardizedIndex(2.15), 'Extremely wet');
  assert.equal(classifyStandardizedIndex(2.0), 'Extremely wet');
  assert.equal(classifyStandardizedIndex(1.75), 'Very wet');
  assert.equal(classifyStandardizedIndex(1.5), 'Very wet');
  assert.equal(classifyStandardizedIndex(1.2), 'Moderately wet');
  assert.equal(classifyStandardizedIndex(1.0), 'Moderately wet');
  assert.equal(classifyStandardizedIndex(0.45), 'Near normal');
  assert.equal(classifyStandardizedIndex(-0.99), 'Near normal');
  assert.equal(classifyStandardizedIndex(-1.0), 'Moderately dry');
  assert.equal(classifyStandardizedIndex(-1.49), 'Moderately dry');
  assert.equal(classifyStandardizedIndex(-1.5), 'Severely dry');
  assert.equal(classifyStandardizedIndex(-1.99), 'Severely dry');
  assert.equal(classifyStandardizedIndex(-2.0), 'Extremely dry');
  assert.equal(classifyStandardizedIndex(-2.4), 'Extremely dry');
});

test('computeSPI detects severe drought accurately and reports insufficient years honestly', () => {
  const droughtSeries = buildMonthlyPrecipSeries(25, 35); // Sep 2025 only 35mm vs ~200mm norm
  const spi1 = computeSPI(droughtSeries, 1, 2025, 9);
  assert.equal(spi1.available, true);
  assert.ok(spi1.value !== null && spi1.value <= -1.5, `Expected SPI-1 <= -1.5, got ${spi1.value}`);
  assert.ok(spi1.anomalyPct !== null && spi1.anomalyPct < -70);

  const shortSeries = buildMonthlyPrecipSeries(8, 50); // Under 15-year threshold
  const insufficient = computeSPI(shortSeries, 3, 2008, 9);
  assert.equal(insufficient.available, false);
  assert.equal(insufficient.value, null);
  assert.equal(insufficient.classification, 'Insufficient data');
});

test('computeSPEI handles negative water balances across multi-decade series', () => {
  const series: MonthlyWaterBalancePoint[] = [];
  for (let y = 2001; y <= 2025; y++) {
    for (let m = 1; m <= 12; m++) {
      const precip = m >= 7 && m <= 9 ? 180 + ((y % 5) - 2) * 20 : 25;
      const et0 = 110;
      const isDry2025 = y === 2025 && m >= 7 && m <= 9;
      const pActual = isDry2025 ? 40 : precip;
      series.push({
        year: y,
        month: m,
        precipMm: pActual,
        et0Mm: et0,
        balanceMm: pActual - et0,
        soil0To7Mean: 0.25,
        soil7To28Mean: 0.28,
        validDays: 30,
      });
    }
  }
  const spei3 = computeSPEI(series, 3, 2025, 9);
  assert.equal(spei3.available, true);
  assert.ok(spei3.value !== null && spei3.value <= -1.3, `Expected dry SPEI-3, got ${spei3.value}`);
});

test('computeSoilMoistureAnomaly computes seasonal z-score for root-zone soil moisture', () => {
  const daily: DailyArchivePoint[] = [];
  for (let y = 2010; y <= 2025; y++) {
    for (let day = 1; day <= 30; day++) {
      const dd = String(day).padStart(2, '0');
      const base = 0.34 + ((y % 4) - 1.5) * 0.015;
      const val = y === 2025 ? 0.19 : base;
      daily.push({
        date: `${y}-11-${dd}`,
        precipMm: 2,
        et0Mm: 3.5,
        tempMeanC: 18,
        soilMoisture0To7: val,
        soilMoisture7To28: val,
      });
    }
  }
  const res = computeSoilMoistureAnomaly(daily, '7-28cm');
  assert.equal(res.available, true);
  assert.ok(res.zScore !== null && res.zScore <= -1.5, `Expected severely dry z-score, got ${res.zScore}`);
  assert.equal(res.status, 'Severely dry soil');
});

test('parseModisNdviSubset filters fill pixels and computeNdviAnomaly flags vegetation stress', () => {
  const parsed = parseModisNdviSubset({
    scale: '0.0001',
    subset: [
      { modis_date: 'A2025305', calendar_date: '2025-11-01', data: [-3000] },
      { modis_date: 'A2026305', calendar_date: '2026-11-01', data: [3800] },
    ],
  });
  assert.equal(parsed[0].isValid, false);
  assert.equal(parsed[0].ndvi, null);
  assert.equal(parsed[1].isValid, true);
  assert.equal(parsed[1].ndvi, 0.38);

  const hist = [0.62, 0.65, 0.68, 0.61, 0.66, 0.64].map((v, i) => ({
    modisDate: `A202${i}305`,
    calendarDate: `202${i}-11-01`,
    ndvi: v,
    isValid: true,
  }));
  const veg = computeNdviAnomaly(parsed[1], hist, 7);
  assert.equal(veg.available, true);
  assert.equal(veg.status, 'Stressed vegetation');
  assert.equal(veg.missingObservationsCount, 0);
});

test('assessMultiTypeDrought refuses to declare meteorological drought from a single isolated dry month', () => {
  const spi1Dry = computeSPI(buildMonthlyPrecipSeries(25, 20), 1, 2025, 9);
  // Construct series where 3-month Sep sum stays normal (Jul & Aug abundant) while Sep alone dropped?
  // Directly test assessment rules with explicit SPI-1 dry + SPI-3 normal:
  const assessment = assessMultiTypeDrought({
    spi1: { ...spi1Dry, available: true, value: -1.4, classification: 'Moderately dry' },
    spi3: { ...spi1Dry, timescaleMonths: 3, available: true, value: -0.35, classification: 'Near normal' },
    spi6: { ...spi1Dry, timescaleMonths: 6, available: true, value: 0.1, classification: 'Near normal' },
    spei1: {
      timescaleMonths: 1,
      available: true,
      value: -1.1,
      classification: 'Moderately dry',
      targetPeriodLabel: 'Sep 2025',
      observedBalanceMm: -50,
      baselineMeanBalanceMm: -10,
      sampleYears: 25,
      referencePeriod: '2001–2025',
      methodology: 'PWM',
    },
    spei3: {
      timescaleMonths: 3,
      available: true,
      value: -0.2,
      classification: 'Near normal',
      targetPeriodLabel: 'Jul–Sep 2025',
      observedBalanceMm: 100,
      baselineMeanBalanceMm: 110,
      sampleYears: 25,
      referencePeriod: '2001–2025',
      methodology: 'PWM',
    },
    spei6: {
      timescaleMonths: 6,
      available: false,
      value: null,
      classification: 'Insufficient data',
      targetPeriodLabel: 'Apr–Sep 2025',
      observedBalanceMm: null,
      baselineMeanBalanceMm: null,
      sampleYears: 0,
      referencePeriod: 'N/A',
      methodology: 'PWM',
    },
    soilRoot: {
      available: false,
      provider: 'ERA5-Land',
      depthLabel: 'Root-zone (7–28 cm)',
      currentMeanM3M3: null,
      baselineMeanM3M3: null,
      anomalyM3M3: null,
      anomalyPct: null,
      zScore: null,
      status: 'Insufficient data',
      currentWindowLabel: 'N/A',
      referencePeriod: 'N/A',
      sampleYears: 0,
      methodology: 'Z-Score',
    },
    vegetation: {
      available: false,
      provider: 'MODIS',
      latestDate: null,
      latestNdvi: null,
      seasonalBaselineMeanNdvi: null,
      anomalyNdvi: null,
      anomalyPct: null,
      zScore: null,
      vciPct: null,
      validBaselineYears: 0,
      missingObservationsCount: 2,
      status: 'Insufficient data',
      methodology: 'MODIS',
    },
  });

  assert.equal(assessment.meteorological.status, 'Watch / Short-term dryness');
  assert.equal(assessment.agricultural.status, 'Insufficient data');
  assert.equal(assessment.hydrological.status, 'No drought');
});

test('parseNasaPowerMonthlyPrecip converts mm/day into monthly total mm and skips YYYY13', () => {
  const parsed = parseNasaPowerMonthlyPrecip({
    properties: {
      parameter: {
        PRECTOTCORR: {
          '202502': 2.0, // Feb 2025 has 28 days -> 56.0 mm
          '202509': -999, // Fill value ignored
          '202513': 3.5, // Annual aggregate ignored
        },
      },
    },
  });
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].year, 2025);
  assert.equal(parsed[0].month, 2);
  assert.equal(parsed[0].precipMm, 56.0);
});

test('computeFao56DailyEt0Mm computes realistic arid vs highland ET0 even when solar radiation lags', () => {
  const semeraEt0 = computeFao56DailyEt0Mm({
    latDeg: 11.79,
    year: 2026,
    month: 11,
    tMaxC: 35.5,
    tMinC: 21.0,
    rhMeanPct: 32,
    wind2mMs: 2.6,
    solarRadMJm2Day: null, // lagged solar rad triggers Hargreaves Rs estimate
    elevationM: 430,
  });
  const highlandEt0 = computeFao56DailyEt0Mm({
    latDeg: 10.33,
    year: 2026,
    month: 8,
    tMaxC: 19.5,
    tMinC: 11.0,
    rhMeanPct: 82,
    wind2mMs: 1.5,
    solarRadMJm2Day: 15.2,
    elevationM: 2446,
  });

  assert.ok(semeraEt0 >= 5.0 && semeraEt0 <= 9.0, `Expected arid ET0 5..9 mm/day, got ${semeraEt0}`);
  assert.ok(highlandEt0 >= 2.0 && highlandEt0 <= 4.5, `Expected highland ET0 2..4.5 mm/day, got ${highlandEt0}`);
});

test('parseNasaPowerWaterBalance merges completed daily months (Nov 2026) and skips incomplete Dec 2026', () => {
  const monthlyPayload = {
    properties: {
      parameter: {
        PRECTOTCORR: { '202610': 2.0, '202611': -999 },
        T2M_MAX: { '202610': 33, '202611': -999 },
        T2M_MIN: { '202610': 20, '202611': -999 },
        RH2M: { '202610': 40, '202611': -999 },
        WS2M: { '202610': 2.2, '202611': -999 },
        ALLSKY_SFC_SW_DWN: { '202610': -999, '202611': -999 },
        GWETROOT: { '202610': 0.28, '202611': -999 },
        GWETTOP: { '202610': 0.21, '202611': -999 },
      },
    },
  };

  const dailyPrecip: Record<string, number> = {};
  const dailyTmax: Record<string, number> = {};
  const dailyTmin: Record<string, number> = {};
  const dailyRh: Record<string, number> = {};
  const dailyGwetRoot: Record<string, number> = {};
  for (let d = 1; d <= 30; d++) {
    const key = `202611${String(d).padStart(2, '0')}`;
    dailyPrecip[key] = 0.5; // 30 * 0.5 = 15.0 mm total Nov
    dailyTmax[key] = 34;
    dailyTmin[key] = 20;
    dailyRh[key] = 35;
    dailyGwetRoot[key] = 0.22;
  }
  for (let d = 1; d <= 6; d++) {
    const key = `202612${String(d).padStart(2, '0')}`;
    dailyPrecip[key] = 0.1; // Incomplete month (< 28 days) -> must NOT appear
    dailyTmax[key] = 34;
    dailyTmin[key] = 19;
    dailyRh[key] = 32;
  }

  const parsed = parseNasaPowerWaterBalance(monthlyPayload, 11.79, {
    properties: {
      parameter: {
        PRECTOTCORR: dailyPrecip,
        T2M_MAX: dailyTmax,
        T2M_MIN: dailyTmin,
        RH2M: dailyRh,
        GWETROOT: dailyGwetRoot,
      },
    },
  });

  assert.equal(parsed.monthlyPrecip.length, 2);
  assert.equal(parsed.monthlyPrecip[1].month, 11);
  assert.equal(parsed.monthlyPrecip[1].precipMm, 15.0);
  assert.equal(parsed.monthlyWater.length, 2);
  assert.ok(parsed.monthlyWater[1].et0Mm > 100);
  assert.equal(parsed.monthlyWetness.length, 1);
});

test('assessMultiTypeDrought flags severe/moderate drought in arid Afar/Somali conditions while preserving humid No drought controls', () => {
  const aridWaterSeries: MonthlyWaterBalancePoint[] = [];
  const humidWaterSeries: MonthlyWaterBalancePoint[] = [];
  for (let y = 2001; y <= 2025; y++) {
    for (let m = 1; m <= 12; m++) {
      aridWaterSeries.push({
        year: y,
        month: m,
        precipMm: 18,
        et0Mm: 195,
        balanceMm: 18 - 195,
        soil0To7Mean: null,
        soil7To28Mean: null,
        validDays: 30,
      });
      humidWaterSeries.push({
        year: y,
        month: m,
        precipMm: 120,
        et0Mm: 100,
        balanceMm: 20,
        soil0To7Mean: null,
        soil7To28Mean: null,
        validDays: 30,
      });
    }
  }

  const aridAridity = computeAridityProfile(aridWaterSeries, {
    windowDays: 60,
    precipMm: 15.0,
    et0Mm: 409.6,
    balanceMm: -394.6,
    aridityRatio: 0.037,
    soilMoisture7To28Mean: 0.13,
    soilMoisture0To7Mean: 0.09,
    latestDate: '2026-12-08',
    source: 'Open-Meteo 0.1°',
  });
  assert.equal(aridAridity.classification, 'Arid');

  const humidAridity = computeAridityProfile(humidWaterSeries, {
    windowDays: 60,
    precipMm: 210,
    et0Mm: 190,
    balanceMm: 20,
    aridityRatio: 1.105,
    soilMoisture7To28Mean: 0.38,
    soilMoisture0To7Mean: 0.36,
    latestDate: '2026-12-08',
    source: 'Open-Meteo 0.1°',
  });
  assert.equal(humidAridity.classification, 'Humid');

  const neutralSpi = (timescaleMonths: 1 | 3 | 6 | 12) => ({
    timescaleMonths,
    available: true,
    value: 0.1,
    classification: 'Near normal' as const,
    targetPeriodLabel: 'Sep–Nov 2026',
    observedAccumulatedMm: 45,
    baselineMeanMm: 42,
    anomalyPct: 7,
    sampleYears: 25,
    referencePeriod: '2001–2025 (25 yrs)',
    methodology: 'Gamma',
  });

  const neutralSpei = (timescaleMonths: 1 | 3 | 6 | 12) => ({
    timescaleMonths,
    available: true,
    value: -0.1,
    classification: 'Near normal' as const,
    targetPeriodLabel: 'Sep–Nov 2026',
    observedBalanceMm: -320,
    baselineMeanBalanceMm: -315,
    sampleYears: 25,
    referencePeriod: '2001–2025 (25 yrs)',
    methodology: 'PWM',
  });

  const aridAssessment = assessMultiTypeDrought({
    spi1: neutralSpi(1),
    spi3: neutralSpi(3),
    spi6: neutralSpi(6),
    spi12: neutralSpi(12),
    spei1: neutralSpei(1),
    spei3: neutralSpei(3),
    spei6: neutralSpei(6),
    spei12: neutralSpei(12),
    soilRoot: {
      available: true,
      provider: 'NASA POWER + Open-Meteo 0.1°',
      depthLabel: 'Root-zone (7–28 cm)',
      currentMeanM3M3: 0.13,
      baselineMeanM3M3: null,
      anomalyM3M3: null,
      anomalyPct: -12,
      zScore: -0.5,
      status: 'Abnormally dry soil',
      currentWindowLabel: 'Past 14d',
      referencePeriod: '2001–2025',
      sampleYears: 25,
      methodology: 'Z-Score',
    },
    vegetation: {
      available: true,
      provider: 'MODIS',
      latestDate: '2026-11-17',
      latestNdvi: 0.19,
      seasonalBaselineMeanNdvi: 0.22,
      anomalyNdvi: -0.03,
      anomalyPct: -13.6,
      zScore: -0.9,
      vciPct: 28,
      validBaselineYears: 9,
      missingObservationsCount: 0,
      status: 'Below seasonal normal',
      methodology: 'MODIS',
    },
    aridity: aridAridity,
    recentWindow: {
      windowDays: 60,
      precipMm: 15.0,
      et0Mm: 409.6,
      balanceMm: -394.6,
      aridityRatio: 0.037,
      soilMoisture7To28Mean: 0.13,
      soilMoisture0To7Mean: 0.09,
      latestDate: '2026-12-08',
      source: 'Open-Meteo 0.1°',
    },
  });

  assert.equal(aridAssessment.overall?.status, 'Severely dry');
  assert.equal(aridAssessment.agricultural.status, 'Severely dry');

  const humidAssessment = assessMultiTypeDrought({
    spi1: neutralSpi(1),
    spi3: neutralSpi(3),
    spi6: neutralSpi(6),
    spi12: neutralSpi(12),
    spei1: neutralSpei(1),
    spei3: neutralSpei(3),
    spei6: neutralSpei(6),
    spei12: neutralSpei(12),
    soilRoot: {
      available: true,
      provider: 'ERA5-Land',
      depthLabel: 'Root-zone (7–28 cm)',
      currentMeanM3M3: 0.38,
      baselineMeanM3M3: 0.36,
      anomalyM3M3: 0.02,
      anomalyPct: 5.5,
      zScore: 0.4,
      status: 'Normal soil moisture',
      currentWindowLabel: 'Past 14d',
      referencePeriod: '2001–2025',
      sampleYears: 25,
      methodology: 'Z-Score',
    },
    vegetation: {
      available: true,
      provider: 'MODIS',
      latestDate: '2026-11-17',
      latestNdvi: 0.65,
      seasonalBaselineMeanNdvi: 0.62,
      anomalyNdvi: 0.03,
      anomalyPct: 4.8,
      zScore: 0.5,
      vciPct: 68,
      validBaselineYears: 9,
      missingObservationsCount: 0,
      status: 'Normal vegetation',
      methodology: 'MODIS',
    },
    aridity: humidAridity,
    recentWindow: {
      windowDays: 60,
      precipMm: 210,
      et0Mm: 190,
      balanceMm: 20,
      aridityRatio: 1.105,
      soilMoisture7To28Mean: 0.38,
      soilMoisture0To7Mean: 0.36,
      latestDate: '2026-12-08',
      source: 'Open-Meteo 0.1°',
    },
  });

  assert.equal(humidAssessment.overall?.status, 'No drought');

  // Verify NASA wetness anomaly produces real z-score without needing ERA5 archive
  const wetnessHist = Array.from({ length: 15 }, (_, i) => ({
    year: 2011 + i,
    month: 11,
    gwetRoot: 0.42 + ((i % 3) - 1) * 0.02,
    gwetTop: 0.35,
  }));
  const allWetness = wetnessHist.flatMap((h) =>
    Array.from({ length: 12 }, (__, mIdx) => ({
      year: h.year,
      month: mIdx + 1,
      gwetRoot: mIdx + 1 === 12 && h.year === 2025 ? 0.25 : h.gwetRoot,
      gwetTop: h.gwetTop,
    }))
  );
  const nasaSoil = computeNasaSoilWetnessAnomaly(allWetness, '7-28cm', 0.13, 'Past 14d');
  assert.equal(nasaSoil.available, true);
  assert.equal(nasaSoil.currentMeanM3M3, 0.13);
  assert.ok(nasaSoil.zScore !== null && nasaSoil.zScore <= -1.5);
  assert.equal(nasaSoil.status, 'Severely dry soil');

  // Verify open-water 0.000 m³/m³ mask does not fabricate 0 soil dryness
  const lakeMaskedSoil = computeNasaSoilWetnessAnomaly(
    allWetness.map((pt) => (pt.year === 2025 && pt.month === 12 ? { ...pt, gwetRoot: 0.42 } : pt)),
    '7-28cm',
    0,
    'Past 14d'
  );
  assert.equal(lakeMaskedSoil.currentMeanM3M3, null);
  assert.equal(lakeMaskedSoil.status, 'Normal soil moisture');
});


