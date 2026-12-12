import { briefs, projectId } from './data.mjs';
import { createMockApi } from './mock-api.mjs';

window.fetch = createMockApi(location.origin);

const overview = '#overview';
const discovery = '#discovery/' + projectId + '?source=nox';
const unavailableViews = new Set(['settings', 'mail', 'integrations']);
const restrictedControls = [
  '[data-nav="settings"]', '[data-nav="mail"]', '[data-nav="integrations"]',
  '[data-mail]', '[data-integration-open]', '#openImport', '#exportCsv', '#exportJson', '#legacyImport',
].join(',');
const seededPlans = new WeakSet();
const seededSearches = new Set();

const openedRuns = new WeakSet();

const viewName = hash => hash.slice(1).split(/[/?]/, 1)[0];

function resolveRoute() {
  if (!location.hash || unavailableViews.has(viewName(location.hash))) {
    history.replaceState(null, '', overview);
  } else if (/^#discovery(?:\?source=(?:nox|discover|manual))?$/.test(location.hash)) {
    const scope = location.hash.split('?')[1];
    history.replaceState(null, '', '#discovery/' + projectId + '?' + (scope || 'source=nox'));
  }
}

function forbiddenLink(href) {
  if (!href) return false;
  if (href.startsWith('#')) return unavailableViews.has(viewName(href));
  const url = new URL(href, location.href);
  return url.origin !== location.origin || /(?:^|\/)api(?:\/|$)|\/signin-with-chatgpt/.test(url.pathname);
}

function enhanceLabels() {
  const storage = document.querySelector('#storageStatus');
  if (storage.textContent !== '浏览器内的模拟数据') storage.textContent = '浏览器内的模拟数据';
  const provider = document.querySelector('.nox-credit-pill.is-ok > span:nth-child(2)');
  if (provider?.textContent.startsWith('聚星已连接')) {
    provider.textContent = provider.textContent.replace('聚星已连接 · 剩余', '模拟额度 · 剩余');
  }
  const connection = document.querySelector('.screening-connection [role="status"]');
  if (connection?.textContent.startsWith('YouTube 与 DeepSeek')) connection.textContent = '当前使用预设的 YouTube 与模型样例。';
  const footer = document.querySelector('.tablefoot > span');
  if (footer?.textContent.includes('后台保存')) footer.textContent = '团队共享档案 / 本次体验';
}

function hideUnavailableControls() {
  for (const control of document.querySelectorAll(restrictedControls)) {
    control.closest('.timeline')?.setAttribute('hidden', '');
    control.hidden = true;
  }
  for (const anchor of document.querySelectorAll('a[href]')) {
    if (!forbiddenLink(anchor.getAttribute('href'))) continue;
    anchor.hidden = true;
    anchor.removeAttribute('href');
    anchor.removeAttribute('target');
  }
}

function addFollowupControls() {
  if (viewName(location.hash) !== 'followups') return;
  for (const original of document.querySelectorAll('.task [data-record][data-project]')) {
    if (original.parentElement.querySelector('[data-demo-complete]')) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'textbtn demo-complete';
    button.dataset.demoComplete = original.dataset.record;
    button.dataset.demoProject = original.dataset.project;
    button.textContent = '标记完成';
    original.insertAdjacentElement('afterend', button);
  }
}

function input(field, value) {
  if (!field) return;
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

function prepareDiscovery(root) {
  const provider = root.querySelector('.nox-workbench');
  if (!provider) {
    const savedRun = root.querySelector('button[data-screening-action="select"]');
    if (savedRun && !root.querySelector('.screening-controls') && !openedRuns.has(root)) {
      openedRuns.add(root);
      savedRun.click();
    }
    return;
  }
  const selected = document.querySelector('[data-discovery-project]')?.value || projectId;
  if (seededSearches.has(selected)) return;
  const plan = root.querySelector('[data-nox-action="select_lane"]');
  const generate = root.querySelector('[data-nox-action="generate_plan"]:enabled');
  const brief = root.querySelector('[data-nox-brief]');
  if (!plan && generate && brief && briefs[selected] && !seededPlans.has(root)) {
    seededPlans.add(root);
    input(brief, briefs[selected]);
    generate.click();
    return;
  }
  const form = root.querySelector('form[data-nox-form="search"]');
  if (plan && form && briefs[selected] && !seededSearches.has(selected)) {
    seededSearches.add(selected);
    form.requestSubmit();
  }
}

function enhance() {
  hideUnavailableControls();
  enhanceLabels();
  addFollowupControls();
  const root = document.querySelector('#screening-root');
  if (root) prepareDiscovery(root);
}

function refreshFollowups(button) {
  button.disabled = true;
  void fetch('/api/crm', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'demo.complete_followup',
      input: { creator_id: button.dataset.demoComplete, project_id: button.dataset.demoProject },
    }),
  }).then(response => {
    if (response.ok) document.querySelector('#refresh').click();
    else button.disabled = false;
  });
}

function guardClick(event) {
  const control = event.target.closest?.('button,a');
  if (!control) return;
  const href = control.getAttribute('href');
  if (control.matches(restrictedControls) || forbiddenLink(href)) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (control.id === 'resetDemo') {
    event.preventDefault();
    event.stopImmediatePropagation();
    history.replaceState(null, '', overview);
    location.reload();
  } else if (control.dataset.nav === 'discovery' || href === '#discovery') {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (location.hash !== discovery) { window.scrollTo(0,0); location.hash = discovery; }
  } else if (control.dataset.demoComplete) {
    event.preventDefault();
    event.stopImmediatePropagation();
    refreshFollowups(control);
  }
}

resolveRoute();
window.addEventListener('hashchange', resolveRoute, { capture: true });
document.addEventListener('click', guardClick, { capture: true });
document.addEventListener('auxclick', guardClick, { capture: true });
document.addEventListener('submit', event => {
  if (forbiddenLink(event.target.getAttribute('action'))) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, { capture: true });
const observer = new MutationObserver(enhance);
for (const node of ['#app', '#nav', '#modal', '#storageStatus']) {
  observer.observe(document.querySelector(node), { childList: true, subtree: true });
}
enhance();
