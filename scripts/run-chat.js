#!/usr/bin/env node
'use strict';

const { execFileSync, spawn } = require('node:child_process');
const { resolve } = require('node:path');

const extension = resolve(__dirname, '..');
const workspace = resolve(process.argv[2] || process.cwd());
const args = ['--new-window', '--disable-extension=local.codex-chat-ui', '--extensionDevelopmentPath=' + extension, workspace];
const configuredCLI = process.env.LLMCHAT_VSCODE_CLI;
const windows = process.platform === 'win32';
let binary = configuredCLI || 'code';
if (windows && !configuredCLI) {
  try {
    binary = execFileSync('where.exe', ['code.cmd'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/)[0].trim();
  } catch {
    console.error('Put the VS Code command on PATH or set LLMCHAT_VSCODE_CLI.');
    process.exit(1);
  }
}
let command = binary;
let commandArgs = args;

if (windows && (!configuredCLI || /\.(cmd|bat)$/i.test(configuredCLI))) {
  // cmd expands percent signs even inside quotes. Reject shell syntax in the
  // launcher arguments, while allowing spaces and Vietnamese directory names.
  if ([binary, ...args].some(value => /[%!"\r\n]/.test(value))) {
    console.error('Use a VS Code executable path or a workspace path without %, !, or quotes.');
    process.exit(1);
  }
  command = process.env.ComSpec || 'cmd.exe';
  const quoted = [binary, ...args].map(value => '"' + value + '"').join(' ');
  commandArgs = ['/d', '/s', '/c', '"' + quoted + '"'];
}

const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== 'ELECTRON_RUN_AS_NODE'));
const child = spawn(command, commandArgs, { env, stdio: 'inherit', windowsVerbatimArguments: windows && command !== binary });
child.on('error', error => {
  console.error('Could not open VS Code. Ensure the code command is on PATH or set LLMCHAT_VSCODE_CLI. ' + error.message);
  process.exitCode = 1;
});
child.on('exit', code => { process.exitCode = code === 0 ? 0 : 1; });
