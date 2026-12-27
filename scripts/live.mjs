import { compare } from '../dist/index.js';

if (process.env.RUN_LIVE_TESTS !== '1') {
  console.log('SKIP public venue checks (set RUN_LIVE_TESTS=1 to enable)');
} else {
  const { rows, end } = await compare();
  for (const row of rows) {
    const { venue, market } = row;
    if ('error' in row || row.time !== end - 3600000 || row.bars < 18 ||
        ![row.close, row.atr, row.longStop, row.shortStop].every(Number.isFinite)) {
      console.log('FAIL', venue, market, row.error ?? 'Invalid hourly result');
      process.exitCode = 1;
    } else {
      console.log('PASS', venue, market, new Date(end).toISOString(), row.close, row.atr, row.longStop, row.shortStop);
    }
  }
}
