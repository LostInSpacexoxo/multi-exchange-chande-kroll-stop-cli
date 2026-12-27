# multi-exchange-chande-kroll-stop-cli

Compare Chande Kroll volatility stops for the same closed candle on ten venues. v0.1.0 provides a CLI and a typed ESM library for Node.js 22.12+.

Only public market data is used. There are no credentials, account calls or orders. The CLI uses the Siebly SDKs because their typed clients make requests easy to construct and their response types describe the different candle formats. The SDKs also handle signing for authenticated methods. This tool only calls public methods and leaves broker and referral defaults untouched.

## Install and run

From a source checkout, install the locked dependencies and compile the CLI.

```sh
npm ci
npm run build
node dist/cli.js --help
```

These commands read public production market data. The default compares BTC across all ten venues on the latest closed hour.

```sh
node dist/cli.js
node dist/cli.js --base ETH --venues coinbase,kraken --interval 5m --json
node dist/cli.js --venues gateio,binance,okx --period 14 --multiplier 2 --stop-period 5
```

To install the executable from the local package without a registry release, run these commands from the same checkout.

```sh
npm pack
npm install --global ./multi-exchange-chande-kroll-stop-cli-0.1.0.tgz
chande-kroll --help
```

For library use, run `npm install ./multi-exchange-chande-kroll-stop-cli-0.1.0.tgz` in a consumer project containing that tarball.

## Reproduce the output offline

The following command in the built checkout runs the real CLI and SDKs with network access blocked and synthetic responses. Each venue receives the same price series in its own format. The fixed clock is just past midnight UTC. This is captured command output, not a live quote.

```sh
node --import ./test/offline.mjs dist/cli.js
```

```text
1h close 2026-01-02T00:00:00.000Z  P=10 X=1 Q=9
Venue        Market    Bars  Close  ATR  Long stop  Short stop
gateio       BTC_USDT  100   200    7    197        187
kucoin       BTC-USDT  100   200    7    197        187
coinbase     BTC-USD   100   200    7    197        187
hyperliquid  BTC-PERP  100   200    7    197        187
kraken       XBTUSD    100   200    7    197        187
htx          btcusdt   100   200    7    197        187
binance      BTCUSDT   100   200    7    197        187
bybit        BTCUSDT   100   200    7    197        187
okx          BTC-USDT  100   200    7    197        187
bitget       BTCUSDT   100   200    7    197        187
```

The header shows the common close time. Bars counts the consecutive closed candles used per market. Table prices use up to ten significant digits. Add `--json` for full precision, the common exclusive end time (`end`) and each successful candle’s open time (`time`), both in Unix milliseconds. A failed venue has an `error` field. Exit codes are 0 for success, 1 for any venue failure and 2 for invalid arguments.

## Calculation

- `--base` defaults to BTC. Supply a base symbol such as ETH, without a quote currency. `--venues` takes a comma-separated subset of the IDs below. Unsupported markets can fail individually.
- `--interval` accepts `1m`, `5m`, `15m` and `1h` (default). The clock is sampled once before requests. The target opens one interval before the latest UTC boundary and closes at that boundary. Keep the system clock synchronized.
- The calculation uses up to 100 closed candles. It indexes by bucket start, handles either order, drops forming candles and respects Gate.io and OKX completion flags. Identical duplicates count once. Conflicting duplicates, invalid prices or misaligned times fail the venue. A missing target fails that row. An earlier gap restarts the calculation after the gap, without filling prices. A venue still publishing the latest candle can be retried later.
- `--period` sets P (default 10) for both ATR and price extremes. First true range is high minus low. Later ranges use the largest of high minus low, absolute high minus previous close, and absolute low minus previous close. Seed ATR with the mean of the first P ranges. Update each bar with `ATR += (range - ATR) / P`.
- `--multiplier` sets X (default 1, positive). For each full P-bar window, subtract X times ATR from the highest high and add X times ATR to the lowest low.
- `--stop-period` sets Q (default 9). The **long stop** is the maximum of the last Q high-derived values. The **short stop** is the minimum of the last Q low-derived values. The lines may cross. Both windows include the current closed candle. This follows the [high-derived long stop convention](https://www.freecharts.org/indicators/chande-kroll-stop/).
- P and Q must be positive integers. The first pair needs P + Q − 1 consecutive closed candles (18 by default), capped at 100. ATR depends on the available seed history, so a chart with a longer history can differ.

## ESM

```js
import { chandeKroll, compare } from 'multi-exchange-chande-kroll-stop-cli';

const hour = 3_600_000;
const candles = Array.from({ length: 18 }, (_, i) => ({
  time: i * hour, high: 12, low: 10, close: 11,
}));
console.log(chandeKroll(candles, { now: 18 * hour }));

// Public market data request
const report = await compare({
  venues: ['coinbase', 'kraken'], base: 'BTC', interval: '1h',
  period: 10, multiplier: 1, stopPeriod: 9,
});
for (const row of report.rows) {
  if ('error' in row) console.error(row.venue, row.error);
  else console.log(row.market, row.longStop, row.shortStop);
}
```

`chandeKroll` works offline with numeric prices and UTC bucket starts in milliseconds. Use `now` for historical replay. It defaults to the current time. Invalid input or insufficient history throws. `compare` validates options before requesting data and returns rows in the selected order.

## Markets and SDKs

Rows are time-aligned. Prices are in each market’s own units. USD, USDT and perpetual contract prices can differ. The table shows default instruments. All except Hyperliquid are spot.

| Venue ID | Market | npm | GitHub |
| --- | --- | --- | --- |
| gateio | BTC_USDT | [gateio-api](https://www.npmjs.com/package/gateio-api) | [source](https://github.com/sieblyio/gateio-api) |
| kucoin | BTC-USDT | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [source](https://github.com/sieblyio/kucoin-api) |
| coinbase | BTC-USD | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [source](https://github.com/sieblyio/coinbase-api) |
| hyperliquid | BTC perpetual | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [source](https://github.com/sieblyio/hyperliquid-api) |
| kraken | XBTUSD | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [source](https://github.com/sieblyio/kraken-api) |
| htx | btcusdt | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [source](https://github.com/sieblyio/htx-api) |
| binance | BTCUSDT | [binance](https://www.npmjs.com/package/binance) | [source](https://github.com/sieblyio/binance) |
| bybit | BTCUSDT | [bybit-api](https://www.npmjs.com/package/bybit-api) | [source](https://github.com/sieblyio/bybit-api) |
| okx | BTC-USDT | [okx-api](https://www.npmjs.com/package/okx-api) | [source](https://github.com/sieblyio/okx-api) |
| bitget | BTCUSDT | [bitget-api](https://www.npmjs.com/package/bitget-api) | [source](https://github.com/sieblyio/bitget-api) |

Coinbase uses [public product candles](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles) with aligned Unix seconds. The adapter converts each object’s `start` to milliseconds. Hyperliquid resolves asset metadata before requesting a candle snapshot. Bitget uses [V3 spot candles](https://www.bitget.com/docs/catalog/market/market-data).

## Development checks

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
npm run test:live
```

Offline tests intercept SDK traffic, including metadata calls. Package verification requires npm and tar. It packs, checks the file list, scans for common credential and private path patterns, then installs into a fresh local directory and checks the executable and ESM calculation.

The live check skips unless explicitly enabled. The following command contacts all ten public production venues, prints PASS or FAIL per venue and exits nonzero on any failure. Regional restrictions and rate limits may affect availability.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

[MIT license](LICENSE)
