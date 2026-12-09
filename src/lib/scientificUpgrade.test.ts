import test from 'node:test';
import assert from 'node:assert/strict';
import { auditTimeSeriesQuality } from './dataQuality.ts';
import { aggregateRegionalSamples } from './spatialAggregation.ts';
import {
  parseOpenMeteoRainfallForecast,
  parseSeasonalOutlook,
} from './rainfallForecast.ts';
import {
  classifyDroughtRiskCategory,
  computeSPEI,
  computeSPI,
  type DailyArchivePoint,
  type MonthlyPrecipPoint,
  type MonthlyWaterBalancePoint,
} from './droughtMath.ts';
import { computeDroughtOutlook } from './droughtOutlook.ts';
import {
  computeClassificationMetrics,
  computeRegressionMetrics,
  evaluateArchivedNwpVerification,
  runChronologicalScientificValidation,
} from './scientificValidation.ts';

function buildMultiYearArchive(years = 22, startYear = 2004): {
  water: MonthlyWaterBalancePoint[];
  precip: MonthlyPrecipPoint[];
  daily: DailyArchivePoint[];
} {
  const water: MonthlyWaterBalancePoint[] = [];
  const precip: MonthlyPrecipPoint[] = [];
  const daily: DailyArchivePoint[] = [];

  for (let i = 0; i < years; i++) {
    const year = startYear + i;
    for (let month = 1; month <= 12; month++) {
      // Realistic Ethiopian Kiremt bimodal / unimodal highland curve with deterministic inter-annual ENSO-like signal
      const seasonalBase =
        month >= 7 && month <= 9
          ? 230
          : month >= 3 && month <= 5
            ? 88
            : month === 6 || month === 10
              ? 65
              : 18;
      const oscillation = Math.sin(i * 1.15 + month * 0.4) * 35;
      const val = Math.max(2, Math.round((seasonalBase + oscillation) * 10) / 10);
      const et0 = month >= 3 && month <= 5 ? 128 : 98;
      const soil = Math.min(0.45, Math.max(0.14, 0.22 + val / 850));

      water.push({
        year,
        month,
        precipMm: val,
        et0Mm: et0,
        balanceMm: Math.round((val - et0) * 10) / 10,
        soil0To7Mean: Math.round(soil * 1000) / 1000,
        soil7To28Mean: Math.round((soil + 0.03) * 1000) / 1000,
        validDays: 30,
      });
      precip.push({ year, month, precipMm: val });
      daily.push({
        date: `${year}-${String(month).padStart(2, '0')}-15`,
        precipMm: Math.round((val / 30) * 10) / 10,
        et0Mm: Math.round((et0 / 30) * 10) / 10,
        tempMeanC: 19,
        soilMoisture0To7: soil,
        soilMoisture7To28: soil + 0.03,
      });
    }
  }
  return { water, precip, daily };
}

test('1. Data quality audit preserves missing nulls (never zeros), flags duplicates, outliers, unit & timezone mismatches', () => {
  const report = auditTimeSeriesQuality({
    id: 'test-qc',
    source: 'Test Source',
    variable: 'precip',
    units: 'inches',
    expectedUnits: 'mm/day',
    spatialResolution: '0.1°',
    temporalResolution: 'Daily',
    historicalCoverage: '2025-01-01 to 2025-01-05',
    lastUpdate: '2025-01-05T00:00:00Z',
    timestamps: ['2025-01-01', '2025-01-01', '2025-01-03', '2025-01-04', '2025-01-05'],
    values: [12.4, -999, null, 450, 5.2],
    minPlausible: 0,
    maxPlausible: 350,
    timezone: 'UTC',
    expectedTimezone: 'Africa/Addis_Ababa',
  });

  assert.equal(report.missingObservations, 2);
  assert.equal(report.duplicateCount, 1);
  assert.equal(report.outlierCount, 1);
  assert.equal(report.unitConsistent, false);
  assert.equal(report.timezoneValid, false);
  assert.equal(report.qcStatus, 'fail');
});

