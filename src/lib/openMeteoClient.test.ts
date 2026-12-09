import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessMultiTypeDrought,
  computeSoilMoistureAnomaly,
  computeSPEI,
  computeSPI,
  parseOpenMeteoArchive,
} from './droughtMath';
import {
  OpenMeteoEra5Manager,
  OpenMeteoForecastManager,
  OpenMeteoHttpError,
  fetchOpenMeteoJsonWithRetry,
  parseRetryAfterMs,
} from './openMeteoClient';
import { CoordinatedLocationFetcher } from './requestScheduler';

function buildValidEra5Payload(startYear = 2001, endYear = 2025) {
  const time: string[] = [];
  const precipitation_sum: number[] = [];
  const et0_fao_evapotranspiration: number[] = [];
  const soil_moisture_0_to_7cm_mean: number[] = [];
  const soil_moisture_7_to_28cm_mean: number[] = [];

  for (let y = startYear; y <= endYear; y++) {
    for (let m = 1; m <= 12; m++) {
      const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
      for (let d = 1; d <= daysInMonth; d++) {
        time.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
        const wetSeason = m >= 6 && m <= 9;
        const p = wetSeason ? 5.8 + ((y % 5) - 2) * 0.6 : 0.9;
        const et0 = wetSeason ? 3.2 : 4.1;
        const smVar = ((y % 5) - 2) * 0.012;
        const smTop = (wetSeason ? 0.36 : 0.24) + smVar;
        const smRoot = (wetSeason ? 0.39 : 0.29) + smVar;
        precipitation_sum.push(p);
        et0_fao_evapotranspiration.push(et0);
        soil_moisture_0_to_7cm_mean.push(smTop);
        soil_moisture_7_to_28cm_mean.push(smRoot);
      }
    }
  }

  return {
    daily: {
      time,
      precipitation_sum,
      et0_fao_evapotranspiration,
      soil_moisture_0_to_7cm_mean,
      soil_moisture_7_to_28cm_mean,
    },
  };
}

test('HTTP 429 handling respects Retry-After header, retries with bounded backoff, and surfaces OpenMeteoHttpError', async () => {
  assert.equal(parseRetryAfterMs('12'), 12000);
  assert.equal(parseRetryAfterMs(null), null);

  let attempts = 0;
  const sleepCalls: number[] = [];
  const mockPayload = buildValidEra5Payload(2005, 2025);

  const okResult = await fetchOpenMeteoJsonWithRetry('https://example.test/era5', {
    maxRetries: 2,
    maxRetryWaitMs: 5000,
    fetchFn: (async () => {
      attempts++;
      if (attempts === 1) {
        return new Response(JSON.stringify({ error: true, reason: 'Slow down' }), {
          status: 429,
          headers: { 'Retry-After': '1' },
        });
      }
      return new Response(JSON.stringify(mockPayload), { status: 200 });
    }) as typeof fetch,
    sleepFn: async (ms) => {
      sleepCalls.push(ms);
    },
    randomFn: () => 0.4,
  });

  assert.equal(attempts, 2);
  assert.equal(sleepCalls.length, 1);
  assert.equal(sleepCalls[0], 1100); // 1000ms Retry-After + 100ms jitter
  assert.ok((okResult as { daily?: { time?: string[] } }).daily?.time?.length);

  // When Open-Meteo returns minutely limit exceeded (60s), fail fast without continuous retries
  let spamCount = 0;
  await assert.rejects(
    () =>
      fetchOpenMeteoJsonWithRetry('https://example.test/era5', {
        maxRetries: 2,
        maxRetryWaitMs: 5000,
        fetchFn: (async () => {
          spamCount++;
          return new Response(
            JSON.stringify({
              error: true,
              reason: 'Minutely API request limit exceeded. Please try again in one minute.',
            }),
            { status: 429 }
          );
        }) as typeof fetch,
        sleepFn: async () => {},
      }),
    (err: unknown) => {
      assert.ok(err instanceof OpenMeteoHttpError);
      assert.equal(err.isRateLimit, true);
      assert.equal(err.statusCode, 429);
      assert.equal(err.retryAfterMs, 60000);
      return true;
    }
  );
  assert.equal(spamCount, 1);
});

test('OpenMeteoEra5Manager prevents duplicate simultaneous requests for identical coordinates', async () => {
  let fetchCount = 0;
  const payload = buildValidEra5Payload(2001, 2025);

  const manager = new OpenMeteoEra5Manager({
    retryOptions: {
      fetchFn: (async () => {
        fetchCount++;
        await new Promise((r) => setTimeout(r, 25));
        return new Response(JSON.stringify(payload), { status: 200 });
      }) as typeof fetch,
    },
  });

  const [r1, r2, r3] = await Promise.all([
    manager.getArchiveData({ lat: 10.32, lon: 37.76, startDate: '2001-01-01', endDate: '2025-12-31' }),
    manager.getArchiveData({ lat: 10.32, lon: 37.76, startDate: '2001-01-01', endDate: '2025-12-31' }),
    manager.getArchiveData({ lat: 10.32, lon: 37.76, startDate: '2001-01-01', endDate: '2025-12-31' }),
  ]);

  assert.equal(fetchCount, 1);
  assert.equal(r1.state, 'success');
  assert.equal(r2.state, 'success');
  assert.equal(r3.state, 'success');

  // Subsequent request reuses valid complete cache
  const r4 = await manager.getArchiveData({
    lat: 10.32,
    lon: 37.76,
    startDate: '2001-01-01',
    endDate: '2025-12-31',
  });
  assert.equal(fetchCount, 1);
  assert.equal(r4.state, 'cached');
});

