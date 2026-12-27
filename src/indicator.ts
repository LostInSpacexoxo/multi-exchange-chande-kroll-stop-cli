export const minutes = { '1m': 1, '5m': 5, '15m': 15, '1h': 60 } as const;
export type Interval = keyof typeof minutes;
export const history = 100;

export interface Candle {
  /** UTC bucket start, in Unix milliseconds. */
  time: number;
  high: number;
  low: number;
  close: number;
}

export interface Options {
  interval?: Interval;
  period?: number;
  stopPeriod?: number;
  multiplier?: number;
}

export interface Stop extends Pick<Candle, 'time' | 'close'> {
  bars: number;
  atr: number;
  longStop: number;
  shortStop: number;
}


export function settings({ interval = '1h', period = 10, stopPeriod = 9, multiplier = 1 }: Options, now: number) {
  if (!Object.hasOwn(minutes, interval)) throw new RangeError('Expected interval 1m, 5m, 15m or 1h');
  if (![period, stopPeriod].every(n => Number.isInteger(n) && n > 0) || period + stopPeriod - 1 > history) {
    throw new RangeError('Periods must be positive integers with period + stopPeriod - 1 <= 100');
  }
  if (!Number.isFinite(multiplier) || multiplier <= 0) throw new RangeError('Expected a positive multiplier');
  const step = minutes[interval] * 60_000;
  if (!Number.isSafeInteger(now) || now < step) throw new RangeError('Invalid clock time');
  const end = Math.floor(now / step) * step;
  return { interval, period, stopPeriod, multiplier, step, end };
}

// Index once, then walk back from the target. A gap cuts off all earlier history.
function closedRun(input: readonly Candle[], step: number, end: number) {
  const buckets = new Map<number, Candle>();
  for (const bar of input) {
    const { time, high, low, close } = bar;
    if (!Number.isSafeInteger(time) || time < 0 || time % step !== 0) throw new Error('Invalid bucket time');
    if (time >= end || time < end - history * step) continue;
    if (![high, low, close].every(Number.isFinite) || low <= 0 || low > close || close > high) {
      throw new Error('Invalid candle prices');
    }
    const prior = buckets.get(time);
    if (prior && (prior.high !== high || prior.low !== low || prior.close !== close)) {
      throw new Error('Conflicting candles at the same time');
    }
    buckets.set(time, bar);
  }
  const run: Candle[] = [];
  for (let time = end - step; buckets.has(time); time -= step) run.push(buckets.get(time)!);
  if (!run.length) throw new Error('Missing target candle');
  return run.reverse();
}

/** Latest closed stop. Supply now in Unix milliseconds to replay historical candles. */
export function chandeKroll(input: readonly Candle[], options: Options & { now?: number } = {}): Stop {
  const { step, end, period, stopPeriod, multiplier } = settings(options, options.now ?? Date.now());
  const bars = closedRun(input, step, end);
  const needed = period + stopPeriod - 1;
  if (bars.length < needed) throw new Error(`Need ${needed} consecutive closed candles, got ${bars.length}`);

  let atr = 0;
  let longStop = -Infinity;
  let shortStop = Infinity;
  for (const [i, bar] of bars.entries()) {
    const previous = bars[i - 1]?.close ?? bar.close;
    const range = Math.max(bar.high, previous) - Math.min(bar.low, previous);
    if (i < period) {
      atr += range;
      if (i === period - 1) atr /= period;
    } else {
      atr += (range - atr) / period;
    }

    // Only the last Q preliminary stops enter the final pair.
    if (i < bars.length - stopPeriod) continue;
    const window = bars.slice(i + 1 - period, i + 1);
    const high = Math.max(...window.map(b => b.high));
    const low = Math.min(...window.map(b => b.low));
    longStop = Math.max(longStop, high - multiplier * atr);
    shortStop = Math.min(shortStop, low + multiplier * atr);
  }
  if (![atr, longStop, shortStop].every(Number.isFinite)) throw new Error('Stop calculation overflow');
  const { time, close } = bars.at(-1)!;
  return { time, close, bars: bars.length, atr, longStop, shortStop };
}
