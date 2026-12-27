export { chandeKroll, type Candle, type Interval, type Options, type Stop } from './indicator.js';

import { chandeKroll, settings, type Options, type Stop } from './indicator.js';
import { fetchCandles, instrument, venues, type Venue } from './venues.js';

export { venues, type Venue };

export interface CompareOptions extends Options {
  base?: string;
  venues?: readonly Venue[];
}

export type Row = { venue: Venue; market: string } & (Stop | { error: string });

/** Read all selected markets against one UTC close boundary, even if requests span a rollover. */
export async function compare(options: CompareOptions = {}) {
  const { base = 'BTC', venues: selected = venues } = options;
  if (typeof base !== 'string' || !/^[A-Z0-9]{1,15}$/.test(base)) throw new RangeError('Expected an uppercase base symbol such as BTC');
  if (!selected.length || new Set(selected).size !== selected.length || selected.some(v => !venues.includes(v))) {
    throw new RangeError('Choose distinct venues from ' + venues.join(', '));
  }
  const { end, interval, period, stopPeriod, multiplier } = settings(options, Date.now());
  const parameters = { interval, period, stopPeriod, multiplier };
  const rows = await Promise.all(selected.map(async (venue): Promise<Row> => {
    const symbol = instrument(venue, base);
    const market = venue === 'hyperliquid' ? symbol + '-PERP' : symbol;
    let candles;
    try {
      candles = await fetchCandles(venue, symbol, interval, end);
    } catch (error) {
      // SDK exceptions can carry entire request objects. Only expose a short status code.
      const { status, code } = (error ?? {}) as { status?: number; code?: string };
      const detail = String(status ?? code ?? '');
      const suffix = /^[A-Z0-9_-]{1,24}$/.test(detail) ? ` (${detail})` : '';
      return { venue, market, error: 'Candle request failed' + suffix };
    }
    try {
      return { venue, market, ...chandeKroll(candles, { ...parameters, now: end }) };
    } catch (error) {
      return { venue, market, error: error instanceof Error ? error.message : 'Invalid candle data' };
    }
  }));
  return { base, end, ...parameters, rows };
}