test('Partial, failed, and rate-limited responses are never stored in complete cache and previous valid data survives failed updates', async () => {
  let clock = 1_000_000;
  let mode: 'valid' | 'partial' | 'rate_limit' | 'outage' = 'valid';
  const validPayload = buildValidEra5Payload(2001, 2025);
  const partialPayload = buildValidEra5Payload(2023, 2025); // Only 3 years (< 15-year SPEI baseline)

  const manager = new OpenMeteoEra5Manager({
    completeTtlMs: 1000,
    nowFn: () => clock,
    retryOptions: {
      maxRetries: 0,
      fetchFn: (async () => {
        if (mode === 'rate_limit') {
          return new Response(
            JSON.stringify({ error: true, reason: 'Minutely API request limit exceeded.' }),
            { status: 429 }
          );
        }
        if (mode === 'outage') {
          return new Response('Bad Gateway', { status: 502 });
        }
        if (mode === 'partial') {
          return new Response(JSON.stringify(partialPayload), { status: 200 });
        }
        return new Response(JSON.stringify(validPayload), { status: 200 });
      }) as typeof fetch,
    },
  });

  // 1. Partial response at coord A must NOT populate completeCache
  mode = 'partial';
  const partialRes = await manager.getArchiveData({
    lat: 8.5,
    lon: 39.2,
    startDate: '2001-01-01',
    endDate: '2025-12-31',
  });
  assert.equal(partialRes.state, 'insufficient_data');
  assert.equal(partialRes.cacheState, 'partial');
  const keyA = OpenMeteoEra5Manager.buildCacheKey(8.5, 39.2, '2001-01-01', '2025-12-31');
  assert.equal(manager.getCacheSnapshot(keyA).hasComplete, false);

  // 2. HTTP 429 at coord B must report rate_limited (NOT insufficient_data) and NOT populate completeCache
  mode = 'rate_limit';
  const rateRes = await manager.getArchiveData({
    lat: 9.0,
    lon: 38.7,
    startDate: '2001-01-01',
    endDate: '2025-12-31',
  });
  assert.equal(rateRes.state, 'rate_limited');
  assert.equal(rateRes.cacheState, 'rate_limited');
  const keyB = OpenMeteoEra5Manager.buildCacheKey(9.0, 38.7, '2001-01-01', '2025-12-31');
  assert.equal(manager.getCacheSnapshot(keyB).hasComplete, false);

  // 3. Valid response at coord C populates completeCache; subsequent forced refresh hitting 429 or 502 preserves valid data!
  clock += 120_000; // past rate limit cooldown
  mode = 'valid';
  const goodRes = await manager.getArchiveData({
    lat: 10.32,
    lon: 37.76,
    startDate: '2001-01-01',
    endDate: '2025-12-31',
  });
  assert.equal(goodRes.state, 'success');
  assert.equal(goodRes.daily.length, validPayload.daily.time.length);

  // Expire TTL and fail refresh with 502 outage
  clock += 5_000;
  mode = 'outage';
  const survivedOutage = await manager.getArchiveData({
    lat: 10.32,
    lon: 37.76,
    startDate: '2001-01-01',
    endDate: '2025-12-31',
    forceRefresh: true,
  });
  assert.equal(survivedOutage.state, 'cached');
  assert.equal(survivedOutage.retainedPreviousValid, true);
  assert.equal(survivedOutage.daily.length, validPayload.daily.time.length);

  // Also test 429 during forced refresh preserves valid data
  mode = 'rate_limit';
  const survivedRateLimit = await manager.getArchiveData({
    lat: 10.32,
    lon: 37.76,
    startDate: '2001-01-01',
    endDate: '2025-12-31',
    forceRefresh: true,
  });
  assert.equal(survivedRateLimit.state, 'cached');
  assert.equal(survivedRateLimit.retainedPreviousValid, true);
  assert.equal(survivedRateLimit.daily.length, validPayload.daily.time.length);
});

