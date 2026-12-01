const vscode = acquireVsCodeApi();
const form = document.getElementById('composer');
const input = document.getElementById('prompt');
const model = document.getElementById('model');
const stop = document.getElementById('stop');
const send = document.getElementById('send');
const thread = document.getElementById('thread');
const messages = document.getElementById('messages');
const welcome = document.getElementById('welcome');
const status = document.getElementById('status');
const state = vscode.getState() || {};
let history = [];
let sessions = [];
let active;
let loaded = false;
const historyToggle = document.getElementById('historyToggle');
const historyPanel = document.getElementById('historyPanel');
const historyList = document.getElementById('historyList');
const title = document.getElementById('conversationTitle');
let sequence = 0;
let pending;
let attachments = [];
const attachmentList = document.getElementById('attachments');
const addFile = document.getElementById('addFile');
let partial = '';
const copyActions = new Map();
let queued = '';
let stopping = false;
let live;
let frame = 0;

let configuredModel;
let catalog = [];

function renderModels(selection) {
  const models = new Map();
  for (const item of catalog) {
    if (typeof item?.id === 'string' && item.id.trim()) models.set(item.id, item.available !== false);
  }
  if (!models.has(configuredModel)) models.set(configuredModel, true);
  model.replaceChildren();
  for (const [id, available] of models) {
    const option = new Option((id === 'auto' ? 'Auto' : id) + (available ? '' : ' (unavailable)'), id);
    option.disabled = !available;
    model.add(option);
  }
  const selected = [selection, configuredModel, 'auto'].find(id => models.get(id))
    || [...models.keys()].find(id => models.get(id));
  model.value = selected || '';
}

input.value = state.draft || '';

function scrollToEnd() {
  thread.scrollTop = thread.scrollHeight;
}

function append(message) {
  welcome.hidden = true;
  const item = document.createElement('article');
  item.className = message.role;
  const label = document.createElement('strong');
  label.textContent = { user: 'You', assistant: 'LLMChat', error: 'Request failed' }[message.role];
  const body = document.createElement('div');
  body.className = 'content';
  if (message.role === 'assistant') formatAnswer(body, message.content);
  else body.textContent = message.content;
  if (message.role !== "user") item.append(label);
  item.append(body);
  messages.append(item);
  return body;
}

