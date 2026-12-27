#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { compare, venues, type Interval, type Venue } from './index.js';

const help = `Usage: chande-kroll [options]

Compare public candles at the latest UTC close. No keys required.

  --base SYMBOL        Base asset (default BTC)
  --venues LIST        Comma-separated venues (default all)
  --interval SIZE      1m, 5m, 15m or 1h (default 1h)
  --period P           ATR and price lookback (default 10)
  --multiplier X       Positive ATR multiple (default 1)
  --stop-period Q      Final stop window (default 9)
  --json               Emit JSON instead of a table
  -h, --help           Show this help

Venues: ${venues.join(', ')}`;

function table(report: Awaited<ReturnType<typeof compare>>) {
  const { interval, end, rows, period, stopPeriod, multiplier } = report;
  console.log(`${interval} close ${new Date(end).toISOString()}  P=${period} X=${multiplier} Q=${stopPeriod}`);
  const cells = [['Venue', 'Market', 'Bars', 'Close', 'ATR', 'Long stop', 'Short stop']];
  for (const row of rows) {
    if ('error' in row) {
      cells.push([row.venue, row.market, 'FAIL', row.error]);
    } else {
      const prices = [row.close, row.atr, row.longStop, row.shortStop];
      cells.push([row.venue, row.market, String(row.bars), ...prices.map(n => String(Number(n.toPrecision(10))))]);
    }
  }
  const widths = cells[0]!.map((_, i) => Math.max(...cells.map(row => row[i]?.length ?? 0)));
  for (const row of cells) {
    console.log(row.map((cell, i) => cell.padEnd(widths[i]!)).join('  ').trimEnd());
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      base: { type: 'string' },
      venues: { type: 'string' },
      interval: { type: 'string' },
      period: { type: 'string' },
      multiplier: { type: 'string' },
      'stop-period': { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(help);
  const report = await compare({
    base: values.base?.toUpperCase(),
    venues: values.venues?.split(',').map(name => name.trim()) as Venue[] | undefined,
    interval: values.interval as Interval | undefined,
    period: values.period === undefined ? undefined : Number(values.period),
    stopPeriod: values['stop-period'] === undefined ? undefined : Number(values['stop-period']),
    multiplier: values.multiplier === undefined ? undefined : Number(values.multiplier),
  });
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else table(report);
  if (report.rows.some(row => 'error' in row)) process.exitCode = 1;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
