import nock from 'nock';

process.env.NO_PROXY = '*';
nock.disableNetConnect();
export const end = Date.UTC(2026, 0, 2);
const hour = 3600000;
const start = end - 100 * hour;
export const sample = Array.from({ length: 101 }, (_, i) => ({
  time: start + i * hour, high: 105 + i, low: 98 + i, close: i === 100 ? 999 : 101 + i,
})).reverse();

export function coinbase(bars = sample) {
  const candles = bars.map(({ time, high, low, close }) => ({
    start: String(time / 1000), open: String(low), high: String(high), low: String(low),
    close: String(close), volume: '12',
  }));
  return nock('https://api.coinbase.com')
    .get('/api/v3/brokerage/market/products/BTC-USD/candles')
    .query({ granularity: 'ONE_HOUR', start: String(start / 1000), end: String(end / 1000) })
    .reply(200, { candles });
}

export function allVenues() {
  const get = (host, path, params, body) => nock('https://' + host)
    .get(path).query(query => Object.entries(params).every(([k, v]) => query[k] === v))
    .reply(200, body);
  const tuples = sample.map(({ time, high, low, close }) =>
    [time, low + 1, high, low, close, 12, 24].map(String));

  coinbase();
  get('api.gateio.ws', '/api/v4/spot/candlesticks', { currency_pair: 'BTC_USDT', interval: '1h' },
    sample.map(({ time, high, low, close }) => [time / 1000, 24, close, high, low, low + 1, 12, true].map(String)));
  get('api.kucoin.com', '/api/v1/market/candles', { symbol: 'BTC-USDT', type: '1hour' }, {
    code: '200000', data: sample.map(({ time, high, low, close }) =>
      [time / 1000, low + 1, close, high, low, 12, 24].map(String)),
  });
  const info = (request, response) => nock('https://api.hyperliquid.xyz').post('/info', request).reply(200, response);
  info({ type: 'allPerpMetas' }, [{ universe: [{ name: 'BTC', szDecimals: 5 }] }]);
  info({ type: 'spotMeta' }, { tokens: [], universe: [] });
  info({ type: 'perpDexs' }, [null]);
  info({ type: 'candleSnapshot', req: { coin: 'BTC', interval: '1h', startTime: start, endTime: end } },
    sample.map(({ time, high, low, close }) => ({
      t: time, T: time + hour - 1, h: String(high), l: String(low), c: String(close), s: 'BTC', i: '1h',
    })));
  get('api.kraken.com', '/0/public/OHLC', { pair: 'XBTUSD', interval: '60' }, {
    error: [], result: { last: end / 1000, XXBTZUSD: tuples.map(([t, o, h, l, c]) =>
      [Number(t) / 1000, o, h, l, c, c, '12', 15]).reverse() },
  });
  get('api-aws.huobi.pro', '/market/history/kline', { symbol: 'btcusdt', period: '60min' },
    { status: 'ok', data: sample.map(({ time, ...prices }) => ({ id: time / 1000, ...prices })) });
  get('api.binance.com', '/api/v3/klines', { symbol: 'BTCUSDT', interval: '1h' },
    tuples.map(([t, ...values]) => [Number(t), ...values.slice(0, 5), Number(t) + hour - 1, '24', 3, '1', '2', '0']).reverse());
  get('api.bybit.com', '/v5/market/kline', { symbol: 'BTCUSDT', category: 'spot', interval: '60' },
    { retCode: 0, result: { list: tuples } });
  get('www.okx.com', '/api/v5/market/candles', { instId: 'BTC-USDT', bar: '1H' },
    { code: '0', msg: '', data: tuples.map(row => [...row, '24', '1']) });
  get('api.bitget.com', '/api/v3/market/candles', { category: 'SPOT', symbol: 'BTCUSDT', interval: '1H' },
    { code: '00000', data: tuples });
}
