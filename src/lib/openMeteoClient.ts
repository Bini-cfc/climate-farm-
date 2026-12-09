import { parseOpenMeteoArchive, type DailyArchivePoint, type MonthlyWaterBalancePoint } from './droughtMath.ts';

export type ProviderAvailabilityState =
  | 'success'
  | 'cached'
  | 'rate_limited'
  | 'insufficient_data'
  | 'service_unavailable';

export type CacheBucketState = 'complete' | 'partial' | 'failed' | 'rate_limited';

export interface Era5DatasetCompleteness {
  totalDailySteps: number;
  validWaterBalanceDays: number;
  missingWaterBalanceDays: number;
  validSoilTopDays: number;
  missingSoilTopDays: number;
  validSoilRootDays: number;
  missingSoilRootDays: number;
  completeMonthsCount: number;
  excludedPartialMonthsCount: number;
  distinctWaterBalanceYears: number;
  distinctSoilYears: number;
  hasCompleteWaterBalanceBaseline: boolean;
  hasCompleteSoilBaseline: boolean;
  completenessState: 'complete' | 'partial' | 'empty';
  summaryNote: string;
}

export interface Era5FetchResult {
  state: ProviderAvailabilityState;
  cacheState: CacheBucketState;
  daily: DailyArchivePoint[];
  monthly: MonthlyWaterBalancePoint[];
  completeness: Era5DatasetCompleteness;
  retrievedAt: string;
  cachedAt: string | null;
  retryAfterMs: number | null;
  errorMessage: string | null;
  retainedPreviousValid: boolean;
}

export class OpenMeteoHttpError extends Error {
  readonly statusCode: number;
  readonly isRateLimit: boolean;
  readonly retryAfterMs: number | null;
  readonly providerReason: string | null;

  constructor(
    message: string,
    options: {
      statusCode: number;
      isRateLimit: boolean;
      retryAfterMs: number | null;
      providerReason?: string | null;
    }
  ) {
    super(message);
    this.name = 'OpenMeteoHttpError';
    this.statusCode = options.statusCode;
    this.isRateLimit = options.isRateLimit;
    this.retryAfterMs = options.retryAfterMs;
    this.providerReason = options.providerReason ?? null;
  }
}

/**
 * Parses an HTTP Retry-After header (seconds or HTTP date) into milliseconds.
 */
export function parseRetryAfterMs(headerValue: string | null | undefined, nowMs = Date.now()): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;

  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }

  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    return Math.max(0, parsedDate - nowMs);
  }
  return null;
}

/**
 * Validates ERA5-Land historical archive completeness without fabricating missing data.
 */
