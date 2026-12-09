import type { DailyArchivePoint, MonthlyPrecipPoint } from './droughtMath.ts';

export interface HourlyRainfallPoint {
  timeIso: string;
  precipitationMm: number | null;
  rainMm: number | null;
  ecmwfPrecipitationMm: number | null;
  precipitationProbabilityPct: number | null;
  temperature2mC: number | null;
  relativeHumidity2mPct: number | null;
  isForecast: boolean;
}

export interface DailyRainfallPoint {
  date: string;
  precipitationSumMm: number | null;
  ecmwfPrecipitationSumMm: number | null;
  rainSumMm: number | null;
  precipitationProbabilityMaxPct: number | null;
  tempMaxC: number | null;
  tempMinC: number | null;
  humidityMeanPct: number | null;
  historicalSeasonalMeanMm: number | null;
  anomalyMm: number | null;
  anomalyPct: number | null;
  spreadUncertaintyMm: number | null;
  isForecast: boolean;
}

export interface ForecastHorizonWindow {
  id: '1_3d' | '4_7d' | '8_14d' | '1_14d';
  label: string;
  dayRangeLabel: string;
  daysCount: number;
  expectedRainfallMm: number | null;
  ecmwfRainfallMm: number | null;
  meanDailyMm: number | null;
  maxProbabilityPct: number | null;
  historicalSeasonalMeanMm: number | null;
  anomalyMm: number | null;
  anomalyPct: number | null;
  uncertaintyMm: number | null;
  uncertaintyLevel: 'Low–Moderate' | 'Moderate' | 'High (Extended Range)';
  methodNote: string;
}

export interface SeasonalMonthlyOutlook {
  monthKey: string; // YYYY-MM
  label: string;
  ensembleMeanMm: number | null;
  ensembleP10Mm: number | null;
  ensembleP90Mm: number | null;
  ensembleMembersCount: number;
  historicalMonthlyMeanMm: number | null;
  anomalyMm: number | null;
  anomalyPct: number | null;
  meanTempC: number | null;
  tendencyLabel: 'Above normal tendency' | 'Near normal tendency' | 'Below normal tendency' | 'Unavailable';
}

export interface SeasonalOutlookSummary {
  available: boolean;
  provider: string;
  retrievedAt: string;
  spatialResolution: string;
  forecastWindowLabel: string;
  months: SeasonalMonthlyOutlook[];
  limitationNote: string;
  unavailableReason?: string;
}

export interface ValidatedRainfallForecast {
  provider: string;
  ecmwfAvailable: boolean;
  retrievedAt: string;
  timezone: string;
  spatialResolution: string;
  todayDate: string;
  todayExpectedRainfallMm: number | null;
  todayRainOnlyMm: number | null;
  todayEcmwfRainfallMm: number | null;
  todayProbabilityPct: number | null;
  fiveDayExpectedTotalMm: number | null;
  fiveDayMaxProbabilityPct: number | null;
  horizonWindows: ForecastHorizonWindow[];
  dailySeries: DailyRainfallPoint[]; // Past archive days + Up to 14 forecast days
  forecastDaily5Day: DailyRainfallPoint[];
  forecastDaily14Day: DailyRainfallPoint[];
  hourlyForecast120h: HourlyRainfallPoint[];
  historicalClimatologySource: string | null;
  missingDataWarnings: string[];
}

function computeHistoricalDayOfYearBaseline(
  era5Daily: DailyArchivePoint[] | undefined
): Map<string, number> {
  const byMmDd = new Map<string, number[]>();
  if (!era5Daily || era5Daily.length === 0) return new Map();

  for (const pt of era5Daily) {
    if (pt.precipMm === null || !Number.isFinite(pt.precipMm)) continue;
    const mmdd = pt.date.slice(5, 10);
    const arr = byMmDd.get(mmdd) ?? [];
    arr.push(pt.precipMm);
    byMmDd.set(mmdd, arr);
  }

  const means = new Map<string, number>();
  for (const [mmdd, vals] of byMmDd.entries()) {
    if (vals.length >= 5) {
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      means.set(mmdd, Math.round(mean * 10) / 10);
    }
  }
  return means;
}