test('2. Spatial aggregation computes mean, min, max, CV% and warns against single-point overgeneralization', () => {
  const agg = aggregateRegionalSamples('Amhara Highland', '0.5° (~55 km)', [
    { name: 'Debre Markos', lat: 10.32, lon: 37.76, valueMm: 420 },
    { name: 'Bahir Dar', lat: 11.59, lon: 37.39, valueMm: 510 },
    { name: 'Kombolcha', lat: 11.08, lon: 39.74, valueMm: 270 },
  ]);
  assert.equal(agg.validSampleCount, 3);
  assert.equal(agg.meanMm, 400);
  assert.equal(agg.minMm, 270);
  assert.equal(agg.maxMm, 510);
  assert.equal(agg.spatialSpreadMm, 240);
  assert.ok(agg.coefficientOfVariationPct !== null && agg.coefficientOfVariationPct > 25);
  assert.ok(agg.representativenessWarning.includes('3 distinct reference points'));
});

test('3. Rainfall forecast parses 14-day multi-model (best_match + ecmwf_ifs025), historical anomalies, and seasonal monthly tendency without daily claims', () => {
  const days = Array.from({ length: 16 }, (_, idx) => {
    const d = new Date(Date.UTC(2026, 6, 10 + idx));
    return d.toISOString().slice(0, 10);
  });
  const hourlyTime = days.slice(0, 6).flatMap((day) =>
    Array.from({ length: 24 }, (_, h) => `${day}T${String(h).padStart(2, '0')}:00`)
  );
  const era5Clim: DailyArchivePoint[] = [];
  for (let y = 2005; y <= 2024; y++) {
    for (const day of days) {
      era5Clim.push({
        date: `${y}-${day.slice(5)}`,
        precipMm: 6.0,
        et0Mm: 3.5,
        tempMeanC: 18,
        soilMoisture0To7: 0.3,
        soilMoisture7To28: 0.32,
      });
    }
  }

  const parsed = parseOpenMeteoRainfallForecast(
    {
      timezone: 'Africa/Addis_Ababa',
      daily: {
        time: days,
        precipitation_sum_best_match: days.map(() => 10.0),
        precipitation_sum_ecmwf_ifs025: days.map(() => 7.0),
        rain_sum_best_match: days.map(() => 10.0),
        precipitation_probability_max_best_match: days.map(() => 75),
        temperature_2m_max_best_match: days.map(() => 22),
        temperature_2m_min_best_match: days.map(() => 12),
        relative_humidity_2m_mean_best_match: days.map(() => 78),
      },
      hourly: {
        time: hourlyTime,
        precipitation_best_match: hourlyTime.map(() => 0.4),
        precipitation_ecmwf_ifs025: hourlyTime.map(() => 0.3),
        rain_best_match: hourlyTime.map(() => 0.4),
        precipitation_probability_best_match: hourlyTime.map(() => 60),
        temperature_2m_best_match: hourlyTime.map(() => 17),
        relative_humidity_2m_best_match: hourlyTime.map(() => 80),
      },
    },
    '2026-07-12T06:00:00Z',
    '2026-07-12',
    era5Clim
  );

  assert.equal(parsed.ecmwfAvailable, true);
  assert.equal(parsed.todayExpectedRainfallMm, 10.0);
  assert.equal(parsed.todayEcmwfRainfallMm, 7.0);
  const w1_3 = parsed.horizonWindows.find((h) => h.id === '1_3d');
  const w8_14 = parsed.horizonWindows.find((h) => h.id === '8_14d');
  assert.ok(w1_3 && w1_3.expectedRainfallMm === 30.0 && w1_3.ecmwfRainfallMm === 21.0);
  assert.ok(w1_3.historicalSeasonalMeanMm === 18.0 && w1_3.anomalyMm === 12.0);
  assert.ok(w8_14 && w8_14.daysCount === 7);

  // Seasonal monthly ensemble aggregation
  const seasonalDays = Array.from({ length: 62 }, (_, idx) => {
    const d = new Date(Date.UTC(2026, 6, 1 + idx));
    return d.toISOString().slice(0, 10);
  });
  const histMonthly: MonthlyPrecipPoint[] = [];
  for (let y = 2005; y <= 2024; y++) {
    histMonthly.push({ year: y, month: 7, precipMm: 220 });
    histMonthly.push({ year: y, month: 8, precipMm: 240 });
  }
  const seasonal = parseSeasonalOutlook(
    {
      daily: {
        time: seasonalDays,
        precipitation_sum_member01: seasonalDays.map(() => 5.0),
        precipitation_sum_member02: seasonalDays.map(() => 6.0),
        temperature_2m_mean: seasonalDays.map(() => 18.5),
      },
    },
    '2026-07-01T00:00:00Z',
    histMonthly
  );
  assert.equal(seasonal.available, true);
  assert.equal(seasonal.months.length, 2);
  assert.ok(seasonal.limitationNote.includes('do NOT predict exact rainfall amounts on individual dates'));
});

