import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import nock from 'nock';
import { allVenues, coinbase, end, sample } from './fixtures.mjs';
import { compare, venues } from '../dist/index.js';

afterEach(() => nock.cleanAll());

test('all ten SDKs agree on the latest closed candle across wire formats', async t => {
  t.mock.method(Date, 'now', () => end + 123);
  allVenues();
  const report = await compare();
  assert.equal(report.rows.length, 10);
  assert.deepEqual(report.rows.map(row => row.venue), venues);
  assert.equal(report.end, end);
  for (const { venue, market, ...stop } of report.rows) {
    assert.ok(market);
    assert.deepEqual(stop, {
      time: end - 3600000, bars: 100, close: 200, atr: 7, longStop: 197, shortStop: 187,
    }, venue + ' ' + JSON.stringify(stop));
  }
  assert.deepEqual(nock.pendingMocks(), []);
});

test('missing Coinbase target cannot silently compare an older bucket', async t => {
  t.mock.method(Date, 'now', () => end);
  coinbase(sample.slice(2));
  const { rows } = await compare({ venues: ['coinbase'] });
  assert.match(rows[0].error, /missing target/i);
});

test('an SDK failure preserves successful peers', async t => {
  t.mock.method(Date, 'now', () => end);
  coinbase();
  nock('https://api.bybit.com').get('/v5/market/kline').query(true).reply(503);
  const { rows } = await compare({ venues: ['bybit', 'coinbase'] });
  assert.ok(rows[0].error);
  assert.equal(rows[1].close, 200);
});

test('invalid comparison inputs fail before requests', async () => {
  for (const options of [{ venues: [] }, { venues: ['unknown'] }, { venues: ['okx', 'okx'] },
    { base: 'BTC/USD' }, { stopPeriod: 0 }, { interval: '1w' }]) {
    await assert.rejects(compare(options));
  }
});

test('unconfirmed venue flags override bucket timestamps', async t => {
  t.mock.method(Date, 'now', () => end);
  const target = end - 3600000;
  nock('https://www.okx.com').get('/api/v5/market/candles').query(true).reply(200, {
    msg: '', code: '0', data: [[String(target), '10', '13', '9', '11', '2', '3', '4', '0']],
  });
  nock('https://api.gateio.ws').get('/api/v4/spot/candlesticks').query(true).reply(200,
    [[String(target / 1000), '2', '11', '13', '9', '10', '1', false]]);
  const { rows } = await compare({ venues: ['okx', 'gateio'], period: 1, stopPeriod: 1 });
  for (const row of rows) assert.match(row.error, /missing target/i);
});

test('Coinbase five-minute ETH candles use aligned Unix seconds and ignore a forming bar', async t => {
  t.mock.method(Date, 'now', () => end + 12345);
  nock('https://api.coinbase.com').get('/api/v3/brokerage/market/products/ETH-USD/candles')
    .query({ granularity: 'FIVE_MINUTE', start: String(end / 1000 - 30000), end: String(end / 1000) })
    .reply(200, { candles: [
      { start: String(end / 1000), close: '33', high: '36', low: '32' },
      { start: String(end / 1000 - 300), close: '15', high: '16', low: '14' },
    ] });
  const { rows } = await compare({ venues: ['coinbase'], interval: '5m', base: 'ETH', period: 1, stopPeriod: 1 });
  assert.equal(rows[0].close, 15);
  assert.equal(rows[0].time, end - 300000);
});
