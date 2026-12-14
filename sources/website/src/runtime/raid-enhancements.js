import { enhancementPageSize, enhancementRows, filterEnhancements } from '../data/raid-enhancements-view.mjs';
import { setDropdownValue } from './dropdowns.js';

const root = document.querySelector('[data-raid-enhancements]');
const form = root.querySelector('[data-enchant-filters]');
const results = root.querySelector('[data-enchant-results]');
const count = root.querySelector('[data-enchant-count]');
const previous = root.querySelector('[data-enchant-prev]');
const next = root.querySelector('[data-enchant-next]');
const position = root.querySelector('[data-enchant-page]');
let data = [];
let page = 1;
let pageCount = 1;
let current = new URLSearchParams(location.search);

function render() {
  const matches = filterEnhancements(data, current);
  pageCount = Math.max(1, Math.ceil(matches.length / enhancementPageSize));
  page = Math.max(1, Math.min(pageCount, Number.parseInt(current.get('page'), 10) || 1));
  const start = (page - 1) * enhancementPageSize;
  const visible = matches.slice(start, start + enhancementPageSize);
  results.innerHTML = enhancementRows(visible);
  count.textContent = matches.length ? '共 ' + matches.length + ' 条 · 显示 ' + (start + 1) + '–' + (start + visible.length) : '共 0 条';
  position.textContent = '第 ' + page + ' / ' + pageCount + ' 页';
  previous.disabled = page <= 1;
  next.disabled = page >= pageCount;
}

function readUrl() {
  current = new URLSearchParams(location.search);
  for (const field of form.elements) {
    if (!field.name) continue;
    const value = current.get(field.name) ?? '';
    if (field instanceof HTMLSelectElement) setDropdownValue(field, Array.from(field.options).some(option => option.value === value) ? value : '');
    else if (field.type === 'checkbox') field.checked = value === field.value;
    else field.value = value;
  }
  render();
}

function update(params) {
  const query = params.toString();
  history.replaceState({}, '', location.pathname + (query ? '?' + query : '') + location.hash);
  readUrl();
}

function apply() {
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(form)) if (value.trim()) params.set(key, value.trim());
  update(params);
}

function changePage(by) {
  const params = new URLSearchParams(current);
  if (page + by > 1) params.set('page', String(page + by));
  else params.delete('page');
  update(params);
}

try {
  const response = await fetch('/data/raid-enhancements.json');
  if (!response.ok) throw new Error('Could not load enhancements');
  data = await response.json();
  readUrl();
  form.addEventListener('submit', event => { event.preventDefault(); apply(); });
  form.addEventListener('change', event => { if (event.target.name !== 'q') apply(); });
  root.querySelector('[data-enchant-clear]').addEventListener('click', () => update(new URLSearchParams()));
  previous.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));
  window.addEventListener('popstate', readUrl);
} catch {
  results.replaceChildren();
  count.textContent = '后台资料暂时无法读取，请稍后重试。';
}
