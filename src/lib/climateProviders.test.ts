import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpatialLayersMetadata,
  parseNasaPowerPayload,
  parseSoilGridsPayload,
} from './climateProviders';

test('parseNasaPowerPayload filters -999 fill values and computes accurate averages and precipitation sum', () => {
  const samplePayload = {
    properties: {
      parameter: {
        T2M: { '20251101': 16.0, '20251102': 18.0, '20251103': -999 },
        T2M_MAX: { '20251101': 22.0, '20251102': 24.0 },
        T2M_MIN: { '20251101': 10.0, '20251102': 12.0 },
        PRECTOTCORR: { '20251101': 4.5, '20251102': 5.5, '20251103': -999 },
        RH2M: { '20251101': 60, '20251102': 70 },
        ALLSKY_SFC_SW_DWN: { '20251101': 200, '20251102': 220 },
      },
    },
  };

  const parsed = parseNasaPowerPayload(
    samplePayload,
    '2025-11-01 to 2025-11-03',
    '2026-12-05T14:00:00Z'
  );

  assert.equal(parsed.available, true);
  assert.equal(parsed.provenance, 'real-external');
  assert.equal(parsed.meanTempC, 17.0);
  assert.equal(parsed.totalPrecipMm, 10.0);
  assert.equal(parsed.meanHumidityPct, 65);
  assert.equal(parsed.observationDays, 2);
});

test('parseSoilGridsPayload converts d_factor values for pH, clay %, sand %, and SOC', () => {
  const sampleSoilGrids = {
    properties: {
      layers: [
        { name: 'phh2o', depths: [{ values: { mean: 64 } }] },
        { name: 'clay', depths: [{ values: { mean: 425 } }] },
        { name: 'sand', depths: [{ values: { mean: 215 } }] },
        { name: 'soc', depths: [{ values: { mean: 185 } }] },
      ],
    },
  };

  const parsed = parseSoilGridsPayload(sampleSoilGrids, '2026-12-05T14:00:00Z');
  assert.equal(parsed.available, true);
  assert.equal(parsed.phWater, 6.4);
  assert.equal(parsed.clayPct, 42.5);
  assert.equal(parsed.sandPct, 21.5);
  assert.equal(parsed.socGPerKg, 18.5);
});

test('buildSpatialLayersMetadata exposes all 5 toggleable layers with explicit provenance and units', () => {
  const layers = buildSpatialLayersMetadata('2026-12-05T14:00:00Z');
  assert.equal(layers.length, 5);
  const ids = layers.map((l) => l.id);
  assert.deepEqual(ids, ['rainfall', 'droughtRisk', 'soil', 'vegetation', 'crops']);
  for (const layer of layers) {
    assert.ok(layer.provider.length > 0);
    assert.ok(layer.unit.length > 0);
    assert.ok(layer.legend.length >= 3);
  }
});