export function validateEra5Completeness(parsed: {
  daily: DailyArchivePoint[];
  monthly: MonthlyWaterBalancePoint[];
  excludedPartialMonthsCount?: number;
}): Era5DatasetCompleteness {
  const { daily, monthly } = parsed;
  const totalDailySteps = daily.length;

  if (totalDailySteps === 0) {
    return {
      totalDailySteps: 0,
      validWaterBalanceDays: 0,
      missingWaterBalanceDays: 0,
      validSoilTopDays: 0,
      missingSoilTopDays: 0,
      validSoilRootDays: 0,
      missingSoilRootDays: 0,
      completeMonthsCount: 0,
      excludedPartialMonthsCount: 0,
      distinctWaterBalanceYears: 0,
      distinctSoilYears: 0,
      hasCompleteWaterBalanceBaseline: false,
      hasCompleteSoilBaseline: false,
      completenessState: 'empty',
      summaryNote: 'ERA5-Land returned zero daily records for these coordinates.',
    };
  }

  let validWaterBalanceDays = 0;
  let validSoilTopDays = 0;
  let validSoilRootDays = 0;
  const soilYears = new Set<number>();

  for (const d of daily) {
    if (d.precipMm !== null && d.et0Mm !== null) {
      validWaterBalanceDays += 1;
    }
    if (d.soilMoisture0To7 !== null) {
      validSoilTopDays += 1;
    }
    if (d.soilMoisture7To28 !== null) {
      validSoilRootDays += 1;
      soilYears.add(Number(d.date.slice(0, 4)));
    }
  }

  const waterBalanceYears = new Set(monthly.map((m) => m.year));
  const missingWaterBalanceDays = totalDailySteps - validWaterBalanceDays;
  const missingSoilTopDays = totalDailySteps - validSoilTopDays;
  const missingSoilRootDays = totalDailySteps - validSoilRootDays;
  const excludedPartialMonthsCount = parsed.excludedPartialMonthsCount ?? 0;

  const hasCompleteWaterBalanceBaseline = waterBalanceYears.size >= 15 && monthly.length >= 180;
  const hasCompleteSoilBaseline = soilYears.size >= 11 && validSoilRootDays >= 365;

  const completenessState: Era5DatasetCompleteness['completenessState'] =
    hasCompleteWaterBalanceBaseline && hasCompleteSoilBaseline
      ? 'complete'
      : validWaterBalanceDays > 0 || validSoilRootDays > 0
        ? 'partial'
        : 'empty';

  const noteParts: string[] = [
    `${totalDailySteps} daily reanalysis steps (${waterBalanceYears.size} yrs P−ET₀, ${soilYears.size} yrs root-zone soil moisture)`,
  ];
  if (missingWaterBalanceDays > 0) {
    noteParts.push(`${missingWaterBalanceDays} day(s) missing P or ET₀`);
  }
  if (missingSoilRootDays > 0) {
    noteParts.push(`${missingSoilRootDays} day(s) missing root-zone soil moisture`);
  }
  if (excludedPartialMonthsCount > 0) {
    noteParts.push(`${excludedPartialMonthsCount} partial month(s) (<20 valid days) excluded from SPEI`);
  }

  return {
    totalDailySteps,
    validWaterBalanceDays,
    missingWaterBalanceDays,
    validSoilTopDays,
    missingSoilTopDays,
    validSoilRootDays,
    missingSoilRootDays,
    completeMonthsCount: monthly.length,
    excludedPartialMonthsCount,
    distinctWaterBalanceYears: waterBalanceYears.size,
    distinctSoilYears: soilYears.size,
    hasCompleteWaterBalanceBaseline,
    hasCompleteSoilBaseline,
    completenessState,
    summaryNote: noteParts.join(' · ') + '.',
  };
}