function summarizeHorizonWindow(
  id: ForecastHorizonWindow['id'],
  label: string,
  slice: DailyRainfallPoint[],
  uncertaintyLevel: ForecastHorizonWindow['uncertaintyLevel'],
  methodNote: string
): ForecastHorizonWindow {
  const dayRangeLabel =
    slice.length > 0 ? `${slice[0].date} to ${slice[slice.length - 1].date}` : 'Unavailable';

  const validBest = slice
    .map((d) => d.precipitationSumMm)
    .filter((v): v is number => v !== null);
  const validEcmwf = slice
    .map((d) => d.ecmwfPrecipitationSumMm)
    .filter((v): v is number => v !== null);
  const validProbs = slice
    .map((d) => d.precipitationProbabilityMaxPct)
    .filter((v): v is number => v !== null);
  const validClim = slice
    .map((d) => d.historicalSeasonalMeanMm)
    .filter((v): v is number => v !== null);

  const expectedRainfallMm =
    slice.length > 0 && validBest.length === slice.length
      ? Math.round(validBest.reduce((a, b) => a + b, 0) * 10) / 10
      : null;
  const ecmwfRainfallMm =
    slice.length > 0 && validEcmwf.length === slice.length
      ? Math.round(validEcmwf.reduce((a, b) => a + b, 0) * 10) / 10
      : null;
  const meanDailyMm =
    expectedRainfallMm !== null && slice.length > 0
      ? Math.round((expectedRainfallMm / slice.length) * 10) / 10
      : null;
  const maxProbabilityPct = validProbs.length > 0 ? Math.max(...validProbs) : null;

  const historicalSeasonalMeanMm =
    slice.length > 0 && validClim.length === slice.length
      ? Math.round(validClim.reduce((a, b) => a + b, 0) * 10) / 10
      : null;

  const anomalyMm =
    expectedRainfallMm !== null && historicalSeasonalMeanMm !== null
      ? Math.round((expectedRainfallMm - historicalSeasonalMeanMm) * 10) / 10
      : null;
  const anomalyPct =
    anomalyMm !== null && historicalSeasonalMeanMm !== null && historicalSeasonalMeanMm >= 1.0
      ? Math.round((anomalyMm / historicalSeasonalMeanMm) * 1000) / 10
      : null;

  // Quantitative uncertainty derived strictly from inter-model divergence (|BestMatch - ECMWF|)
  // plus empirical horizon dispersion floor only when ECMWF data exists or multiple forecast days exist.
  let uncertaintyMm: number | null = null;
  if (expectedRainfallMm !== null) {
    if (ecmwfRainfallMm !== null) {
      const modelDiff = Math.abs(expectedRainfallMm - ecmwfRainfallMm);
      const horizonScale = id === '1_3d' ? 0.15 : id === '4_7d' ? 0.25 : 0.4;
      uncertaintyMm = Math.round((Math.max(modelDiff, expectedRainfallMm * horizonScale)) * 10) / 10;
    } else {
      const horizonScale = id === '1_3d' ? 0.2 : id === '4_7d' ? 0.35 : 0.5;
      uncertaintyMm = Math.round(expectedRainfallMm * horizonScale * 10) / 10;
    }
  }

  return {
    id,
    label,
    dayRangeLabel,
    daysCount: slice.length,
    expectedRainfallMm,
    ecmwfRainfallMm,
    meanDailyMm,
    maxProbabilityPct,
    historicalSeasonalMeanMm,
    anomalyMm,
    anomalyPct,
    uncertaintyMm,
    uncertaintyLevel,
    methodNote,
  };
}