test('CoordinatedLocationFetcher debounces rapid location changes, cancels outdated calls, and preserves previous valid data on error', async () => {
  const scheduler = new CoordinatedLocationFetcher<{ label: string }>({ debounceMs: 50 });
  const fetchedCoords: string[] = [];
  const abortedCoords: string[] = [];

  // Simulate 4 rapid coordinate switches inside 50ms debounce window
  const coords = [
    [9.0, 38.7],
    [10.0, 37.5],
    [11.5, 37.3],
    [7.67, 36.83],
  ];

  let finalLabel = '';
  for (const [lat, lon] of coords) {
    scheduler.scheduleFetch({
      lat,
      lon,
      fetcher: async (tLat, tLon, signal) => {
        const tag = `${tLat},${tLon}`;
        fetchedCoords.push(tag);
        signal.addEventListener('abort', () => abortedCoords.push(tag));
        return { okToCache: true, data: { label: tag } };
      },
      onCacheHit: (d) => {
        finalLabel = d.label;
      },
      onStartNetwork: () => {},
      onSuccess: (d) => {
        finalLabel = d.label;
      },
      onError: () => {},
    });
  }

  await new Promise((r) => setTimeout(r, 110));
  assert.deepEqual(fetchedCoords, ['7.67,36.83']);
  assert.equal(finalLabel, '7.67,36.83');
  assert.equal(abortedCoords.length, 0);

  // Forced refresh error preserves previous valid cached response for 7.67,36.83
  let preservedOnErr: { label: string } | null = null;
  scheduler.scheduleFetch({
    lat: 7.67,
    lon: 36.83,
    forceRefresh: true,
    fetcher: async () => {
      throw new Error('HTTP 429');
    },
    onCacheHit: () => {},
    onStartNetwork: () => {},
    onSuccess: () => {},
    onError: (_err, previousValid) => {
      preservedOnErr = previousValid;
    },
  });

  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(preservedOnErr, { label: '7.67,36.83' });
});

test('SPEI and soil moisture outputs remain mathematically identical on valid datasets and incomplete observations are accounted for', () => {
  const payload = buildValidEra5Payload(2001, 2025);
  // Make soil moisture slightly drier in Dec 2025 so z-score is deterministic and non-trivial
  for (let i = payload.daily.time.length - 14; i < payload.daily.time.length; i++) {
    payload.daily.soil_moisture_7_to_28cm_mean[i] = 0.14;
  }

  const parsed = parseOpenMeteoArchive(payload);
  assert.equal(parsed.excludedPartialMonthsCount, 0);

  const spei1 = computeSPEI(parsed.monthly, 1);
  const spei3 = computeSPEI(parsed.monthly, 3);
  const spei6 = computeSPEI(parsed.monthly, 6);
  const soilRoot = computeSoilMoistureAnomaly(parsed.daily, '7-28cm');

  assert.equal(spei1.available, true);
  assert.equal(spei3.available, true);
  assert.equal(spei6.available, true);
  assert.equal(soilRoot.available, true);
  assert.ok(soilRoot.zScore !== null && soilRoot.zScore <= -1.5);
  assert.equal(soilRoot.status, 'Severely dry soil');

  // Verify partial months (<20 valid days) are excluded explicitly without fabricating data
  const truncatedMonth = parsed.monthly.map((m, idx) =>
    idx === parsed.monthly.length - 1 ? { ...m, validDays: 10 } : m
  );
  const speiTruncated = computeSPEI(truncatedMonth, 1, 2025, 12);
  assert.equal(speiTruncated.available, false);
  assert.equal(speiTruncated.missingObservationsCount, 1);

  // Verify rate-limited provider states are NEVER labeled Insufficient data in multi-type assessment
  const spiDummy = computeSPI(
    parsed.monthly.map((m) => ({ year: m.year, month: m.month, precipMm: m.precipMm })),
    3
  );
  const assessment = assessMultiTypeDrought({
    spi1: spiDummy,
    spi3: spiDummy,
    spi6: { ...spiDummy, timescaleMonths: 6 },
    spei1: { ...spei1, available: false, dataState: 'rate_limited', value: null, classification: 'Rate limited' },
    spei3: { ...spei3, available: false, dataState: 'rate_limited', value: null, classification: 'Rate limited' },
    spei6: { ...spei6, available: false, dataState: 'rate_limited', value: null, classification: 'Rate limited' },
    soilRoot: {
      ...soilRoot,
      available: false,
      dataState: 'rate_limited',
      zScore: null,
      status: 'Rate limited',
      reason: 'Open-Meteo HTTP 429',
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
      missingObservationsCount: 0,
      status: 'Insufficient data',
      methodology: 'MODIS',
    },
  });
  assert.equal(assessment.agricultural.status, 'Rate limited');
  assert.equal(assessment.agricultural.dataState, 'rate_limited');
});

test('OpenMeteoForecastManager handles 429 and retains prior valid forecast on failed refresh', async () => {
  let clock = 10_000;
  let shouldFail = false;
  const manager = new OpenMeteoForecastManager({
    ttlMs: 1000,
    nowFn: () => clock,
    retryOptions: {
      maxRetries: 0,
      fetchFn: (async () => {
        if (shouldFail) {
          return new Response(JSON.stringify({ error: true, reason: 'Minutely limit' }), {
            status: 429,
          });
        }
        return new Response(JSON.stringify({ daily: { time: ['2026-12-06'] } }), { status: 200 });
      }) as typeof fetch,
    },
  });

  const first = await manager.getForecast(10.32, 37.76);
  assert.equal(first.state, 'success');

  clock += 5000;
  shouldFail = true;
  const second = await manager.getForecast(10.32, 37.76, true);
  assert.equal(second.state, 'cached');
  assert.equal(second.retainedPreviousValid, true);
  assert.ok(second.payload);
});