export interface RetryFetchOptions {
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxRetryWaitMs?: number;
  headers?: Record<string, string>;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
  randomFn?: () => number;
  nowFn?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Fetches JSON with explicit HTTP 429 detection, Retry-After header support,
 * bounded exponential backoff with jitter, and fail-fast protection when
 * upstream minutely cooldown exceeds maxRetryWaitMs.
 */
export async function fetchOpenMeteoJsonWithRetry(
  url: string,
  options: RetryFetchOptions = {}
): Promise<unknown> {
  const timeoutMs = options.timeoutMs ?? 12000;
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 700;
  const maxRetryWaitMs = options.maxRetryWaitMs ?? 6000;
  const fetchFn = options.fetchFn ?? fetch;
  const sleepFn = options.sleepFn ?? defaultSleep;
  const randomFn = options.randomFn ?? Math.random;
  const nowFn = options.nowFn ?? Date.now;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const resp = await fetchFn(url, {
        signal: controller.signal,
        headers: options.headers,
      });

      if (resp.status === 429) {
        const retryHeaderMs = parseRetryAfterMs(resp.headers?.get?.('retry-after') ?? null, nowFn());
        let providerReason: string | null = null;
        try {
          const body = (await resp.json()) as { reason?: string; error?: boolean };
          if (body?.reason) providerReason = body.reason;
        } catch {
          // Non-JSON 429 body
        }

        const isMinutelyLimit =
          typeof providerReason === 'string' &&
          providerReason.toLowerCase().includes('minutely');

        const effectiveRetryMs =
          retryHeaderMs ?? (isMinutelyLimit ? 60_000 : null);

        // If Retry-After exceeds what a synchronous UI request should block for,
        // or retries are exhausted, fail immediately without spamming upstream.
        if (
          attempt >= maxRetries ||
          (effectiveRetryMs !== null && effectiveRetryMs > maxRetryWaitMs)
        ) {
          throw new OpenMeteoHttpError(
            providerReason
              ? `Open-Meteo rate limit exceeded (${providerReason}).`
              : 'Open-Meteo API temporarily restricting requests (HTTP 429).',
            {
              statusCode: 429,
              isRateLimit: true,
              retryAfterMs: effectiveRetryMs ?? 60_000,
              providerReason,
            }
          );
        }

        const jitter = Math.round(randomFn() * 250);
        const waitMs = (effectiveRetryMs ?? baseDelayMs * Math.pow(2, attempt)) + jitter;
        await sleepFn(waitMs);
        continue;
      }

      if (!resp.ok) {
        const err = new OpenMeteoHttpError(`Open-Meteo HTTP ${resp.status}`, {
          statusCode: resp.status,
          isRateLimit: false,
          retryAfterMs: null,
        });
        // Do not retry 4xx client errors (except 429 handled above)
        if (resp.status >= 400 && resp.status < 500) {
          throw err;
        }
        lastError = err;
        if (attempt < maxRetries) {
          const jitter = Math.round(randomFn() * 250);
          await sleepFn(baseDelayMs * Math.pow(2, attempt) + jitter);
          continue;
        }
        throw err;
      }

      const payload = await resp.json();
      return payload;
    } catch (err) {
      if (err instanceof OpenMeteoHttpError) {
        if (err.isRateLimit || (err.statusCode >= 400 && err.statusCode < 500)) {
          throw err;
        }
        lastError = err;
      } else {
        lastError = err instanceof Error ? err : new Error('Open-Meteo request failed');
      }

      if (attempt >= maxRetries) {
        throw lastError;
      }

      const jitter = Math.round(randomFn() * 200);
      await sleepFn(baseDelayMs * Math.pow(2, attempt) + jitter);
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error('Open-Meteo request failed');
}

interface CompleteEra5CacheEntry {
  timestamp: number;
  retrievedAt: string;
  daily: DailyArchivePoint[];
  monthly: MonthlyWaterBalancePoint[];
  completeness: Era5DatasetCompleteness;
}

interface NonCompleteStatusEntry {
  cacheState: 'partial' | 'failed' | 'rate_limited';
  timestamp: number;
  ttlMs: number;
  retryAfterMs: number | null;
  errorMessage: string;
  daily?: DailyArchivePoint[];
  monthly?: MonthlyWaterBalancePoint[];
  completeness?: Era5DatasetCompleteness;
}

export interface Era5ManagerConfig {
  completeTtlMs?: number;
  partialTtlMs?: number;
  failedTtlMs?: number;
  defaultRateLimitCooldownMs?: number;
  retryOptions?: RetryFetchOptions;
  nowFn?: () => number;
}

export const ERA5_REQUIRED_VARIABLES =
  'precipitation_sum,et0_fao_evapotranspiration,soil_moisture_0_to_7cm_mean,soil_moisture_7_to_28cm_mean';

/**
 * Manages Open-Meteo ERA5-Land historical archive requests with:
 * - Separate cache buckets for complete, partial, failed, and rate-limited states
 * - Retention of previous valid datasets across failed/rate-limited refresh attempts
 * - In-flight request deduplication for identical coordinates, date ranges, and variables
 * - Upstream rate-limit cooldown guard so rapid requests do not hammer Open-Meteo during 429
 */
export class OpenMeteoEra5Manager {
  private readonly completeCache = new Map<string, CompleteEra5CacheEntry>();
  private readonly statusCache = new Map<string, NonCompleteStatusEntry>();
  private readonly inFlight = new Map<string, Promise<Era5FetchResult>>();
  private globalRateLimitUntil = 0;

  private readonly completeTtlMs: number;
  private readonly partialTtlMs: number;
  private readonly failedTtlMs: number;
  private readonly defaultRateLimitCooldownMs: number;
  private readonly retryOptions: RetryFetchOptions;
  private readonly nowFn: () => number;

