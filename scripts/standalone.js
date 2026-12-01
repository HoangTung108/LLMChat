'use strict';

const { createServer } = require('node:http');
const { randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const { readFile } = require('node:fs/promises');
const { homedir } = require('node:os');
const { join } = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { bundledRouter, routerOrigin } = require('../out/router');

const directory = join(process.env.LOCALAPPDATA || process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'LLMChat');
const startRouter = bundledRouter({ globalStorageUri: { fsPath: directory } });
const session = randomBytes(24).toString('hex');
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/chat.css', ['chat.css', 'text/css; charset=utf-8']],
  ['/chat.js', ['chat.js', 'text/javascript; charset=utf-8']]
]);

async function readPrompt(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 128 * 1024) throw Error('Message is too large.');
    chunks.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (typeof data.model !== 'string' || !data.model.trim() || data.model.length > 256) throw Error('Select a valid model.');
  const input = Array.isArray(data.input) ? data.input.slice(-16) : [];
  if (!input.length || input.some(turn => !['user', 'assistant'].includes(turn?.role) || typeof turn.content !== 'string')) {
    throw Error('Enter a message.');
  }
  return { model: data.model, input: input.map(({ role, content }) => ({ role, content })), stream: true };
}

const server = createServer(async (request, response) => {
  const origin = 'http://127.0.0.1:' + server.address().port;
  const status = (code, message) => {
    response.writeHead(code, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: { message } }));
  };
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (request.headers.host !== new URL(origin).host || (request.headers.origin && request.headers.origin !== origin)) {
    status(403, 'Local requests only.');
    return;
  }
  const asset = request.method === 'GET' && assets.get(request.url);
  try {
    if (asset) {
      const body = await readFile(join(__dirname, '..', 'standalone', asset[0]), 'utf8');
      response.writeHead(200, {
        'Content-Type': asset[1],
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"
      });
      response.end(request.url === '/' ? body.replace('__LOCAL_SESSION__', session) : body);
      return;
    }
    const route = request.method === 'GET' && ['/models', '/usage'].includes(request.url)
      ? request.url : request.method === 'POST' && request.url === '/chat' ? '/responses' : undefined;
    const start = request.method === 'POST' && request.url === '/start-router';
    if (!route && !start) { status(404, 'Route not found.'); return; }
    if (request.headers['x-llmchat-session'] !== session) { status(403, 'Reload LLMChat.'); return; }
    if (start) {
      await startRouter();
      response.writeHead(204);
      response.end();
      return;
    }
    const key = request.headers['x-llmchat-key'] || process.env.FREELMAPI_API_KEY || process.env.FREELLMAPI_API_KEY;
    if (!key) { status(401, 'Enter a FreeLLMAPI key and refresh.'); return; }
    const body = request.method === 'POST' ? JSON.stringify(await readPrompt(request)) : undefined;
    const abort = new AbortController();
    response.on('close', () => abort.abort());
    await startRouter();
    if (abort.signal.aborted) return;
    const upstream = await fetch(routerOrigin + '/v1' + route, {
      method: request.method, body, redirect: 'error', signal: abort.signal,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
    });
    response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') || 'application/json' });
    if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), response);
    else response.end();
  } catch (error) {
    if (response.destroyed) return;
    if (!response.headersSent) status(502, error.message);
    else response.destroy();
  }
});

server.listen(0, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port;
  console.log('LLMChat ' + url + ' — press Ctrl+C to stop');
  if (process.argv.includes('--no-open')) return;
  const [program, args] = process.platform === 'win32' ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const browser = spawn(program, args, { stdio: 'ignore', detached: true, windowsHide: true });
  browser.on('error', () => {});
  browser.unref();
});
