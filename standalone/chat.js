'use strict';

const byId = id => document.getElementById(id);
const session = document.querySelector('meta[name="llmchat-session"]').content;
const messages = byId('messages');
const status = byId('status');
const prompt = byId('prompt');
const model = byId('model');
let turns = [];
let pending;

function headers() {
  return { 'Content-Type': 'application/json', 'X-LLMChat-Session': session, 'X-LLMChat-Key': byId('key').value.trim() };
}
async function request(path, options) {
  const response = await fetch(path, { ...options, headers: headers() });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Error(data.error?.message || 'HTTP ' + response.status);
  }
  return response;
}
async function refresh() {
  status.textContent = 'Loading models...';
  try {
    const data = await (await request('/models')).json();
    const prior = model.value;
    model.replaceChildren();
    const ids = new Set(['auto']);
    for (const item of data.data || []) if (item.available !== false && typeof item.id === 'string') ids.add(item.id);
    for (const id of ids) model.add(new Option(id === 'auto' ? 'Auto' : id, id));
    model.value = ids.has(prior) ? prior : 'auto';
    status.textContent = ids.size + ' models available';
  } catch (error) { status.textContent = error.message; }
}
function line(role, text) {
  const item = document.createElement('article');
  item.className = role;
  item.textContent = text;
  messages.append(item);
  item.scrollIntoView({ block: 'nearest' });
  return item;
}
async function readAnswer(response, addText) {
  if (!response.headers.get('content-type')?.includes('text/event-stream')) {
    const data = await response.json();
    addText(data.output_text || data.output?.flatMap(item => item.content || []).map(part => part.text || '').join('') || '');
    return;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      rest += decoder.decode(value, { stream: !done });
      const lines = rest.split('\n');
      rest = done ? '' : lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') return;
        if (!payload) continue;
        const event = JSON.parse(payload);
        if (event.error || event.type === 'response.failed') throw Error(event.error?.message || event.response?.error?.message || 'Response failed.');
        if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') addText(event.delta);
        if (event.type === 'response.completed') return;
      }
      if (done) return;
    }
  } finally { await reader.cancel().catch(() => {}); }
}
byId('refresh').onclick = refresh;
byId('start').onclick = async () => {
  byId('start').disabled = true;
  status.textContent = 'Starting FreeLLMAPI...';
  try {
    await request('/start-router', { method: 'POST' });
    status.textContent = 'Router is ready. Open the dashboard to find your key.';
  } catch (error) { status.textContent = error.message; }
  finally { byId('start').disabled = false; }
};
byId('stop').onclick = () => pending?.abort();
byId('reset').onclick = () => {
  if (pending) return;
  turns = [];
  messages.replaceChildren();
  status.textContent = '';
};
byId('composer').onsubmit = async event => {
  event.preventDefault();
  const text = prompt.value.trim();
  if (pending || !text) return;
  pending = new AbortController();
  byId('send').hidden = true;
  byId('stop').hidden = false;
  byId('reset').disabled = true;
  status.textContent = 'Waiting for response...';
  prompt.value = '';
  line('user', text);
  const turn = { role: 'user', content: text };
  let reply;
  try {
    const response = await request('/chat', {
      method: 'POST', signal: pending.signal, body: JSON.stringify({ model: model.value, input: [...turns, turn].slice(-16) })
    });
    await readAnswer(response, text => {
      if (!text) return;
      if (!reply) reply = line('assistant', '');
      reply.append(text);
      status.textContent = 'Receiving response...';
    });
    if (!reply) throw Error('The model returned no text.');
    status.textContent = '';
  } catch (error) {
    status.textContent = pending.signal.aborted ? 'Stopped' : error.message;
  } finally {
    if (reply) turns = [...turns, turn, { role: 'assistant', content: reply.textContent }].slice(-16);
    pending = undefined;
    byId('send').hidden = false;
    byId('stop').hidden = true;
    byId('reset').disabled = false;
    prompt.focus();
  }
};
prompt.onkeydown = event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    byId('composer').requestSubmit();
  }
};
refresh();