  constructor(config: Era5ManagerConfig = {}) {
    this.completeTtlMs = config.completeTtlMs ?? 6 * 60 * 60 * 1000; // 6 hours for historical archive
    this.partialTtlMs = config.partialTtlMs ?? 2 * 60 * 1000; // 2 minutes
    this.failedTtlMs = config.failedTtlMs ?? 20 * 1000; // 20 seconds
    this.defaultRateLimitCooldownMs = config.defaultRateLimitCooldownMs ?? 45 * 1000;
    this.retryOptions = config.retryOptions ?? {};
    this.nowFn = config.nowFn ?? Date.now;
  }

  static buildCacheKey(
    lat: number,
    lon: number,
    startDate: string,
    endDate: string,
    variables = ERA5_REQUIRED_VARIABLES
  ): string {
    return `${lat.toFixed(3)},${lon.toFixed(3)}|${startDate}..${endDate}|${variables}`;
  }

  getCacheSnapshot(key: string) {
    return {
      hasComplete: this.completeCache.has(key),
      completeEntry: this.completeCache.get(key) ?? null,
      statusEntry: this.statusCache.get(key) ?? null,
      inFlightCount: this.inFlight.size,
      globalRateLimitRemainingMs: Math.max(0, this.globalRateLimitUntil - this.nowFn()),
    };
  }