function appendInline(element, text) {
  const tokens = /(`[^`\r\n]+`|\*\*[^*\r\n]+\*\*)/g;
  let cursor = 0;
  for (const token of text.matchAll(tokens)) {
    element.append(text.slice(cursor, token.index));
    const code = token[0].charCodeAt(0) === 96;
    const node = document.createElement(code ? 'code' : 'strong');
    node.textContent = token[0].slice(code ? 1 : 2, code ? -1 : -2);
    element.append(node);
    cursor = token.index + token[0].length;
  }
  element.append(text.slice(cursor));
}

function renderAttachments(items) {
  attachments = items;
  attachmentList.replaceChildren();
  attachmentList.hidden = !items.length;
  for (const file of items) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'attachment-chip';
    const name = document.createElement('span');
    name.textContent = file.name;
    const remove = document.createElement('span');
    remove.textContent = '×';
    remove.setAttribute('aria-hidden', 'true');
    chip.append(name, remove);
    chip.title = file.path;
    chip.setAttribute('aria-label', 'Remove ' + file.name);
    chip.addEventListener('click', () => vscode.postMessage({ type: 'removeFile', id: file.id }));
    attachmentList.append(chip);
  }
}

addFile.addEventListener('click', () => vscode.postMessage({ type: 'pickFiles' }));

function renderQuota(metrics) {
  const summary = document.getElementById('quotaSummary');
  const overall = metrics.find(metric => metric.limit > 0 && !metric.scope) || metrics.find(metric => metric.limit > 0);
  summary.textContent = overall
    ? (overall.used / overall.limit).toLocaleString(undefined, { style: 'percent', maximumFractionDigits: 1 }) + ' used'
    : metrics.length ? 'Usage' : '';
  const target = document.getElementById('quotaValue');
  target.replaceChildren();
  if (!metrics.length) { target.textContent = 'Usage unavailable'; return; }
  const number = new Intl.NumberFormat();
  for (const { unit, used, limit, scope } of metrics) {
    const row = document.createElement('div');
    row.className = 'quota-metric';
    const text = document.createElement('span');
    const prefix = scope ? scope + ' · ' : '';
    if (limit > 0) {
      const percent = used / limit * 100;
      text.textContent = prefix + number.format(used) + ' / ' + number.format(limit) + ' ' + unit + ' · '
        + percent.toLocaleString(undefined, { maximumFractionDigits: 1 }) + '% used';
      const bar = document.createElement('progress');
      bar.max = limit;
      bar.value = Math.min(used, limit);
      bar.setAttribute('aria-label', prefix + unit + ' used');
      row.append(text, bar);
    } else {
      text.textContent = prefix + number.format(used) + (limit === 0 ? ' / 0 ' : ' ') + unit + ' used'
        + (limit === undefined ? ' · no limit reported' : '');
      row.append(text);
    }
    target.append(row);
  }
}

function formatAnswer(body, text) {
  body.replaceChildren();
  const blocks = text.replace(/\r\n/g, '\n').split(/^ {0,3}\x60{3}([^\n]*)\n([\s\S]*?)^ {0,3}\x60{3}[ \t]*(?:\n|$)/gm);
  blocks.forEach((block, index) => {
    if (index % 3 === 1) return;
    if (index % 3 === 2) {
      if (blocks[index - 1].trim() === 'llmchat-edit') {
        try {
          const proposal = JSON.parse(block);
          if (typeof proposal.path === 'string' && typeof proposal.before === 'string' && typeof proposal.after === 'string') {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'preview-edit';
            button.textContent = 'Review edit: ' + proposal.path;
            button.addEventListener('click', () => vscode.postMessage({ type: 'previewEdit', proposal: block }));
            body.append(button);
            return;
          }
        } catch { /* Display malformed proposals as plain code. */ }
      }
      const panel = document.createElement('figure');
      panel.className = 'answer-code';
      const toolbar = document.createElement('figcaption');
      const language = document.createElement('span');
      language.textContent = blocks[index - 1].trim().split(/\s+/)[0] || 'Code';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = 'Copy';
      copy.setAttribute('aria-label', 'Copy ' + language.textContent + ' code');
      const codeText = block.replace(/\n$/, '');
      copy.addEventListener('click', () => {
        const id = crypto.randomUUID();
        copyActions.set(id, copy);
        setTimeout(() => copyActions.delete(id), 4000);
        vscode.postMessage({ type: 'copyCode', id, text: codeText });
      });
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = codeText;
      pre.append(code);
      toolbar.append(language, copy);
      panel.append(toolbar, pre);
      body.append(panel);
      return;
    }
    let list;
    let paragraph = [];
    const flushParagraph = () => {
      if (!paragraph.length) return;
      const element = document.createElement('p');
      appendInline(element, paragraph.join('\n'));
      body.append(element);
      paragraph = [];
    };
    for (const line of block.split('\n')) {
      const bullet = line.match(/^\s{0,3}([-+*]|\d+[.)])\s+(.+)$/);
      const heading = line.match(/^#{1,6}\s+(.+)$/);
      if (bullet) {
        flushParagraph();
        const ordered = /^\d/.test(bullet[1]);
        const tag = ordered ? 'OL' : 'UL';
        if (list?.tagName !== tag) {
          list = document.createElement(tag.toLowerCase());
          if (ordered) list.start = Number.parseInt(bullet[1], 10);
          body.append(list);
        }
        const item = document.createElement('li');
        appendInline(item, bullet[2]);
        list.append(item);
        continue;
      }
      if (list && /^\s{2,}\S/.test(line)) {
        list.lastElementChild.append(' ');
        appendInline(list.lastElementChild, line.trim());
        continue;
      }
      list = undefined;
      if (!line.trim() || heading) flushParagraph();
      if (heading) {
        const element = document.createElement('h3');
        appendInline(element, heading[1]);
        body.append(element);
      } else if (line.trim()) paragraph.push(line);
    }
    flushParagraph();
  });
}

function createSession(text, messages) {
  const session = { id: crypto.randomUUID(), title: text.replace(/\s+/g, ' ').trim().slice(0, 66) || 'Chat', messages };
  sessions.unshift(session);
  sessions = sessions.slice(0, 40);
  return session;
}

function toggleHistory(open) {
  historyPanel.hidden = !open;
  historyToggle.setAttribute('aria-expanded', String(open));
  if (!open) return;
  historyList.replaceChildren();
  if (!sessions.length) {
    const empty = document.createElement('p');
    empty.className = 'history-empty';
    empty.textContent = 'Conversations will appear here after you send a message.';
    historyList.append(empty);
  }
  for (const session of sessions) {
    const button = document.createElement('button');
    button.type = 'button';
    const label = document.createElement('strong');
    label.textContent = session.title;
    button.title = session.title;
    button.append(label);
    const latest = [...session.messages].reverse().find(message => message.content && message.role !== 'error');
    const summary = latest?.content.replace(/\s+/g, ' ').trim().slice(0, 110);
    if (summary && summary !== session.title) {
      const preview = document.createElement('span');
      preview.textContent = summary;
      button.append(preview);
    }
    if (session.id === active) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => {
      if (session.id === active) closeHistory();
      else openSession(session);
    });
    historyList.append(button);
  }
  (historyList.querySelector('[aria-current]') || historyList.querySelector('button')
    || document.getElementById('closeHistory')).focus();
}

function persist() {
  vscode.postMessage({ type: 'saveHistory', sessions, active });
}

function openSession(session, saveSelection = true) {
  if (saveSelection) {
    renderAttachments([]);
    vscode.postMessage({ type: "clearFiles" });
  }
  if (pending !== undefined) {
    flush();
    if (partial) history.push({ role: 'assistant', content: partial });
    vscode.postMessage({ type: 'reset' });
  }
  pending = undefined;
  clearStream();
  active = session?.id;
  history = session?.messages || [];
  title.textContent = session?.title || 'New chat';
  messages.replaceChildren();
  welcome.hidden = history.length > 0;
  history.forEach(append);
  status.textContent = '';
  toggleHistory(false);
  if (saveSelection) {
    input.value = '';
    persist();
    input.focus();
  }
  update();
  scrollToEnd();
}

function closeHistory() {
  toggleHistory(false);
  historyToggle.focus();
}

historyToggle.addEventListener('click', () => toggleHistory(historyPanel.hidden));
document.getElementById('closeHistory').addEventListener('click', closeHistory);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !historyPanel.hidden) {
    event.preventDefault();
    closeHistory();
  }
});

function save() {
  vscode.setState({ model: configuredModel === undefined ? state.model : model.value, defaultModel: configuredModel ?? state.defaultModel, draft: input.value });
}

function update() {
  addFile.disabled = pending !== undefined;
  document.getElementById('modelLabel').textContent = model.value === 'auto' ? 'Auto' : model.value || 'Model';
  send.disabled = !loaded || !model.value || pending !== undefined || !input.value.trim();
  send.hidden = pending !== undefined;
  stop.hidden = pending === undefined;
  stop.disabled = stopping;
  save();
}

form.addEventListener('submit', event => {
  event.preventDefault();
  if (send.disabled) return;
  input.focus();
  const text = input.value.trim();
  const turns = history.slice(-16).filter(turn => turn.role === 'user' || turn.role === 'assistant');
  if (!active) {
    const session = createSession(text, history);
    active = session.id;
    title.textContent = session.title;
  }
  const message = { role: 'user', content: text };
  history.push(message);
  persist();
  append(message);
  pending = ++sequence;
  input.value = '';
  status.textContent = 'Waiting for response…';
  update();
  vscode.postMessage({ type: 'send', id: pending, text, turns, model: model.value, files: attachments.map(file => file.id) });
  scrollToEnd();
});

input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault();
    form.requestSubmit();
  }
});
input.addEventListener('input', update);
model.addEventListener('change', update);
stop.addEventListener('click', () => {
  stopping = true;
  stop.disabled = true;
  status.textContent = 'Stopping…';
  vscode.postMessage({ type: 'stop' });
});

function isNearBottom() {
  return thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
}

function flush() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  if (!queued) return;
  const follow = isNearBottom();
  if (!live) {
    live = document.createTextNode('');
    append({ role: 'assistant', content: '' }).append(live);
    if (!stopping) status.textContent = 'Writing response…';
  }
  live.appendData(queued);
  partial += queued;
  queued = '';
  if (follow) scrollToEnd();
}

function clearStream() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  live = undefined;
  partial = '';
  queued = '';
  stopping = false;
}

document.querySelectorAll('[data-prompt]').forEach(button => {
  button.addEventListener('click', () => {
    input.value = button.dataset.prompt;
    input.focus();
    update();
  });
});

document.getElementById('reset').addEventListener('click', () => openSession());

window.addEventListener('message', ({ data }) => {
  if (data.type === 'copiedCode') {
    const button = copyActions.get(data.id);
    copyActions.delete(data.id);
    if (button) {
      button.textContent = 'Copied';
      setTimeout(() => { button.textContent = 'Copy'; }, 1500);
    }
    return;
  }
  if (data.type === 'history') {
    if (loaded) return;
    loaded = true;
    sessions = data.data?.sessions || [];
    let session = sessions.find(item => item.id === data.data?.active);
    if (!data.data && Array.isArray(state.history) && state.history.length) {
      session = createSession(state.history.find(turn => turn.role === 'user')?.content || 'Previous chat', state.history);
      active = session.id;
      persist();
    }
    openSession(session, false);
  }
  if (data.type === 'settings') {
    const previousDefault = configuredModel ?? state.defaultModel;
    const previousSelection = configuredModel === undefined ? state.model : model.value;
    configuredModel = data.model;
    catalog = [];
    renderModels(previousDefault === data.model ? previousSelection : data.model);
    document.getElementById('modelStatus').textContent = 'Loading models…';
    update();
  }
  if (data.type === 'models') {
    if (!data.error) {
      catalog = data.models;
      renderModels(model.value);
    }
    const summary = data.error ? 'Model list unavailable' : model.options.length + ' models';
    document.getElementById('modelStatus').textContent = summary;
    model.title = summary;
    update();
  }
  if (data.type === 'attachments') renderAttachments(data.items);
  if (data.type === 'usage') renderQuota(data.metrics);
  if (data.type === 'focus') input.focus();
  if (pending === undefined || data.id !== pending) return;
  if (data.type === 'progress' && !stopping) status.textContent = data.stage + '…';
  if (data.type === 'delta') {
    queued += data.delta;
    if (!frame) frame = requestAnimationFrame(flush);
    return;
  }
  if (data.type !== 'reply') return;
  const nearBottom = isNearBottom();
  flush();
  pending = undefined;
  status.textContent = data.stopped ? 'Stopped' : data.error ? 'Request failed' : 'Response complete';
  if (live) {
    if (!data.stopped && !data.error && partial !== data.content) {
      partial = data.content;
      live.data = partial;
    }
    formatAnswer(live.parentNode, partial);
    history.push({ role: 'assistant', content: partial });
  }
  if (!live || data.stopped || data.error) {
    const message = { role: data.error ? 'error' : 'assistant', content: data.content };
    history.push(message);
    append(message);
  }
  clearStream();
  update();
  persist();
  if (nearBottom) scrollToEnd();
});

history.forEach(append);
update();
scrollToEnd();


document.getElementById('settingsToggle').addEventListener('click', () => vscode.postMessage({ type: 'settings' }));
document.querySelectorAll('[data-action]').forEach(button => {
  button.addEventListener('click', () => {
    if (button.dataset.action === 'refresh') {
      document.getElementById('quotaValue').textContent = 'Refreshing…';
      document.getElementById('modelStatus').textContent = 'Refreshing models…';
    }
    vscode.postMessage({ type: button.dataset.action });
  });
});
vscode.postMessage({ type: 'ready', previousSkill: state.skill });