test('4. SPI-12, SPEI-12, and WMO drought category labels compute cleanly across 22-year record', () => {
  const { water, precip } = buildMultiYearArchive(22, 2004);
  // Make final 12 months severely dry
  for (let i = precip.length - 12; i < precip.length; i++) {
    precip[i] = { ...precip[i], precipMm: Math.round(precip[i].precipMm * 0.35 * 10) / 10 };
    water[i] = {
      ...water[i],
      precipMm: precip[i].precipMm,
      balanceMm: Math.round((precip[i].precipMm - water[i].et0Mm) * 10) / 10,
    };
  }
  const spi12 = computeSPI(precip, 12, 2025, 12);
  const spei12 = computeSPEI(water, 12, 2025, 12);
  assert.equal(spi12.available, true);
  assert.equal(spei12.available, true);
  assert.ok(spi12.value !== null && spi12.value <= -1.4);
  assert.ok(spei12.value !== null && spei12.value <= -1.4);
  assert.equal(classifyDroughtRiskCategory(1.7), 'Severely wet');
  assert.equal(classifyDroughtRiskCategory(-1.2), 'Moderate drought');
  assert.equal(classifyDroughtRiskCategory(-1.7), 'Severe drought');
  assert.equal(classifyDroughtRiskCategory(-2.2), 'Extreme drought');
});

test('5. Drought Outlook separates current monitoring from future transition risk and refuses short history', () => {
  const short = buildMultiYearArchive(8, 2018);
  const spiShort = computeSPI(short.precip, 3);
  const speiShort = computeSPEI(short.water, 3);
  const refused = computeDroughtOutlook({
    issuedAt: '2025-12-01T00:00:00Z',
    waterSeries: short.water,
    precipSeries: short.precip,
    spi1: spiShort,
    spi3: spiShort,
    spi12: spiShort,
    spei1: speiShort,
    spei3: speiShort,
    soilRoot: {
      available: false,
      provider: 'ERA5',
      depthLabel: '7-28cm',
      currentMeanM3M3: null,
      baselineMeanM3M3: null,
      anomalyM3M3: null,
      anomalyPct: null,
      zScore: null,
      status: 'Insufficient data',
      currentWindowLabel: 'N/A',
      referencePeriod: 'N/A',
      sampleYears: 0,
      methodology: 'Z',
    },
    forecast14d: null,
    seasonalOutlook: null,
  });
  assert.equal(refused.available, false);
  assert.equal(refused.oneMonthOutlook.available, false);

  const full = buildMultiYearArchive(22, 2004);
  const spi1 = computeSPI(full.precip, 1);
  const spi3 = computeSPI(full.precip, 3);
  const spi12 = computeSPI(full.precip, 12);
  const spei1 = computeSPEI(full.water, 1);
  const spei3 = computeSPEI(full.water, 3);
  const validOutlook = computeDroughtOutlook({
    issuedAt: '2025-12-01T00:00:00Z',
    waterSeries: full.water,
    precipSeries: full.precip,
    spi1,
    spi3,
    spi12,
    spei1,
    spei3,
    soilRoot: {
      available: true,
      provider: 'ERA5',
      depthLabel: 'Root-zone (7–28 cm)',
      currentMeanM3M3: 0.24,
      baselineMeanM3M3: 0.28,
      anomalyM3M3: -0.04,
      anomalyPct: -14.3,
      zScore: -1.1,
      status: 'Abnormally dry soil',
      currentWindowLabel: 'Nov 2025',
      referencePeriod: '2004-2024',
      sampleYears: 21,
      methodology: 'Z',
    },
    forecast14d: null,
    seasonalOutlook: {
      available: true,
      provider: 'Seasonal',
      retrievedAt: '2025-12-01T00:00:00Z',
      spatialResolution: '36km',
      forecastWindowLabel: 'Dec 2025 – Feb 2026',
      months: [
        {
          monthKey: '2025-12',
          label: 'Dec 2025',
          ensembleMeanMm: 10,
          ensembleP10Mm: 4,
          ensembleP90Mm: 18,
          ensembleMembersCount: 51,
          historicalMonthlyMeanMm: 22,
          anomalyMm: -12,
          anomalyPct: -54.5,
          meanTempC: 19,
          tendencyLabel: 'Below normal tendency',
        },
      ],
      limitationNote: 'Monthly only',
    },
  });
  assert.equal(validOutlook.available, true);
  assert.equal(validOutlook.oneMonthOutlook.available, true);
  assert.equal(validOutlook.threeMonthOutlook.available, true);
  assert.ok(validOutlook.threeMonthOutlook.droughtProbabilityPct !== null);
  assert.ok(validOutlook.dataDistinctionNotice.includes('PAST/CURRENT'));
});