  async getArchiveData(params: {
    lat: number;
    lon: number;
    startDate: string;
    endDate: string;
    variables?: string;
    forceRefresh?: boolean;
  }): Promise<Era5FetchResult> {
    const variables = params.variables ?? ERA5_REQUIRED_VARIABLES;
    const key = OpenMeteoEra5Manager.buildCacheKey(
      params.lat,
      params.lon,
      params.startDate,
      params.endDate,
      variables
    );
    const now = this.nowFn();

    // 1. Fresh complete dataset cache check
    const existingComplete = this.completeCache.get(key);
    if (
      existingComplete &&
      !params.forceRefresh &&
      now - existingComplete.timestamp < this.completeTtlMs
    ) {
      return {
        state: 'cached',
        cacheState: 'complete',
        daily: existingComplete.daily,
        monthly: existingComplete.monthly,
        completeness: existingComplete.completeness,
        retrievedAt: existingComplete.retrievedAt,
        cachedAt: existingComplete.retrievedAt,
        retryAfterMs: null,
        errorMessage: null,
        retainedPreviousValid: false,
      };
    }

    // 2. Deduplicate simultaneous requests for identical coordinates/range/variables
    const pending = this.inFlight.get(key);
    if (pending) {
      return pending;
    }

    // 3. Respect active global Open-Meteo Archive rate-limit cooldown
    if (now < this.globalRateLimitUntil) {
      const remainingMs = this.globalRateLimitUntil - now;
      if (existingComplete) {
        return {
          state: 'cached',
          cacheState: 'complete',
          daily: existingComplete.daily,
          monthly: existingComplete.monthly,
          completeness: existingComplete.completeness,
          retrievedAt: existingComplete.retrievedAt,
          cachedAt: existingComplete.retrievedAt,
          retryAfterMs: remainingMs,
          errorMessage: `Live refresh temporarily rate-limited by Open-Meteo (retry in ${Math.ceil(remainingMs / 1000)}s); showing previously retrieved valid dataset.`,
          retainedPreviousValid: true,
        };
      }
      return {
        state: 'rate_limited',
        cacheState: 'rate_limited',
        daily: [],
        monthly: [],
        completeness: validateEra5Completeness({ daily: [], monthly: [] }),
        retrievedAt: new Date(now).toISOString(),
        cachedAt: null,
        retryAfterMs: remainingMs,
        errorMessage: `Open-Meteo Historical Archive API temporarily restricting requests (retry in ${Math.ceil(remainingMs / 1000)}s).`,
        retainedPreviousValid: false,
      };
    }

    // 4. Short-lived cooldown for non-complete cache states (never overwrites completeCache)
    const existingStatus = this.statusCache.get(key);
    if (
      existingStatus &&
      !params.forceRefresh &&
      now - existingStatus.timestamp < existingStatus.ttlMs
    ) {
      if (existingComplete) {
        return {
          state: 'cached',
          cacheState: 'complete',
          daily: existingComplete.daily,
          monthly: existingComplete.monthly,
          completeness: existingComplete.completeness,
          retrievedAt: existingComplete.retrievedAt,
          cachedAt: existingComplete.retrievedAt,
          retryAfterMs: existingStatus.retryAfterMs,
          errorMessage: existingStatus.errorMessage,
          retainedPreviousValid: true,
        };
      }
      return {
        state:
          existingStatus.cacheState === 'rate_limited'
            ? 'rate_limited'
            : existingStatus.cacheState === 'partial'
              ? 'insufficient_data'
              : 'service_unavailable',
        cacheState: existingStatus.cacheState,
        daily: existingStatus.daily ?? [],
        monthly: existingStatus.monthly ?? [],
        completeness:
          existingStatus.completeness ?? validateEra5Completeness({ daily: [], monthly: [] }),
        retrievedAt: new Date(existingStatus.timestamp).toISOString(),
        cachedAt: null,
        retryAfterMs: existingStatus.retryAfterMs,
        errorMessage: existingStatus.errorMessage,
        retainedPreviousValid: false,
      };
    }

    // 5. Execute deduplicated upstream fetch
    const url =
      `https://archive-api.open-meteo.com/v1/archive?latitude=${params.lat.toFixed(4)}&longitude=${params.lon.toFixed(4)}` +
      `&start_date=${params.startDate}&end_date=${params.endDate}` +
      `&daily=${variables}&timezone=Africa%2FAddis_Ababa`;

    const promise = (async (): Promise<Era5FetchResult> => {
      const fetchNow = this.nowFn();
      const retrievedAt = new Date(fetchNow).toISOString();
      try {
        const rawPayload = await fetchOpenMeteoJsonWithRetry(url, {
          timeoutMs: 12000,
          ...this.retryOptions,
          nowFn: this.nowFn,
        });

        const parsed = parseOpenMeteoArchive(rawPayload);
        const completeness = validateEra5Completeness(parsed);

        if (completeness.completenessState === 'complete') {
          this.completeCache.set(key, {
            timestamp: this.nowFn(),
            retrievedAt,
            daily: parsed.daily,
            monthly: parsed.monthly,
            completeness,
          });
          this.statusCache.delete(key);

          return {
            state: 'success',
            cacheState: 'complete',
            daily: parsed.daily,
            monthly: parsed.monthly,
            completeness,
            retrievedAt,
            cachedAt: null,
            retryAfterMs: null,
            errorMessage: null,
            retainedPreviousValid: false,
          };
        }

        // Partial or genuinely empty response: NEVER overwrite completeCache
        const partialMsg =
          completeness.completenessState === 'empty'
            ? 'Open-Meteo ERA5-Land returned no climate observations for these coordinates.'
            : `ERA5-Land baseline incomplete: ${completeness.summaryNote}`;

        this.statusCache.set(key, {
          cacheState: 'partial',
          timestamp: this.nowFn(),
          ttlMs: this.partialTtlMs,
          retryAfterMs: null,
          errorMessage: partialMsg,
          daily: parsed.daily,
          monthly: parsed.monthly,
          completeness,
        });

        if (existingComplete) {
          return {
            state: 'cached',
            cacheState: 'complete',
            daily: existingComplete.daily,
            monthly: existingComplete.monthly,
            completeness: existingComplete.completeness,
            retrievedAt: existingComplete.retrievedAt,
            cachedAt: existingComplete.retrievedAt,
            retryAfterMs: null,
            errorMessage: `Refresh returned incomplete observations; retaining previously validated dataset.`,
            retainedPreviousValid: true,
          };
        }

        return {
          state: 'insufficient_data',
          cacheState: 'partial',
          daily: parsed.daily,
          monthly: parsed.monthly,
          completeness,
          retrievedAt,
          cachedAt: null,
          retryAfterMs: null,
          errorMessage: partialMsg,
          retainedPreviousValid: false,
        };
      } catch (err) {
        const isRateLimit = err instanceof OpenMeteoHttpError && err.isRateLimit;
        const retryAfterMs =
          err instanceof OpenMeteoHttpError && err.retryAfterMs !== null
            ? err.retryAfterMs
            : isRateLimit
              ? this.defaultRateLimitCooldownMs
              : null;

        const errMessage =
          err instanceof Error ? err.message : 'Open-Meteo ERA5-Land request failed.';

        if (isRateLimit && retryAfterMs !== null) {
          this.globalRateLimitUntil = Math.max(
            this.globalRateLimitUntil,
            this.nowFn() + Math.min(retryAfterMs, 120_000)
          );
        }

        this.statusCache.set(key, {
          cacheState: isRateLimit ? 'rate_limited' : 'failed',
          timestamp: this.nowFn(),
          ttlMs: isRateLimit ? (retryAfterMs ?? this.defaultRateLimitCooldownMs) : this.failedTtlMs,
          retryAfterMs,
          errorMessage: errMessage,
        });

        // Retain previous valid cached dataset if available
        if (existingComplete) {
          return {
            state: 'cached',
            cacheState: 'complete',
            daily: existingComplete.daily,
            monthly: existingComplete.monthly,
            completeness: existingComplete.completeness,
            retrievedAt: existingComplete.retrievedAt,
            cachedAt: existingComplete.retrievedAt,
            retryAfterMs,
            errorMessage: isRateLimit
              ? `Live refresh rate-limited (${errMessage}); displaying previously retrieved valid dataset.`
              : `Live refresh failed (${errMessage}); displaying previously retrieved valid dataset.`,
            retainedPreviousValid: true,
          };
        }

        return {
          state: isRateLimit ? 'rate_limited' : 'service_unavailable',
          cacheState: isRateLimit ? 'rate_limited' : 'failed',
          daily: [],
          monthly: [],
          completeness: validateEra5Completeness({ daily: [], monthly: [] }),
          retrievedAt,
          cachedAt: null,
          retryAfterMs,
          errorMessage: errMessage,
          retainedPreviousValid: false,
        };
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }
}

export interface ForecastCacheOutcome {
  state: 'success' | 'cached' | 'rate_limited' | 'service_unavailable';
  payload: unknown | null;
  retrievedAt: string;
  cachedAt: string | null;
  retryAfterMs: number | null;
  errorMessage: string | null;
  retainedPreviousValid: boolean;
}

/**
 * Manages Open-Meteo Forecast requests with in-flight deduplication, HTTP 429 protection,
 * and retention of previously valid forecast payloads on transient refresh failures.
 */
export class OpenMeteoForecastManager {
  private readonly completeCache = new Map<
    string,
    { timestamp: number; retrievedAt: string; payload: unknown }
  >();
  private readonly statusCache = new Map<
    string,
    { timestamp: number; ttlMs: number; isRateLimit: boolean; retryAfterMs: number | null; errorMessage: string }
  >();
  private readonly inFlight = new Map<string, Promise<ForecastCacheOutcome>>();

  private readonly ttlMs: number;
  private readonly retryOptions: RetryFetchOptions;
  private readonly nowFn: () => number;

  constructor(config: { ttlMs?: number; retryOptions?: RetryFetchOptions; nowFn?: () => number } = {}) {
    this.ttlMs = config.ttlMs ?? 10 * 60 * 1000;
    this.retryOptions = config.retryOptions ?? {};
    this.nowFn = config.nowFn ?? Date.now;
  }

  async getForecast(lat: number, lon: number, forceRefresh = false): Promise<ForecastCacheOutcome> {
    const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    const now = this.nowFn();
    const existing = this.completeCache.get(key);

    if (existing && !forceRefresh && now - existing.timestamp < this.ttlMs) {
      return {
        state: 'cached',
        payload: existing.payload,
        retrievedAt: existing.retrievedAt,
        cachedAt: existing.retrievedAt,
        retryAfterMs: null,
        errorMessage: null,
        retainedPreviousValid: false,
      };
    }

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const failedStatus = this.statusCache.get(key);
    if (failedStatus && !forceRefresh && now - failedStatus.timestamp < failedStatus.ttlMs) {
      if (existing) {
        return {
          state: 'cached',
          payload: existing.payload,
          retrievedAt: existing.retrievedAt,
          cachedAt: existing.retrievedAt,
          retryAfterMs: failedStatus.retryAfterMs,
          errorMessage: failedStatus.errorMessage,
          retainedPreviousValid: true,
        };
      }
      return {
        state: failedStatus.isRateLimit ? 'rate_limited' : 'service_unavailable',
        payload: null,
        retrievedAt: new Date(failedStatus.timestamp).toISOString(),
        cachedAt: null,
        retryAfterMs: failedStatus.retryAfterMs,
        errorMessage: failedStatus.errorMessage,
        retainedPreviousValid: false,
      };
    }

    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&hourly=precipitation_probability,precipitation,rain,temperature_2m,relative_humidity_2m` +
      `&daily=precipitation_sum,rain_sum,precipitation_probability_max,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean` +
      `&models=best_match,ecmwf_ifs025&past_days=7&forecast_days=14&timezone=Africa%2FAddis_Ababa`;

    const promise = (async (): Promise<ForecastCacheOutcome> => {
      const retrievedAt = new Date(this.nowFn()).toISOString();
      try {
        const raw = await fetchOpenMeteoJsonWithRetry(forecastUrl, {
          timeoutMs: 7500,
          ...this.retryOptions,
          nowFn: this.nowFn,
        });
        this.completeCache.set(key, { timestamp: this.nowFn(), retrievedAt, payload: raw });
        this.statusCache.delete(key);
        return {
          state: 'success',
          payload: raw,
          retrievedAt,
          cachedAt: null,
          retryAfterMs: null,
          errorMessage: null,
          retainedPreviousValid: false,
        };
      } catch (err) {
        const isRateLimit = err instanceof OpenMeteoHttpError && err.isRateLimit;
        const retryAfterMs =
          err instanceof OpenMeteoHttpError ? err.retryAfterMs : null;
        const errMessage =
          err instanceof Error ? err.message : 'Open-Meteo Forecast request failed.';

        this.statusCache.set(key, {
          timestamp: this.nowFn(),
          ttlMs: isRateLimit ? (retryAfterMs ?? 45_000) : 15_000,
          isRateLimit,
          retryAfterMs,
          errorMessage: errMessage,
        });

        if (existing) {
          return {
            state: 'cached',
            payload: existing.payload,
            retrievedAt: existing.retrievedAt,
            cachedAt: existing.retrievedAt,
            retryAfterMs,
            errorMessage: errMessage,
            retainedPreviousValid: true,
          };
        }

        return {
          state: isRateLimit ? 'rate_limited' : 'service_unavailable',
          payload: null,
          retrievedAt,
          cachedAt: null,
          retryAfterMs,
          errorMessage: errMessage,
          retainedPreviousValid: false,
        };
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }
}

/**
 * Manages Open-Meteo Seasonal Forecast (ECMWF SEAS5 / Multi-Member 92-day) & Historical NWP Archive
 * with shared deduplication, 6-hour caching, and HTTP 429 protection.
 */
export class OpenMeteoSupplementalManager {
  private readonly cache = new Map<string, { timestamp: number; retrievedAt: string; payload: unknown }>();
  private readonly statusCache = new Map<
    string,
    { timestamp: number; ttlMs: number; isRateLimit: boolean; retryAfterMs: number | null; errorMessage: string }
  >();
  private readonly inFlight = new Map<string, Promise<ForecastCacheOutcome>>();
  private readonly ttlMs: number;
  private readonly nowFn: () => number;

  constructor(config: { ttlMs?: number; nowFn?: () => number } = {}) {
    this.ttlMs = config.ttlMs ?? 6 * 60 * 60 * 1000;
    this.nowFn = config.nowFn ?? Date.now;
  }

  private async fetchManaged(key: string, url: string, forceRefresh = false): Promise<ForecastCacheOutcome> {
    const now = this.nowFn();
    const existing = this.cache.get(key);
    if (existing && !forceRefresh && now - existing.timestamp < this.ttlMs) {
      return {
        state: 'cached',
        payload: existing.payload,
        retrievedAt: existing.retrievedAt,
        cachedAt: existing.retrievedAt,
        retryAfterMs: null,
        errorMessage: null,
        retainedPreviousValid: false,
      };
    }

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const failed = this.statusCache.get(key);
    if (failed && !forceRefresh && now - failed.timestamp < failed.ttlMs) {
      if (existing) {
        return {
          state: 'cached',
          payload: existing.payload,
          retrievedAt: existing.retrievedAt,
          cachedAt: existing.retrievedAt,
          retryAfterMs: failed.retryAfterMs,
          errorMessage: failed.errorMessage,
          retainedPreviousValid: true,
        };
      }
      return {
        state: failed.isRateLimit ? 'rate_limited' : 'service_unavailable',
        payload: null,
        retrievedAt: new Date(failed.timestamp).toISOString(),
        cachedAt: null,
        retryAfterMs: failed.retryAfterMs,
        errorMessage: failed.errorMessage,
        retainedPreviousValid: false,
      };
    }

    const promise = (async (): Promise<ForecastCacheOutcome> => {
      const retrievedAt = new Date(this.nowFn()).toISOString();
      try {
        const raw = await fetchOpenMeteoJsonWithRetry(url, {
          timeoutMs: 8500,
          maxRetries: 1,
          nowFn: this.nowFn,
        });
        this.cache.set(key, { timestamp: this.nowFn(), retrievedAt, payload: raw });
        this.statusCache.delete(key);
        return {
          state: 'success',
          payload: raw,
          retrievedAt,
          cachedAt: null,
          retryAfterMs: null,
          errorMessage: null,
          retainedPreviousValid: false,
        };
      } catch (err) {
        const isRateLimit = err instanceof OpenMeteoHttpError && err.isRateLimit;
        const retryAfterMs = err instanceof OpenMeteoHttpError ? err.retryAfterMs : null;
        const errMessage = err instanceof Error ? err.message : 'Open-Meteo request failed.';
        this.statusCache.set(key, {
          timestamp: this.nowFn(),
          ttlMs: isRateLimit ? (retryAfterMs ?? 60_000) : 30_000,
          isRateLimit,
          retryAfterMs,
          errorMessage: errMessage,
        });
        if (existing) {
          return {
            state: 'cached',
            payload: existing.payload,
            retrievedAt: existing.retrievedAt,
            cachedAt: existing.retrievedAt,
            retryAfterMs,
            errorMessage: errMessage,
            retainedPreviousValid: true,
          };
        }
        return {
          state: isRateLimit ? 'rate_limited' : 'service_unavailable',
          payload: null,
          retrievedAt,
          cachedAt: null,
          retryAfterMs,
          errorMessage: errMessage,
          retainedPreviousValid: false,
        };
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  getSeasonalOutlook(lat: number, lon: number, forceRefresh = false): Promise<ForecastCacheOutcome> {
    const key = `seasonal:${lat.toFixed(3)},${lon.toFixed(3)}`;
    const url =
      `https://seasonal-api.open-meteo.com/v1/seasonal?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&daily=precipitation_sum,temperature_2m_mean&forecast_days=92`;
    return this.fetchManaged(key, url, forceRefresh);
  }

  getHistoricalForecast(
    lat: number,
    lon: number,
    startDate: string,
    endDate: string,
    forceRefresh = false
  ): Promise<ForecastCacheOutcome> {
    const key = `histfc-nwp:${lat.toFixed(3)},${lon.toFixed(3)}:${startDate}:${endDate}`;
    const url =
      `https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&start_date=${startDate}&end_date=${endDate}&daily=precipitation_sum&models=ecmwf_ifs025,gfs_seamless&timezone=Africa%2FAddis_Ababa`;
    return this.fetchManaged(key, url, forceRefresh);
  }

  getRecentObservations(lat: number, lon: number, forceRefresh = false): Promise<ForecastCacheOutcome> {
    const key = `recent62:${lat.toFixed(3)},${lon.toFixed(3)}`;
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&daily=precipitation_sum,et0_fao_evapotranspiration,soil_moisture_0_to_7cm_mean,soil_moisture_7_to_28cm_mean` +
      `&past_days=62&forecast_days=1&timezone=Africa%2FAddis_Ababa`;
    return this.fetchManaged(key, url, forceRefresh);
  }
}

