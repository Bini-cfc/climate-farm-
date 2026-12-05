import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ETHIOPIA_REGIONS,
  ETHIOPIA_CROPS,
  ETHIOPIA_SOILS,
  computeWaterBalanceSummary,
  calculateCropSuitability,
  simulateSeasonalScenario,
  getEthiopianSeason,
  buildBaselineWeatherSeries,
} from './agronomy';

test('getEthiopianSeason maps months accurately to Kiremt, Belg, and Bega', () => {
  assert.equal(getEthiopianSeason(new Date('2026-07-15T00:00:00Z')).season, 'Kiremt');
  assert.equal(getEthiopianSeason(new Date('2026-03-20T00:00:00Z')).season, 'Belg');
  assert.equal(getEthiopianSeason(new Date('2026-12-05T00:00:00Z')).season, 'Bega');
});

test('computeWaterBalanceSummary totals precipitation, ETo, and classifies heat/drought alert', () => {
  const dryHotSeries = Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-0${i + 1}`,
    tempMaxC: 35.5,
    tempMinC: 22.0,
    precipitationMm: 0.5,
    et0Mm: 5.5,
    humidityPct: 32,
    windKmh: 14,
  }));

  const summary = computeWaterBalanceSummary(dryHotSeries);
  assert.equal(summary.totalPrecip7dMm, 3.5);
  assert.equal(summary.totalEt07dMm, 38.5);
  assert.equal(summary.netBalanceMm, -35);
  assert.equal(summary.status, 'Alert');
});

test('calculateCropSuitability scores Arabica coffee high in Jimma and flags risk in arid Gode', () => {
  const jimma = ETHIOPIA_REGIONS.find((r) => r.id === 'jimma')!;
  const gode = ETHIOPIA_REGIONS.find((r) => r.id === 'gode')!;
  const coffee = ETHIOPIA_CROPS.find((c) => c.id === 'coffee')!;
  const nitisol = ETHIOPIA_SOILS.find((s) => s.id === 'nitisol')!;
  const fluvisol = ETHIOPIA_SOILS.find((s) => s.id === 'fluvisol')!;

  const jimmaWeather = computeWaterBalanceSummary(buildBaselineWeatherSeries(jimma));
  const godeWeather = computeWaterBalanceSummary(buildBaselineWeatherSeries(gode));

  const jimmaResult = calculateCropSuitability(jimma, coffee, nitisol, jimmaWeather);
  const godeResult = calculateCropSuitability(gode, coffee, fluvisol, godeWeather);

  assert.ok(jimmaResult.score >= 75, `Expected Jimma coffee score >= 75, got ${jimmaResult.score}`);
  assert.equal(jimmaResult.elevationMatch, true);
  assert.ok(godeResult.score < 50, `Expected Gode coffee score < 50, got ${godeResult.score}`);
  assert.equal(godeResult.elevationMatch, false);
  assert.ok(godeResult.riskFlags.length >= 2);
});

test('simulateSeasonalScenario reduces water deficit and improves yield when irrigation efficiency increases', () => {
  const mekelle = ETHIOPIA_REGIONS.find((r) => r.id === 'mekelle')!;
  const wheat = ETHIOPIA_CROPS.find((c) => c.id === 'wheat')!;
  const cambisol = ETHIOPIA_SOILS.find((s) => s.id === 'cambisol')!;

  const rainfedDrought = simulateSeasonalScenario({
    region: mekelle,
    crop: wheat,
    soil: cambisol,
    hectares: 2.5,
    rainfallAnomalyPct: -30,
    tempShiftC: 1.5,
    irrigationEfficiencyPct: 0,
  });

  const irrigatedDrought = simulateSeasonalScenario({
    region: mekelle,
    crop: wheat,
    soil: cambisol,
    hectares: 2.5,
    rainfallAnomalyPct: -30,
    tempShiftC: 1.5,
    irrigationEfficiencyPct: 75,
  });

  assert.ok(irrigatedDrought.waterDeficitMm < rainfedDrought.waterDeficitMm);
  assert.ok(irrigatedDrought.totalHarvestQuintals > rainfedDrought.totalHarvestQuintals);
  assert.equal(rainfedDrought.monthlySeries.length, 6);
});