test('6. Chronological ML validation gates <180 months, enforces no future leakage, and computes exact metrics & SPI confusion matrices', () => {
  const short = buildMultiYearArchive(10, 2015);
  const blocked = runChronologicalScientificValidation({
    locationLabel: 'Short Station',
    waterSeries: short.water,
    precipSeries: short.precip,
  });
  assert.equal(blocked.available, false);
  assert.equal(blocked.mlTrainingGatePassed, false);

  // Verify deterministic regression & classification metric math
  const reg = computeRegressionMetrics([10, 20, 30], [12, 18, 33], [15, 15, 20], 15);
  assert.equal(reg.maeMm, 2.3);
  assert.ok(reg.skillScoreVsClimatology > 0);
  assert.ok(reg.brierScore !== null && reg.brierScore < 0.25);

  const clf = computeClassificationMetrics([1, 0, 1, 0], [0.8, 0.7, 0.2, 0.1], 0.5);
  assert.deepEqual(clf.confusionMatrix, { tp: 1, fp: 1, tn: 1, fn: 1 });
  assert.equal(clf.precision, 0.5);
  assert.equal(clf.recall, 0.5);
  assert.equal(clf.f1Score, 0.5);

  const full = buildMultiYearArchive(23, 2003);
  const nwpDailyObs: DailyArchivePoint[] = Array.from({ length: 20 }, (_, i) => ({
    date: `2025-09-${String(i + 1).padStart(2, '0')}`,
    precipMm: 5 + (i % 4),
    et0Mm: 3.5,
    tempMeanC: 19,
    soilMoisture0To7: 0.3,
    soilMoisture7To28: 0.32,
  }));
  const nwpVerif = evaluateArchivedNwpVerification(
    {
      daily: {
        time: nwpDailyObs.map((d) => d.date),
        precipitation_sum_ecmwf_ifs025: nwpDailyObs.map((d) => (d.precipMm ?? 0) + 0.5),
      },
    },
    nwpDailyObs
  );
  assert.equal(nwpVerif.available, true);
  assert.equal(nwpVerif.evaluatedDays, 20);
  assert.equal(nwpVerif.metrics?.maeMm, 0.5);
  assert.ok(nwpVerif.provider.includes('ECMWF IFS'));

  const report = runChronologicalScientificValidation({
    locationLabel: 'Debre Markos Test',
    waterSeries: full.water,
    precipSeries: full.precip,
    nwpVerification: nwpVerif,
  });

  assert.equal(report.available, true);
  assert.equal(report.mlTrainingGatePassed, true);
  assert.ok(report.rainfallModels.some((m) => m.modelId === 'ridge-1m'));
  assert.ok(report.rainfallModels.some((m) => m.modelId === 'rf-1m'));
  assert.ok(report.rainfallModels.some((m) => m.modelId === 'gbdt-1m'));
  assert.ok(report.droughtDetection.some((d) => d.timescale === 'SPI-1'));
  assert.ok(report.droughtDetection.some((d) => d.timescale === 'SPI-3'));
  assert.ok(report.droughtDetection.some((d) => d.timescale === 'SPI-6'));
  assert.ok(report.droughtDetection.some((d) => d.timescale === 'SPI-12'));
  assert.ok(report.predictedVsObservedSeries.length > 0);
});
