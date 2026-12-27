import { RestClient as Gate } from 'gateio-api';
import { SpotClient as KuCoin } from 'kucoin-api';
import { CBAdvancedTradeClient as Coinbase } from 'coinbase-api';
import { RestClient as Hyperliquid } from '@siebly/hyperliquid-api';
import { SpotClient as Kraken } from '@siebly/kraken-api';
import { SpotClient as HTX } from '@siebly/htx-api';
import { MainClient as Binance } from 'binance';
import { RestClientV5 as Bybit } from 'bybit-api';
import { RestClient as OKX } from 'okx-api';
import { RestClientV3 as Bitget } from 'bitget-api';
import { history, minutes, type Candle, type Interval } from './indicator.js';

export const venues = [
  'gateio', 'kucoin', 'coinbase', 'hyperliquid', 'kraken',
  'htx', 'binance', 'bybit', 'okx', 'bitget',
] as const;
export type Venue = typeof venues[number];

export function instrument(venue: Venue, base: string): string {
  switch (venue) {
    case 'gateio': return base + '_USDT';
    case 'kucoin':
    case 'okx': return base + '-USDT';
    case 'coinbase': return base + '-USD';
    case 'hyperliquid': return base;
    case 'kraken': return (base === 'BTC' ? 'XBT' : base) + 'USD';
    case 'htx': return base.toLowerCase() + 'usdt';
    default: return base + 'USDT';
  }
}

const coinbaseIntervals = {
  '1m': 'ONE_MINUTE', '5m': 'FIVE_MINUTE', '15m': 'FIFTEEN_MINUTE', '1h': 'ONE_HOUR',
} as const;
const kucoinIntervals = { '1m': '1min', '5m': '5min', '15m': '15min', '1h': '1hour' } as const;
const network = { timeout: 15_000 };
const limit = history + 1; // Some latest-candle endpoints include the forming bar.

function numeric(value: unknown): number {
  if (typeof value === 'number') return value;
  return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

function candle(time: unknown, high: unknown, low: unknown, close: unknown, scale = 1): Candle {
  return { time: numeric(time) * scale, high: numeric(high), low: numeric(low), close: numeric(close) };
}

function ohlc(row: readonly unknown[]): Candle {
  return candle(row[0], row[2], row[3], row[4]);
}

export async function fetchCandles(venue: Venue, symbol: string, interval: Interval, end: number): Promise<Candle[]> {
  const size = minutes[interval];
  const start = end - history * size * 60_000;
  const bar = interval === '1h' ? '1H' : interval;
  switch (venue) {
    case 'gateio': {
      const rows = await new Gate({}, network).getSpotCandles({ currency_pair: symbol, interval, limit });
      return rows.filter(r => String(r[7]) !== 'false').map(r => candle(r[0], r[3], r[4], r[2], 1000));
    }
    case 'kucoin': {
      const { data } = await new KuCoin({}, network).getKlines({
        symbol, type: kucoinIntervals[interval], startAt: start / 1000, endAt: end / 1000,
      });
      return data.map(r => candle(r[0], r[3], r[4], r[2], 1000));
    }
    case 'coinbase': {
      const { candles } = await new Coinbase({}, network).getPublicProductCandles({
        product_id: symbol, granularity: coinbaseIntervals[interval],
        start: String(start / 1000), end: String(end / 1000),
      });
      return candles.map(r => candle(r.start, r.high, r.low, r.close, 1000));
    }
    case 'hyperliquid': {
      const rows = await new Hyperliquid({}, network).getCandles({
        coin: symbol, interval, startTime: start, endTime: end,
      });
      return rows.map(r => candle(r.t, r.h, r.l, r.c));
    }
    case 'kraken': {
      const { result } = await new Kraken({}, network).getCandles({ pair: symbol, interval: size, since: start / 1000 });
      // Kraken uses a canonical pair name alongside a numeric pagination cursor.
      const rows = Object.values(result).find(Array.isArray);
      if (!rows) throw new Error('No Kraken candles');
      return rows.map(r => candle(r[0], r[2], r[3], r[4], 1000));
    }
    case 'htx': {
      const { data } = await new HTX({}, network).getKlines({ symbol, period: `${size}min`, size: limit });
      return data.map(r => candle(r.id, r.high, r.low, r.close, 1000));
    }
    case 'binance': {
      const rows = await new Binance({}, network).getKlines({ symbol, interval, limit });
      return rows.map(ohlc);
    }
    case 'bybit': {
      const response = await new Bybit({}, network).getKline({
        category: 'spot', symbol, interval: `${size}`, limit,
      });
      if (response.retCode !== 0) throw new Error('Bybit rejected candle request');
      return response.result.list.map(ohlc);
    }
    case 'okx': {
      const rows = await new OKX({}, network).getCandles({ instId: symbol, bar, limit: String(limit) });
      return rows.filter(r => r[8] === '1').map(ohlc);
    }
    case 'bitget': {
      const { data } = await new Bitget({}, network).getCandles({
        category: 'SPOT', symbol, interval: bar, limit: String(limit),
      });
      return data.map(ohlc);
    }
  }
}
