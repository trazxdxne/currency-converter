// @ts-check
/**
 * Runs Mozilla addons-linter against the packaged Firefox .xpi artifact.
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const manifestPath = path.join(ROOT, 'dist-firefox', 'manifest.json');
const fallbackManifestPath = path.join(ROOT, 'manifest.json');
const version = JSON.parse(
  fs.readFileSync(fs.existsSync(manifestPath) ? manifestPath : fallbackManifestPath, 'utf8')
).version;

const xpiPath = path.join(ROOT, 'dist-packages', `currency-converter-firefox-v${version}.xpi`);
const target = fs.existsSync(xpiPath) ? xpiPath : path.join(ROOT, 'dist-firefox');
const binPath = require.resolve('addons-linter/bin/addons-linter');

const res = spawnSync(process.execPath, [binPath, target], {
  stdio: 'inherit',
  cwd: ROOT
});

process.exit(res.status ?? 1);
