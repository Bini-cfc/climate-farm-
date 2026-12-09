export interface CachedClientResponse<T> {
  timestamp: number;
  data: T;
}

/**
 * Pure client-side cache + request manager that:
 * 1. Debounces rapid coordinate changes (canceling superseded timers and AbortControllers).
 * 2. Deduplicates concurrent in-flight requests for identical coordinate keys.
 * 3. Reuses valid cached responses for unchanged/revisited coordinates within TTL.
 * 4. Preserves previously valid cached data if a forced refresh fails or hits HTTP 429.
 */
export class CoordinatedLocationFetcher<T> {
  private readonly validCache = new Map<string, CachedClientResponse<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private activeAbort: AbortController | null = null;
  private activeSeq = 0;

  private readonly ttlMs: number;
  private readonly debounceMs: number;
  private readonly nowFn: () => number;

  constructor(options: { ttlMs?: number; debounceMs?: number; nowFn?: () => number } = {}) {
    this.ttlMs = options.ttlMs ?? 15 * 60 * 1000;
    this.debounceMs = options.debounceMs ?? 400;
    this.nowFn = options.nowFn ?? Date.now;
  }

  static coordKey(lat: number, lon: number): string {
    return `${lat.toFixed(3)},${lon.toFixed(3)}`;
  }

  getCached(lat: number, lon: number): CachedClientResponse<T> | null {
    const key = CoordinatedLocationFetcher.coordKey(lat, lon);
    const entry = this.validCache.get(key);
    if (!entry) return null;
    if (this.nowFn() - entry.timestamp >= this.ttlMs) {
      return null;
    }
    return entry;
  }

  getAnyPreviousValid(lat: number, lon: number): CachedClientResponse<T> | null {
    return this.validCache.get(CoordinatedLocationFetcher.coordKey(lat, lon)) ?? null;
  }

  storeValid(lat: number, lon: number, data: T): void {
    this.validCache.set(CoordinatedLocationFetcher.coordKey(lat, lon), {
      timestamp: this.nowFn(),
      data,
    });
  }

  cancelPending(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
  }

  scheduleFetch(params: {
    lat: number;
    lon: number;
    forceRefresh?: boolean;
    immediate?: boolean;
    fetcher: (lat: number, lon: number, signal: AbortSignal, forceRefresh: boolean) => Promise<{
      okToCache: boolean;
      data: T;
    }>;
    onCacheHit: (data: T, cachedAtMs: number) => void;
    onStartNetwork: () => void;
    onSuccess: (data: T) => void;
    onError: (err: unknown, previousValid: T | null) => void;
  }): void {
    const { lat, lon, forceRefresh = false, immediate = false } = params;
    const key = CoordinatedLocationFetcher.coordKey(lat, lon);

    // Cancel superseded debounce timer & previous in-flight request
    this.cancelPending();
    const seq = ++this.activeSeq;

    // Immediate reuse of valid client cache when not forcing refresh
    if (!forceRefresh) {
      const cached = this.getCached(lat, lon);
      if (cached) {
        params.onCacheHit(cached.data, cached.timestamp);
        return;
      }
    }

    const execute = async () => {
      if (seq !== this.activeSeq) return;
      params.onStartNetwork();

      const controller = new AbortController();
      this.activeAbort = controller;

      let pending = this.inFlight.get(key);
      if (!pending || forceRefresh) {
        pending = params
          .fetcher(lat, lon, controller.signal, forceRefresh)
          .then((res) => {
            if (res.okToCache) {
              this.storeValid(lat, lon, res.data);
            }
            return res.data;
          })
          .finally(() => {
            this.inFlight.delete(key);
          });
        this.inFlight.set(key, pending);
      }

      try {
        const data = await pending;
        if (seq === this.activeSeq) {
          params.onSuccess(data);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (seq === this.activeSeq) {
          const prev = this.getAnyPreviousValid(lat, lon)?.data ?? null;
          params.onError(err, prev);
        }
      }
    };

    if (forceRefresh || immediate || this.debounceMs <= 0) {
      void execute();
    } else {
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        void execute();
      }, this.debounceMs);
    }
  }
}
