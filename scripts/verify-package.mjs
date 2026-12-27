import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

mkdirSync('.local', { recursive: true });
const staging = mkdtempSync(resolve('.local', 'package-'));
const consumer = resolve(staging, 'consumer');
const run = (file, args, cwd = consumer) => execFileSync(file, args, {
  cwd, encoding: 'utf8', env: { ...process.env, TMPDIR: staging, NODE_PATH: '' },
});

const forbidden = [
  /\/(?:home|Users|workspace|root|private\/var|tmp)\//i,
  /[A-Z]:[\\/]+Users[\\/]/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:gh[pousr]_|github_pat_|npm_|sk-|xox[baprs]-)[\w-]{16,}/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /(?:api[_-]?key|secret|password|passphrase|_?authToken|access[_-]?token|private[_-]?key)['"]?\s*[:=]\s*['"]?[^\s'"]+/i,
  /https?:\/\/[^/\s]+:[^/\s]+@/,
];

try {
  const packed = run('npm', ['pack', '--json', '--pack-destination', staging], process.cwd());
  const [{ filename, name, version }] = JSON.parse(packed);
  const archive = resolve(staging, filename);
  const files = run('tar', ['-tzf', archive], staging).trim().split('\n');
  for (const file of files) {
    assert.match(file, /^package\/(?:package\.json|README\.md|LICENSE|dist\/(?:cli|index|indicator|venues)\.(?:js|d\.ts))$/);
    const contents = run('tar', ['-xOzf', archive, file], staging);
    assert.ok(!forbidden.some(pattern => pattern.test(contents)), 'Possible private material in ' + file);
  }
  for (const file of ['package.json', 'LICENSE', 'README.md', 'dist/index.d.ts', 'dist/cli.js']) {
    assert.ok(files.includes('package/' + file), 'Missing ' + file);
  }
  console.log(`PASS ${name}@${version} packed and scanned (${files.length} files)`);

  mkdirSync(consumer);
  writeFileSync(resolve(consumer, 'package.json'), '{"private":true,"type":"module"}');
  run('npm', ['install', '--omit=dev', '--ignore-scripts', '--no-fund', '--no-audit', archive]);
  run('npm', ['ls', '--all', '--omit=dev']);
  const help = run(resolve(consumer, 'node_modules/.bin/chande-kroll'), ['--help']);
  assert.match(help, /Usage: chande-kroll/);
  run(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { chandeKroll, compare, venues } from '${name}';
    assert.equal(typeof compare, 'function');
    assert.equal(venues.length, 10);
    const bars = Array.from({ length: 18 }, (_, i) => ({ time: i * 3600000, high: 12, low: 10, close: 11 }));
    assert.equal(chandeKroll(bars, { now: 18 * 3600000 }).atr, 2);
  `]);
  console.log('PASS isolated install, CLI and ESM calculation');
} finally {
  rmSync(staging, { recursive: true, force: true });
}
