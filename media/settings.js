const vscode = acquireVsCodeApi();
const skill = document.getElementById('skill');
const updateButton = document.querySelector('[data-action="checkRouterUpdate"]');
const copyButton = document.querySelector('[data-action="copyPath"]');
const copyStatus = document.getElementById('copyPathStatus');
let copyTimer;
skill.disabled = true;
window.addEventListener('message', ({ data }) => {
  if (data.type === 'routerUpdate') {
    document.getElementById('routerUpdateStatus').textContent = data.text;
    updateButton.disabled = data.busy;
    updateButton.querySelector('span').textContent = data.busy ? 'Checking...' : 'Check for updates';
    return;
  }
  if (data.type === 'copyPathResult') {
    clearTimeout(copyTimer);
    copyButton.disabled = false;
    copyButton.querySelector('span').textContent = data.ok ? 'Copied' : 'Try again';
    copyStatus.textContent = data.ok ? 'Installation path copied' : 'Could not copy the installation path';
    copyTimer = setTimeout(() => { copyButton.querySelector('span').textContent = 'Copy path'; }, 2200);
    return;
  }
  if (data.type === 'router') {
    document.getElementById('routerStatus').textContent = data.text;
    return;
  }
  document.getElementById('endpointPath').value = data.endpoint;
  document.getElementById('defaultModel').value = data.model;
  document.getElementById('keyStatus').textContent = data.keyStored ? 'API key saved in VS Code' : 'No API key saved in VS Code';
  document.getElementById('apiKey').value = '';
  document.getElementById('installPath').textContent = data.path;
  document.getElementById('skillsPath').textContent = data.error || data.folder;
  skill.querySelector('[data-local]')?.remove();
  if (data.names.length) {
    const group = document.createElement('optgroup');
    group.label = 'Installed';
    group.dataset.local = '';
    for (const name of data.names) group.append(new Option(name, 'local:' + name));
    skill.append(group);
  }
  skill.value = data.active;
  if (skill.selectedIndex < 0) skill.value = '';
  skill.disabled = false;
});
skill.addEventListener('change', () => vscode.postMessage({ type: 'selectSkill', value: skill.value }));
document.querySelectorAll('[data-action]').forEach(button => {
  button.addEventListener('click', () => {
    if (button === updateButton || button === copyButton) button.disabled = true;
    if (button === copyButton) copyStatus.textContent = '';
    vscode.postMessage({ type: button.dataset.action });
  });
});
vscode.postMessage({ type: 'skillsRefresh' });

document.getElementById('connection').addEventListener('submit', event => {
  event.preventDefault();
  vscode.postMessage({ type: 'saveConnection', endpoint: document.getElementById('endpointPath').value,
    model: document.getElementById('defaultModel').value, key: document.getElementById('apiKey').value });
});

const sections = document.querySelectorAll('[data-section]');
sections.forEach(button => button.addEventListener('click', () => {
  sections.forEach(item => {
    const selected = item === button;
    if (selected) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
    document.getElementById(item.dataset.section).hidden = !selected;
  });
}));
vscode.postMessage({ type: 'routerStatus' });
