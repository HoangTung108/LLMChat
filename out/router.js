'use strict';

const { spawn } = require('node:child_process');
const { dirname, join } = require('node:path');
const { latestInstalled, stageLatest } = require('./routerUpdates');

const routerOrigin = 'http://127.0.0.1:31415';

async function routerIsRunning() {
  try {
    const response = await fetch(routerOrigin, { redirect: 'error', signal: AbortSignal.timeout(1500) });
    return response.ok && /<title>FreeLLMAPI\b/i.test(await response.text());
  } catch {
    return false;
  }
}

function bundledRouter(context, checkUpdates) {
  let startup;
  const root = join(context.globalStorageUri.fsPath, 'runtime');

  async function start() {
    if (await routerIsRunning()) return;
    let installed = await latestInstalled(root);
    if (!installed) {
      if (checkUpdates) await checkUpdates();
      else await stageLatest(root);
      installed = await latestInstalled(root);
    }
    if (!installed) throw new Error('No compatible FreeLLMAPI runtime is available. Check Runtime updates in Settings.');
    if (await routerIsRunning()) return;
    const env = { ...process.env };
    for (const key of Object.keys(env)) {
      if (key.toUpperCase() === 'ELECTRON_RUN_AS_NODE') delete env[key];
    }
    if (process.platform === 'linux') env.APPIMAGE_EXTRACT_AND_RUN = '1';
    const child = spawn(installed.executable, [], {
      cwd: dirname(installed.executable), detached: true, stdio: 'ignore', windowsHide: true, env
    });
    await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('spawn', resolve);
    });
    child.unref();
    for (let attempt = 0; attempt < 40; attempt++) {
      if (await routerIsRunning()) return;
      if (child.exitCode !== null && child.exitCode !== 0) break;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    throw new Error('FreeLLMAPI did not become ready on port 31415.');
  }

  return () => startup ??= start().finally(() => { startup = undefined; });
}

module.exports = { bundledRouter, routerIsRunning, routerOrigin };
