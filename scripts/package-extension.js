// @ts-check
/**
 * Zero-dependency POSIX ZIP/XPI packager for Chromium, Firefox AMO, and AMO source review.
 * Always writes forward-slash entry paths, UTF-8 flag 0x0800, and Unix 0644 file modes.
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const SOURCE_EXCLUDED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'dist-firefox',
  'dist-packages',
  'coverage',
  'test-results',
  'playwright-report',
  'blob-report'
]);

const SENSITIVE_FILE_RE = /\.(?:log|pem|key|p12|pfx|crt|swp|swo)$/i;
const IGNORED_BASENAMES = new Set(['.DS_Store', 'Thumbs.db']);

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

/**
 * Computes IEEE CRC-32 checksum for a Buffer.
 * @param {Buffer} buf
 * @returns {number}
 */
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Normalizes a relative archive entry path to POSIX forward slashes without leading slashes.
 * @param {string} rawPath
 * @returns {string}
 */
function toPosixEntryPath(rawPath) {
  return String(rawPath).replace(/\\/g, '/').replace(/^\/+/, '');
}

/**
 * Returns true for environment, key, log, or OS metadata files that must never enter source archives.
 * @param {string} relPath
 * @returns {boolean}
 */
function isSensitiveSourceFile(relPath) {
  const base = path.posix.basename(toPosixEntryPath(relPath));
  if (base === '.env' || base.startsWith('.env.')) return true;
  if (IGNORED_BASENAMES.has(base)) return true;
  return SENSITIVE_FILE_RE.test(base);
}

/**
 * Builds a deterministic POSIX ZIP buffer from `{ name, data }` entries.
 * Uses DEFLATE when strictly smaller than STORE; sets UTF-8 flag and Unix 0o100644 mode.
 * @param {Array<{ name: string, data: Buffer }>} rawEntries
 * @returns {Buffer}
 */
