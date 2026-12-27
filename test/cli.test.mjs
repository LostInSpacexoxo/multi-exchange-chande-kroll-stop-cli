import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

function run(file, args = [], live = '') {
  return spawnSync(process.execPath, ['--import', './test/offline.mjs', file, ...args], {
    encoding: 'utf8', env: { ...process.env, RUN_LIVE_TESTS: live },
  });
}

test('CLI reports closed bucket and distinct market labels', () => {
  const { status, stdout, stderr } = run('dist/cli.js');
  assert.equal(status, 0, stderr);
  assert.match(stdout, /2026-01-02T00:00:00.000Z/);
  assert.match(stdout, /hyperliquid +BTC-PERP/);
  assert.match(stdout, /coinbase +BTC-USD +100 +200 +7 +197 +187/);
});

test('JSON accepts custom settings and preserves requested order', () => {
  const { stdout, status, stderr } = run('dist/cli.js', [
    '--venues', 'coinbase,kraken', '--period', '3', '--stop-period', '1', '--multiplier', '2', '--json',
  ]);
  assert.equal(status, 0, stderr);
  const report = JSON.parse(stdout);
  assert.deepEqual(report.rows.map(r => r.venue), ['coinbase', 'kraken']);
  assert.equal(report.rows[0].longStop, 190);
  assert.equal(report.rows[0].shortStop, 209);
});

test('exit codes distinguish venue errors from invalid arguments', () => {
  const failure = run('dist/cli.js', ['--venues', 'coinbase', '--base', 'ETH', '--json']);
  assert.equal(failure.status, 1);
  assert.match(JSON.parse(failure.stdout).rows[0].error, /request failed/);
  for (const args of [['--period', '-2'], ['--venues', 'invalid'], ['--live']]) {
    const { status, stderr } = run('dist/cli.js', args);
    assert.equal(status, 2);
    assert.ok(stderr.length > 0);
  }
});

test('live script skips by default and covers each venue with the gate enabled under interception', () => {
  const skipped = run('scripts/live.mjs');
  assert.equal(skipped.status, 0);
  assert.match(skipped.stdout, /SKIP/);
  const intercepted = run('scripts/live.mjs', [], '1');
  assert.equal(intercepted.status, 0, intercepted.stdout + intercepted.stderr);
  assert.equal(intercepted.stdout.match(/^PASS /gm).length, 10);
  assert.match(intercepted.stdout, /PASS coinbase/);
});