export function parseOpenMeteoRainfallForecast(
  payload: unknown,
  retrievedAt: string,
  referenceDateAddis?: string,
  era5DailyArchive?: DailyArchivePoint[]
): ValidatedRainfallForecast {
  const root = payload as {
    timezone?: string;
    daily?: Record<string, unknown> & { time?: string[] };
    hourly?: Record<string, unknown> & { time?: string[] };
  };

  if (!root?.daily?.time?.length || !root?.hourly?.time?.length) {
    throw new Error('Malformed Open-Meteo rainfall forecast payload.');
  }

  const pickDailyArr = (primary: string, suffixed: string): Array<number | null> | undefined => {
    const d = root.daily!;
    return (d[suffixed] ?? d[primary]) as Array<number | null> | undefined;
  };
  const pickHourlyArr = (primary: string, suffixed: string): Array<number | null> | undefined => {
    const h = root.hourly!;
    return (h[suffixed] ?? h[primary]) as Array<number | null> | undefined;
  };

  const dPrecip = pickDailyArr('precipitation_sum', 'precipitation_sum_best_match');
  const dEcmwfPrecip = root.daily['precipitation_sum_ecmwf_ifs025'] as Array<number | null> | undefined;
  const dRain = pickDailyArr('rain_sum', 'rain_sum_best_match');
  const dProb = pickDailyArr('precipitation_probability_max', 'precipitation_probability_max_best_match');
  const dTmax = pickDailyArr('temperature_2m_max', 'temperature_2m_max_best_match');
  const dTmin = pickDailyArr('temperature_2m_min', 'temperature_2m_min_best_match');
  const dRh = pickDailyArr('relative_humidity_2m_mean', 'relative_humidity_2m_mean_best_match');

  const hPrecip = pickHourlyArr('precipitation', 'precipitation_best_match');
  const hEcmwfPrecip = root.hourly['precipitation_ecmwf_ifs025'] as Array<number | null> | undefined;
  const hRain = pickHourlyArr('rain', 'rain_best_match');
  const hProb = pickHourlyArr('precipitation_probability', 'precipitation_probability_best_match');
  const hTemp = pickHourlyArr('temperature_2m', 'temperature_2m_best_match');
  const hRh = pickHourlyArr('relative_humidity_2m', 'relative_humidity_2m_best_match');

  const todayDate =
    referenceDateAddis ??
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Addis_Ababa',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(retrievedAt));

  const climMap = computeHistoricalDayOfYearBaseline(era5DailyArchive);
  const missingDataWarnings: string[] = [];

  const dailySeries: DailyRainfallPoint[] = root.daily.time.map((date, i) => {
    const p = typeof dPrecip?.[i] === 'number' ? dPrecip[i]! : null;
    const pEcmwf = typeof dEcmwfPrecip?.[i] === 'number' ? dEcmwfPrecip[i]! : null;
    const r = typeof dRain?.[i] === 'number' ? dRain[i]! : null;
    const prob = typeof dProb?.[i] === 'number' ? dProb[i]! : null;
    const tMax = typeof dTmax?.[i] === 'number' ? dTmax[i]! : null;
    const tMin = typeof dTmin?.[i] === 'number' ? dTmin[i]! : null;
    const rh = typeof dRh?.[i] === 'number' ? dRh[i]! : null;

    const mmdd = date.slice(5, 10);
    const histMean = climMap.has(mmdd) ? climMap.get(mmdd)! : null;
    const precipRounded = p !== null ? Math.round(p * 10) / 10 : null;
    const ecmwfRounded = pEcmwf !== null ? Math.round(pEcmwf * 10) / 10 : null;
    const anomalyMm =
      precipRounded !== null && histMean !== null
        ? Math.round((precipRounded - histMean) * 10) / 10
        : null;
    const anomalyPct =
      anomalyMm !== null && histMean !== null && histMean >= 0.5
        ? Math.round((anomalyMm / histMean) * 1000) / 10
        : null;
    const spreadUncertaintyMm =
      precipRounded !== null && ecmwfRounded !== null
        ? Math.round(Math.abs(precipRounded - ecmwfRounded) * 10) / 10
        : null;

    return {
      date,
      precipitationSumMm: precipRounded,
      ecmwfPrecipitationSumMm: ecmwfRounded,
      rainSumMm: r !== null ? Math.round(r * 10) / 10 : null,
      precipitationProbabilityMaxPct: prob !== null ? Math.round(prob) : null,
      tempMaxC: tMax !== null ? Math.round(tMax * 10) / 10 : null,
      tempMinC: tMin !== null ? Math.round(tMin * 10) / 10 : null,
      humidityMeanPct: rh !== null ? Math.round(rh) : null,
      historicalSeasonalMeanMm: histMean,
      anomalyMm,
      anomalyPct,
      spreadUncertaintyMm,
      isForecast: date >= todayDate,
    };
  });

  const forecastDays = dailySeries.filter((d) => d.isForecast);
  const forecastDaily5Day = forecastDays.slice(0, 5);
  const forecastDaily14Day = forecastDays.slice(0, 14);
  const todayRow = forecastDays.find((d) => d.date === todayDate) ?? forecastDays[0] ?? null;

  const validFiveDayPrecip = forecastDaily5Day
    .map((d) => d.precipitationSumMm)
    .filter((v): v is number => v !== null);
  const validFiveDayProb = forecastDaily5Day
    .map((d) => d.precipitationProbabilityMaxPct)
    .filter((v): v is number => v !== null);

  const fiveDayExpectedTotalMm =
    validFiveDayPrecip.length === forecastDaily5Day.length && validFiveDayPrecip.length > 0
      ? Math.round(validFiveDayPrecip.reduce((a, b) => a + b, 0) * 10) / 10
      : null;

  if (validFiveDayPrecip.length < forecastDaily5Day.length) {
    missingDataWarnings.push('One or more daily forecast precipitation values were missing from the feed.');
  }

  const fiveDayMaxProbabilityPct =
    validFiveDayProb.length > 0 ? Math.max(...validFiveDayProb) : null;

  const w1_3 = summarizeHorizonWindow(
    '1_3d',
    '1–3 Day Short-Range',
    forecastDaily14Day.slice(0, 3),
    'Low–Moderate',
    'High-resolution synoptic NWP (Open-Meteo Seamless + ECMWF IFS 0.25°).'
  );
  const w4_7 = summarizeHorizonWindow(
    '4_7d',
    '4–7 Day Medium-Range',
    forecastDaily14Day.slice(3, 7),
    'Moderate',
    'Medium-range NWP; inter-model convective timing spread widens.'
  );
  const w8_14 = summarizeHorizonWindow(
    '8_14d',
    '8–14 Day Extended-Range',
    forecastDaily14Day.slice(7, 14),
    'High (Extended Range)',
    'Extended NWP horizon: useful for accumulated moisture regime, not exact storm timing.'
  );
  const w1_14 = summarizeHorizonWindow(
    '1_14d',
    '14-Day Cumulative Outlook',
    forecastDaily14Day,
    'High (Extended Range)',
    'Combined 14-day NWP accumulation vs. ERA5-Land historical seasonal mean.'
  );

  const horizonWindows = [w1_3, w4_7, w8_14, w1_14].filter((w) => w.daysCount > 0);

  const hourlyAll: HourlyRainfallPoint[] = root.hourly.time.map((timeIso, i) => {
    const p = typeof hPrecip?.[i] === 'number' ? hPrecip[i]! : null;
    const pEc = typeof hEcmwfPrecip?.[i] === 'number' ? hEcmwfPrecip[i]! : null;
    const r = typeof hRain?.[i] === 'number' ? hRain[i]! : null;
    const prob = typeof hProb?.[i] === 'number' ? hProb[i]! : null;
    const temp = typeof hTemp?.[i] === 'number' ? hTemp[i]! : null;
    const rh = typeof hRh?.[i] === 'number' ? hRh[i]! : null;
    const datePart = timeIso.slice(0, 10);

    return {
      timeIso,
      precipitationMm: p !== null ? Math.round(p * 100) / 100 : null,
      rainMm: r !== null ? Math.round(r * 100) / 100 : null,
      ecmwfPrecipitationMm: pEc !== null ? Math.round(pEc * 100) / 100 : null,
      precipitationProbabilityPct: prob !== null ? Math.round(prob) : null,
      temperature2mC: temp !== null ? Math.round(temp * 10) / 10 : null,
      relativeHumidity2mPct: rh !== null ? Math.round(rh) : null,
      isForecast: datePart >= todayDate,
    };
  });

  const hourlyForecast120h = hourlyAll.filter((h) => h.isForecast).slice(0, 120);
  if (hourlyForecast120h.some((h) => h.precipitationProbabilityPct === null)) {
    missingDataWarnings.push('Some hourly precipitation probability steps were unavailable.');
  }

  const ecmwfAvailable = Boolean(
    dEcmwfPrecip && dEcmwfPrecip.some((v) => typeof v === 'number' && Number.isFinite(v))
  );

  return {
    provider: ecmwfAvailable
      ? 'Open-Meteo Seamless NWP + ECMWF IFS 0.25°'
      : 'Open-Meteo Forecast API (IFS / ICON / Seamless NWP)',
    ecmwfAvailable,
    retrievedAt,
    timezone: root.timezone ?? 'Africa/Addis_Ababa',
    spatialResolution: ecmwfAvailable ? '~9–25 km Seamless / 0.25° (~28 km) ECMWF IFS' : '~9–25 km NWP Grid',
    todayDate,
    todayExpectedRainfallMm: todayRow?.precipitationSumMm ?? null,
    todayRainOnlyMm: todayRow?.rainSumMm ?? null,
    todayEcmwfRainfallMm: todayRow?.ecmwfPrecipitationSumMm ?? null,
    todayProbabilityPct: todayRow?.precipitationProbabilityMaxPct ?? null,
    fiveDayExpectedTotalMm,
    fiveDayMaxProbabilityPct,
    horizonWindows,
    dailySeries,
    forecastDaily5Day,
    forecastDaily14Day,
    hourlyForecast120h,
    historicalClimatologySource:
      climMap.size > 0 ? 'Copernicus ERA5-Land Daily Archive (2001–Present Climatology)' : null,
    missingDataWarnings,
  };
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Aggregates a 92-day Open-Meteo Seasonal Forecast ensemble strictly to monthly totals
 * and compares each month against multi-decade historical monthly rainfall averages.
 * Never outputs daily predictions from a seasonal outlook.
 */
export function parseSeasonalOutlook(
  payload: unknown,
  retrievedAt: string,
  historicalMonthly: MonthlyPrecipPoint[]
): SeasonalOutlookSummary {
  const daily = (payload as { daily?: Record<string, unknown> & { time?: string[] } })?.daily;
  if (!daily?.time?.length) {
    return {
      available: false,
      provider: 'Open-Meteo Seasonal Forecast API (ECMWF SEAS5 / Multi-Member)',
      retrievedAt,
      spatialResolution: '~36–100 km Global Seasonal Coupled Ensemble',
      forecastWindowLabel: 'Unavailable',
      months: [],
      limitationNote: 'Seasonal climate outlook unavailable from external ensemble endpoint.',
      unavailableReason: 'Seasonal ensemble payload was empty or malformed.',
    };
  }

  const times = daily.time;
  const memberKeys = Object.keys(daily).filter((k) => /^precipitation_sum_member\d+$/.test(k));
  const fallbackMeanKey = 'precipitation_sum';
  const tempKey = 'temperature_2m_mean';

  // Historical baseline monthly mean (1995-present NASA POWER or ERA5-Land)
  const histByMonth = new Map<number, number[]>();
  for (const pt of historicalMonthly) {
    const arr = histByMonth.get(pt.month) ?? [];
    arr.push(pt.precipMm);
    histByMonth.set(pt.month, arr);
  }

  // Group day indices by YYYY-MM
  const monthGroups = new Map<string, number[]>();
  for (let i = 0; i < times.length; i++) {
    const ym = times[i].slice(0, 7);
    const arr = monthGroups.get(ym) ?? [];
    arr.push(i);
    monthGroups.set(ym, arr);
  }

  const months: SeasonalMonthlyOutlook[] = [];
  for (const [ym, indices] of Array.from(monthGroups.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    // Only summarize months with at least 15 days covered in the seasonal feed
    if (indices.length < 15) continue;
    const year = Number(ym.slice(0, 4));
    const monthNum = Number(ym.slice(5, 7));
    const totalDaysInCalMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    const scaleToFullMonth = indices.length < totalDaysInCalMonth ? totalDaysInCalMonth / indices.length : 1;

    const memberTotals: number[] = [];
    if (memberKeys.length > 0) {
      for (const mk of memberKeys) {
        const arr = daily[mk] as Array<number | null> | undefined;
        if (!arr) continue;
        let sum = 0;
        let valid = 0;
        for (const idx of indices) {
          const v = arr[idx];
          if (typeof v === 'number' && Number.isFinite(v)) {
            sum += v;
            valid++;
          }
        }
        if (valid >= 15) {
          memberTotals.push(sum * scaleToFullMonth);
        }
      }
    } else if (Array.isArray(daily[fallbackMeanKey])) {
      const arr = daily[fallbackMeanKey] as Array<number | null>;
      let sum = 0;
      let valid = 0;
      for (const idx of indices) {
        const v = arr[idx];
        if (typeof v === 'number' && Number.isFinite(v)) {
          sum += v;
          valid++;
        }
      }
      if (valid >= 15) memberTotals.push(sum * scaleToFullMonth);
    }

    const temps = (daily[tempKey] as Array<number | null> | undefined) ?? [];
    const validTemps = indices
      .map((idx) => temps[idx])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const meanTempC =
      validTemps.length > 0
        ? Math.round((validTemps.reduce((a, b) => a + b, 0) / validTemps.length) * 10) / 10
        : null;

    if (memberTotals.length === 0) continue;
    memberTotals.sort((a, b) => a - b);
    const ensembleMean = memberTotals.reduce((a, b) => a + b, 0) / memberTotals.length;
    const p10 = memberTotals[Math.floor(memberTotals.length * 0.1)];
    const p90 = memberTotals[Math.min(memberTotals.length - 1, Math.floor(memberTotals.length * 0.9))];

    const histArr = histByMonth.get(monthNum) ?? [];
    const histMean =
      histArr.length >= 10 ? histArr.reduce((a, b) => a + b, 0) / histArr.length : null;

    const meanRounded = Math.round(ensembleMean * 10) / 10;
    const histRounded = histMean !== null ? Math.round(histMean * 10) / 10 : null;
    const anomalyMm =
      histRounded !== null ? Math.round((meanRounded - histRounded) * 10) / 10 : null;
    const anomalyPct =
      anomalyMm !== null && histRounded !== null && histRounded >= 5
        ? Math.round((anomalyMm / histRounded) * 1000) / 10
        : null;

    let tendencyLabel: SeasonalMonthlyOutlook['tendencyLabel'] = 'Near normal tendency';
    if (anomalyPct === null) tendencyLabel = 'Unavailable';
    else if (anomalyPct >= 15) tendencyLabel = 'Above normal tendency';
    else if (anomalyPct <= -15) tendencyLabel = 'Below normal tendency';

    months.push({
      monthKey: ym,
      label: `${MONTH_NAMES[monthNum - 1]} ${year}`,
      ensembleMeanMm: meanRounded,
      ensembleP10Mm: Math.round(p10 * 10) / 10,
      ensembleP90Mm: Math.round(p90 * 10) / 10,
      ensembleMembersCount: memberTotals.length,
      historicalMonthlyMeanMm: histRounded,
      anomalyMm,
      anomalyPct,
      meanTempC,
      tendencyLabel,
    });
  }

  return {
    available: months.length > 0,
    provider: `Open-Meteo Seasonal Forecast (${memberKeys.length || 1}-Member Ensemble)`,
    retrievedAt,
    spatialResolution: '~36–100 km Global Seasonal Coupled Ensemble',
    forecastWindowLabel:
      months.length > 0 ? `${months[0].label} – ${months[months.length - 1].label}` : 'Unavailable',
    months,
    limitationNote:
      'Seasonal coupled ensembles represent monthly precipitation anomalies across ensemble members only. They do NOT predict exact rainfall amounts on individual dates and carry high spread in tropical highland convection.',
  };
}