function createZipBuffer(rawEntries) {
  const entries = rawEntries
    .map((entry) => ({
      name: toPosixEntryPath(entry.name),
      data: entry.data
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  /** @type {Buffer[]} */
  const localParts = [];
  /** @type {Buffer[]} */
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const uncompressed = entry.data;
    const checksum = crc32(uncompressed);
    const deflated = zlib.deflateRawSync(uncompressed, { level: 9 });
    const useDeflate = deflated.length < uncompressed.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? deflated : uncompressed;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0x0021, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(0x0314, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x0021, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    localParts.push(localHeader, nameBuf, payload);
    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

/**
 * Recursively collects files under `baseDir` using an optional filter predicate.
 * @param {string} baseDir
 * @param {{
 *   excludeDirs?: Set<string>,
 *   excludeDir?: (name: string, relPath: string) => boolean,
 *   excludeFile?: (relPath: string) => boolean
 * }} [options]
 * @returns {Array<{ name: string, data: Buffer }>}
 */
function collectDirectoryEntries(baseDir, options = {}) {
  const excludeDirs = options.excludeDirs || new Set();
  const excludeDir = options.excludeDir || (() => false);
  const excludeFile = options.excludeFile || (() => false);
  /** @type {Array<{ name: string, data: Buffer }>} */
  const entries = [];

  /** @param {string} currentDir */
  function walk(currentDir) {
    const dirItems = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const item of dirItems) {
      const absPath = path.join(currentDir, item.name);
      const relPosix = toPosixEntryPath(path.relative(baseDir, absPath));
      if (item.isDirectory()) {
        if (excludeDirs.has(item.name) || excludeDir(item.name, relPosix)) continue;
        walk(absPath);
      } else if (item.isFile()) {
        if (excludeFile(relPosix)) continue;
        entries.push({
          name: relPosix,
          data: fs.readFileSync(absPath)
        });
      }
    }
  }

  walk(baseDir);
  return entries;
}

/**
 * Collects git-tracked source files when `rootDir` is a git worktree root.
 * Returns `null` when `rootDir` is not a git repository root.
 * @param {string} rootDir
 * @returns {Array<{ name: string, data: Buffer }> | null}
 */
function collectGitTrackedEntries(rootDir) {
  try {
    const topLevel = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    const canonical = (/** @type {string} */ p) => {
      const resolved = fs.realpathSync.native(p);
      return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    };
    if (!topLevel || canonical(topLevel) !== canonical(rootDir)) {
      return null;
    }
    const raw = execFileSync('git', ['ls-files', '-z'], {
      cwd: rootDir,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    const relPaths = raw.toString('utf8').split('\0').filter(Boolean);
    /** @type {Array<{ name: string, data: Buffer }>} */
    const entries = [];
    for (const rel of relPaths) {
      const posixPath = toPosixEntryPath(rel);
      if (isSensitiveSourceFile(posixPath)) continue;
      const absPath = path.join(rootDir, rel);
      if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) continue;
      entries.push({ name: posixPath, data: fs.readFileSync(absPath) });
    }
    return entries;
  } catch {
    return null;
  }
}

/**
 * Collects clean repository source files for AMO source review submission.
 * Prefers git-tracked files to avoid bundling untracked secrets or local artifacts.
 * @param {string} rootDir
 * @returns {Array<{ name: string, data: Buffer }>}
 */
function collectSourceEntries(rootDir) {
  const tracked = collectGitTrackedEntries(rootDir);
  if (tracked !== null) {
    return tracked;
  }
  return collectDirectoryEntries(rootDir, {
    excludeDirs: SOURCE_EXCLUDED_DIRS,
    excludeDir: (name) => name.startsWith('.') && name !== '.github',
    excludeFile: isSensitiveSourceFile
  });
}

/**
 * Writes Chromium `.zip`, Firefox `.xpi`, and AMO source `.zip` archives into `dist-packages/`.
 * @param {string} [rootDir]
 * @returns {{ version: string, chromiumZip: string, firefoxXpi: string, sourceZip: string }}
 */
function packageExtensions(rootDir = path.resolve(__dirname, '..')) {
  const distManifestPath = path.join(rootDir, 'dist', 'manifest.json');
  const rootManifestPath = path.join(rootDir, 'manifest.json');
  const manifestPath = fs.existsSync(distManifestPath) ? distManifestPath : rootManifestPath;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const version = String(manifest.version);

  const outDir = path.join(rootDir, 'dist-packages');
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const chromiumZip = path.join(outDir, `currency-converter-chromium-v${version}.zip`);
  const firefoxXpi = path.join(outDir, `currency-converter-firefox-v${version}.xpi`);
  const sourceZip = path.join(outDir, `currency-converter-source-v${version}.zip`);

  const chromiumEntries = collectDirectoryEntries(path.join(rootDir, 'dist'));
  const firefoxEntries = collectDirectoryEntries(path.join(rootDir, 'dist-firefox'));
  const sourceEntries = collectSourceEntries(rootDir);

  fs.writeFileSync(chromiumZip, createZipBuffer(chromiumEntries));
  fs.writeFileSync(firefoxXpi, createZipBuffer(firefoxEntries));
  fs.writeFileSync(sourceZip, createZipBuffer(sourceEntries));

  return { version, chromiumZip, firefoxXpi, sourceZip };
}

if (require.main === module) {
  const result = packageExtensions();
  console.log(
    `Packaged v${result.version}:\n  ${path.relative(process.cwd(), result.chromiumZip)}\n  ${path.relative(process.cwd(), result.firefoxXpi)}\n  ${path.relative(process.cwd(), result.sourceZip)}`
  );
}

module.exports = {
  crc32,
  toPosixEntryPath,
  isSensitiveSourceFile,
  createZipBuffer,
  collectDirectoryEntries,
  collectSourceEntries,
  packageExtensions
};
