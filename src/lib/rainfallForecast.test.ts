import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOpenMeteoRainfallForecast } from './rainfallForecast';

test('parseOpenMeteoRainfallForecast separates past archive days from forecast days and preserves missing nulls', () => {
  const mockPayload = {
    timezone: 'Africa/Addis_Ababa',
    daily: {
      time: ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'],
      precipitation_sum: [4.2, 12.5, 6.0, 0.0, 2.5, 8.1],
      rain_sum: [4.2, 12.5, 6.0, 0.0, 2.5, 8.1],
      precipitation_probability_max: [60, 85, 55, 10, 30, 75],
      temperature_2m_max: [21, 20, 22, 24, 23, 21],
      temperature_2m_min: [10, 11, 10, 9, 10, 11],
      relative_humidity_2m_mean: [72, 80, 68, 52, 60, 74],
    },
    hourly: {
      time: ['2026-12-05T23:00', '2026-12-06T00:00', '2026-12-06T01:00'],
      precipitation: [0.2, 1.4, null],
      rain: [0.2, 1.4, null],
      precipitation_probability: [40, 80, null],
      temperature_2m: [14.2, 13.8, 13.5],
      relative_humidity_2m: [75, 82, 84],
    },
  };

  const parsed = parseOpenMeteoRainfallForecast(mockPayload, '2026-12-06T05:30:00Z', '2026-12-06');
  assert.equal(parsed.dailySeries[0].isForecast, false); // 2026-12-05
  assert.equal(parsed.dailySeries[1].isForecast, true); // 2026-12-06
  assert.equal(parsed.todayExpectedRainfallMm, 12.5);
  assert.equal(parsed.todayProbabilityPct, 85);
  assert.equal(parsed.forecastDaily5Day.length, 5);
  assert.equal(parsed.fiveDayExpectedTotalMm, 29.1);
  assert.equal(parsed.hourlyForecast120h.length, 2);
  assert.equal(parsed.hourlyForecast120h[1].precipitationMm, null);
  assert.ok(parsed.missingDataWarnings.length >= 1);
});
