'use strict';

const { createHash } = require('node:crypto');
const { createWriteStream } = require('node:fs');
const { access, chmod, mkdir, mkdtemp, readdir, rename } = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { join, resolve } = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { promisify } = require('node:util');
// Electron treats .asar paths as virtual directories. Validate the physical archive.
const physicalFs = process.versions.electron ? require('original-fs').promises : require('node:fs/promises');

const api = 'https://api.github.com/repos/tashfeenahmed/freellmapi/releases/latest';
const releases = 'https://github.com/tashfeenahmed/freellmapi/releases/download/';
function platformRuntime(platform = process.platform, arch = process.arch) {
  if (platform === 'win32' && arch === 'x64') return { id: 'win-x64', suffix: '-win.zip', executable: 'FreeLLMAPI.exe' };
  if (platform === 'darwin' && ['x64', 'arm64'].includes(arch)) {
    return { id: 'macos-' + arch, suffix: '-macos-' + arch + '.zip', executable: 'FreeLLMAPI.app/Contents/MacOS/FreeLLMAPI' };
  }
  if (platform === 'linux' && arch === 'x64') return { id: 'linux-x64', suffix: '.AppImage', executable: 'FreeLLMAPI.AppImage' };
}

function compareVersions(left, right) {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

async function validateRuntime(folder, runtime) {
  const executable = join(folder, runtime.executable);
  await access(executable);
  if (runtime.id === 'win-x64') {
    const archive = await physicalFs.stat(join(folder, 'resources', 'app.asar'));
    if (!archive.isFile() || archive.size === 0) throw new Error('FreeLLMAPI app.asar is not a valid file.');
  }
  return executable;
}

async function latestInstalled(root, runtime = platformRuntime()) {
  if (!runtime) return;
  const entries = await readdir(root, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const candidates = entries.filter(entry => entry.isDirectory() && /^FreeLLMAPI-(?:\d+\.){2}\d+-/.test(entry.name) && entry.name.endsWith('-' + runtime.id))
    .map(entry => ({ dir: join(root, entry.name), version: entry.name.split('-')[1] }))
    .sort((a, b) => compareVersions(b.version, a.version));
  for (const candidate of candidates) {
    try {
      const executable = await validateRuntime(candidate.dir, runtime);
      return { ...candidate, executable };
    } catch { /* Skip incomplete installations. */ }
  }
}

async function extract(archive, staging, runtime) {
  if (process.platform === 'linux') {
    await mkdir(staging);
    const executable = join(staging, runtime.executable);
    // Keep the verified archive in place for AppImage's native launcher.
    await rename(archive, executable);
    await chmod(executable, 0o755);
    return staging;
  }
  if (process.platform === 'darwin') {
    await promisify(execFile)('/usr/bin/ditto', ['-x', '-k', archive, staging], { timeout: 120000 });
    await access(join(staging, runtime.executable));
    return staging;
  }
  const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  await promisify(execFile)(powershell, [
    '-NoProfile', '-NonInteractive', '-Command',
    "$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:HWANG_ROUTER_ARCHIVE, $env:HWANG_ROUTER_STAGING)"
  ], { windowsHide: true, timeout: 120000, env: { ...process.env, HWANG_ROUTER_ARCHIVE: archive, HWANG_ROUTER_STAGING: staging } });
  const entries = await readdir(staging, { withFileTypes: true });
  const folder = entries.length === 1 && entries[0].isDirectory() ? join(staging, entries[0].name) : staging;
  await validateRuntime(folder, runtime);
  return folder;
}

async function stageLatest(root) {
  const runtime = platformRuntime();
  if (!runtime) return 'FreeLLMAPI has no desktop release for ' + process.platform + ' ' + process.arch + '.';
  const response = await fetch(api, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('GitHub returned HTTP ' + response.status);
  const release = await response.json();
  const version = /^v((?:\d+\.){2}\d+)$/.exec(release.tag_name)?.[1];
  if (!version || release.draft || release.prerelease) throw new Error('No stable release found.');
  const installed = await latestInstalled(root);
  if (compareVersions(version, installed?.version || '0.0.0') <= 0) return 'Latest available runtime: ' + version;
  const name = 'FreeLLMAPI-' + version + runtime.suffix;
  const url = releases + 'v' + version + '/' + name;
  const asset = release.assets?.find(item => item.name === name && item.browser_download_url === url);
  const digest = /^sha256:([a-f0-9]{64})$/i.exec(asset?.digest)?.[1];
  if (!digest || !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > 400_000_000) {
    throw new Error('No matching release asset with a valid SHA-256 digest.');
  }

  root = resolve(root);
  await mkdir(root, { recursive: true });
  const temporary = await mkdtemp(join(root, 'download-'));
  const archive = join(temporary, name);
  const destination = join(root, 'FreeLLMAPI-' + version + '-' + runtime.id);
  try {
    const download = await fetch(url, { signal: AbortSignal.timeout(300000) });
    if (!download.ok || !download.body) throw new Error('Download returned HTTP ' + download.status);
    const hash = createHash('sha256');
    let size = 0;
    const verify = new Transform({ transform(chunk, _, callback) {
      size += chunk.length;
      if (size > asset.size) return callback(new Error('Release asset exceeds its expected size.'));
      hash.update(chunk);
      callback(null, chunk);
    } });
    await pipeline(Readable.fromWeb(download.body), verify, createWriteStream(archive, { flags: 'wx' }));
    if (size !== asset.size || hash.digest('hex') !== digest.toLowerCase()) throw new Error('Release checksum mismatch.');
    const staging = join(temporary, 'extracted');
    const folder = await extract(archive, staging, runtime);
    try {
      await rename(folder, destination);
    } catch (error) {
      try { await validateRuntime(destination, runtime); }
      catch { throw error; }
    }
    return 'FreeLLMAPI ' + version + ' is ready for the next router start.';
  } finally {
    // Only remove the staging directory created for this download.
    await physicalFs.rm(temporary, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { latestInstalled, stageLatest, platformRuntime };
