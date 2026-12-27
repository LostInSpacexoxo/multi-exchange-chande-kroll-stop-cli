import assert from 'node:assert/strict';
import test from 'node:test';
import { chandeKroll } from '../dist/index.js';

const hour = 3600000;
const candle = (i, high = 12, low = 10, close = 11) => ({ time: i * hour, high, low, close });
const bars = [
  candle(0),
  candle(1, 16, 14, 15),
  candle(2, 14, 12, 13),
  candle(3, 11, 9, 10),
];
const options = { period: 2, stopPeriod: 2, now: 4 * hour };

test('seeds with the mean, uses previous close for gaps in price and smooths with Wilder ATR', () => {
  // TR 2,5,3,4 -> ATR -,3.5,3.25,3.625. Last two highs 16,14 and lows 12,9.
  assert.deepEqual(chandeKroll(bars, options), {
    time: 3 * hour, close: 10, bars: 4, atr: 3.625, longStop: 12.75, shortStop: 12.625,
  });
  const first = chandeKroll(bars, { ...options, now: 3 * hour, multiplier: 2 });
  assert.equal(first.longStop, 9.5);
  assert.equal(first.shortStop, 17);
});

test('accepts newest first, ignores future and open candles and counts a duplicate once', () => {
  const input = [candle(5), candle(4, 800), ...bars.toReversed(), bars[0]];
  assert.deepEqual(chandeKroll(input, { ...options, now: options.now + 1 }), chandeKroll(bars, options));
  assert.equal(input[0].time, 5 * hour);
  assert.throws(() => chandeKroll([...bars, candle(2)], options), /conflicting/i);
});

test('a missing bucket restarts warm-up and a missing target fails', () => {
  assert.throws(() => chandeKroll(bars.slice(0, 3), options), /target/i);
  assert.throws(() => chandeKroll([bars[0], ...bars.slice(2)], options), /need 3/i);
  const recent = bars.slice(1);
  assert.deepEqual(chandeKroll([candle(0, 900), ...recent.map(b => ({ ...b, time: b.time + hour }))],
    { ...options, now: 5 * hour }).atr, chandeKroll(recent, options).atr);
});

test('defaults need 18 closed bars, with at most 100 used', () => {
  const input = Array.from({ length: 101 }, (_, i) => candle(i));
  assert.throws(() => chandeKroll(input, { now: 17 * hour }), /need 18/i);
  assert.equal(chandeKroll(input, { now: 18 * hour }).bars, 18);
  assert.equal(chandeKroll(input, { now: 101 * hour }).bars, 100);
});

test('validates parameters, bucket alignment and prices', () => {
  for (const invalid of [{ period: 0 }, { stopPeriod: 1.5 }, { multiplier: Infinity },
    { multiplier: -1 }, { period: 100 }, { interval: '2m' }, { now: NaN }]) {
    assert.throws(() => chandeKroll(bars, { ...options, ...invalid }));
  }
  for (const bad of [candle(2.5), candle(2, NaN), candle(2, 3), candle(2, 10, 0), candle(2, 12, 9, 20)]) {
    assert.throws(() => chandeKroll([bad, ...bars], options), /invalid/i);
  }
});
