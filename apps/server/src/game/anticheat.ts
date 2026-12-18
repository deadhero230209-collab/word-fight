/**
 * Server-side input heuristics. The client sends the intervals (ms) between consecutive
 * keystrokes it registered in the input field while typing the word.
 */
export interface TimingVerdict {
  ok: boolean;
  why?: string;
}

export const ANTICHEAT = {
  /** words shorter than this are not checked (a, i, at, cat) */
  minCheckedLength: 4,
  /** mean interval below this is faster than ~400 WPM */
  minMeanIntervalMs: 30,
  /** intervals this uniform are typical for scripts / autotypers */
  minStdDevMs: 5,
  minSamplesForStdDev: 5,
  /** minimum plausible total reaction+typing ms per letter for words >= 5 chars */
  minMsPerCharTotal: 38,
  minLengthForTotalCheck: 5,
} as const;

export function checkTimings(word: string, timings: unknown, responseMs?: number): TimingVerdict {
  if (
    responseMs !== undefined &&
    word.length >= ANTICHEAT.minLengthForTotalCheck &&
    responseMs < word.length * ANTICHEAT.minMsPerCharTotal
  ) {
    return { ok: false, why: 'inhuman-response-time' };
  }

  if (word.length < ANTICHEAT.minCheckedLength) return { ok: true };
  if (!Array.isArray(timings)) return { ok: false, why: 'no-timings' };
  const t = timings.filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0);
  // At least one interval per typed letter after the first; fewer means paste / injected value.
  if (t.length < word.length - 1) return { ok: false, why: 'too-few-keystrokes' };
  const recent = t.slice(-(word.length - 1));
  const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
  if (mean < ANTICHEAT.minMeanIntervalMs) return { ok: false, why: 'too-fast' };
  if (recent.length >= ANTICHEAT.minSamplesForStdDev) {
    const variance = recent.reduce((a, b) => a + (b - mean) ** 2, 0) / recent.length;
    if (Math.sqrt(variance) < ANTICHEAT.minStdDevMs) return { ok: false, why: 'too-uniform' };
  }
  return { ok: true };
}

/** Sliding-window rate limiter: at most `limit` hits per `windowMs`. */
export class RateLimiter {
  private hits: number[] = [];
  constructor(
    private readonly limit = 5,
    private readonly windowMs = 1000,
  ) {}

  hit(now = Date.now()): boolean {
    this.hits = this.hits.filter((t) => now - t < this.windowMs);
    if (this.hits.length >= this.limit) return false;
    this.hits.push(now);
    return true;
  }
}

/** Per-key (e.g. IP) sliding-window rate limiter with periodic pruning. */
export class KeyedRateLimiter {
  private readonly map = new Map<string, RateLimiter>();
  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  hit(key: string, now = Date.now()): boolean {
    if (this.map.size > 5000) this.map.clear();
    let rl = this.map.get(key);
    if (!rl) {
      rl = new RateLimiter(this.limit, this.windowMs);
      this.map.set(key, rl);
    }
    return rl.hit(now);
  }
}
