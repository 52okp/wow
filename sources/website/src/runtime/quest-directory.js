import { questGroups, questPageSize, questRows, selectQuests } from '../data/quest-directory.mjs';
import { setDropdownValue } from './dropdowns.js';

const root = document.querySelector('[data-quest-directory]');
const form = root.querySelector('[data-quest-filter]');
const results = root.querySelector('[data-quest-results]');
const count = root.querySelector('[data-quest-count]');
const previous = root.querySelector('[data-quest-prev]');
const next = root.querySelector('[data-quest-next]');
const position = root.querySelector('[data-quest-page]');
const groups = Array.from(root.querySelectorAll('[data-quest-group]'));
let current = new URLSearchParams(location.search);
let data;
let page = 1;
let pageCount = 1;

function render() {
  const matched = selectQuests(data.rows, current);
  pageCount = Math.max(1, Math.ceil(matched.length / questPageSize));
  page = Math.min(pageCount, Math.max(1, Number.parseInt(current.get('page'), 10) || 1));
  const start = (page - 1) * questPageSize;
  const visible = matched.slice(start, start + questPageSize);
  results.innerHTML = visible.length ? questRows(visible, data.rewardCatalog ?? {}) : '<tr><td colspan="6">没有符合条件的任务。</td></tr>';
  count.textContent = visible.length ? '共 ' + matched.length + ' 条 · 显示 ' + (start + 1) + '–' + (start + visible.length) : '共 0 条';
  position.textContent = '第 ' + page + ' / ' + pageCount + ' 页';
  previous.disabled = page <= 1;
  next.disabled = page >= pageCount;
}

function readUrl() {
  current = new URLSearchParams(location.search);
  for (const field of form.elements) {
    if (!field.name) continue;
    const value = current.get(field.name) ?? '';
    if (field instanceof HTMLSelectElement) {
      const candidate = Array.from(field.options).some(option => option.value === value) ? value : field.options[0].value;
      setDropdownValue(field, candidate);
    } else if (field.type === 'checkbox') field.checked = value === field.value;
    else field.value = value;
  }
  const group = questGroups.includes(current.get('group')) ? current.get('group') : '全部';
  for (const button of groups) button.setAttribute('aria-pressed', String(button.dataset.questGroup === group));
  render();
}

function save(params) {
  const url = new URL(location.href);
  url.search = params.toString();
  if (url.href !== location.href) history.pushState({}, '', url);
  readUrl();
}

function apply() {
  if (!form.reportValidity()) return;
  const params = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    const text = value.trim();
    if (text && (name !== 'sort' || text !== 'name')) params.set(name, text);
  }
  save(params);
}

function changePage(by) {
  const params = new URLSearchParams(current);
  if (page + by > 1) params.set('page', String(page + by));
  else params.delete('page');
  save(params);
}

try {
  const response = await fetch('/data/library/quests.json');
  if (!response.ok) throw new Error('Could not read quests');
  data = await response.json();
  readUrl();
  form.addEventListener('submit', event => { event.preventDefault(); apply(); });
  root.querySelector('[data-quest-sort]').addEventListener('change', apply);
  root.querySelector('[data-quest-clear]').addEventListener('click', () => save(new URLSearchParams()));
  for (const button of groups) button.addEventListener('click', () => {
    form.elements.namedItem('group').value = button.dataset.questGroup === '全部' ? '' : button.dataset.questGroup;
    apply();
  });
  previous.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));
  window.addEventListener('popstate', readUrl);
} catch {
  results.replaceChildren();
  count.textContent = '后台资料暂时无法读取，请稍后重试。';
}
