import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessMultiTypeDrought,
  classifyStandardizedIndex,
  computeNdviAnomaly,
  computeSoilMoistureAnomaly,
  computeSPEI,
  computeSPI,
  parseModisNdviSubset,
  parseNasaPowerMonthlyPrecip,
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
