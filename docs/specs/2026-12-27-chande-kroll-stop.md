# Closed-candle Chande Kroll Stop v0.1.0

## Goal

Provide a keyless TypeScript ESM library and CLI to compare Chande Kroll stops across Gate.io, KuCoin, Coinbase, Hyperliquid, Kraken, HTX, Binance, Bybit, OKX and Bitget.

## Decisions

- Call the ten published Siebly SDKs directly with their defaults for broker handling. Use public candles only. Show actual instruments, including Hyperliquid perpetuals and USD versus USDT spot markets.
- Default to BTC, hourly UTC candles and up to 100 closed bars. Capture one target before fetching. Sort by open time, exclude unfinished candles and reject stale results. Restart warm-up after a gap.
- Seed Wilder ATR with the first 10 true ranges (first range is high minus low). Subtract one ATR from the 10-bar high and add one ATR to the 10-bar low. Take the 9-bar maximum and minimum respectively. Allow overrides. Require P + Q - 1 consecutive buckets.
- Provide table and JSON output with per-venue failures, plus a reproducible offline example.

## Acceptance criteria

All successful rows use the same closed bucket. Invalid data, insufficient history and transport failures are visible and yield a nonzero CLI exit status. Publishable MIT package includes ESM exports, types, executable and usage documentation.

## Test plan

Check hand-calculated stops, input validation, gaps, newest-first data, alignment and all ten real SDKs with intercepted responses, including Coinbase. Run typecheck, lint, build and offline tests. Pack, scan and install in isolation. Provide a RUN_LIVE_TESTS=1 public smoke test reporting every venue. The standing prohibition on production API access precludes running it against production during development.
