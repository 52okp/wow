import { groupItemSetsByName, itemSetPageSize, itemSetRows, selectItemSets } from '../data/item-set-list.mjs';
import { setDropdownValue } from './dropdowns.js';

const directory = document.querySelector('[data-item-set-directory]');
const form = directory.querySelector('[data-set-filters]');
const sort = directory.querySelector('[data-set-sort]');
const body = directory.querySelector('[data-set-results]');
const summary = directory.querySelector('[data-set-count]');
const pageLabel = directory.querySelector('[data-set-page]');
const previous = directory.querySelector('[data-set-prev]');
const next = directory.querySelector('[data-set-next]');

let current = new URLSearchParams(location.search);
let rows = [];
let nameGroups;
let classIcons = {};
let page = 1;
let pageCount = 1;

function showFromUrl() {
  current = new URLSearchParams(location.search);
  for (const control of form.elements) {
    if (!control.name) continue;
    const value = current.get(control.name) ?? '';
    if (control instanceof HTMLSelectElement) setDropdownValue(control, value);
    else control.value = value;
  }
  if (!sort.value) setDropdownValue(sort, 'name');
  render();
}

function render() {
  const matched = selectItemSets(rows, current);
  pageCount = Math.max(1, Math.ceil(matched.length / itemSetPageSize));
  const requested = Number(current.get('page'));
  page = Number.isSafeInteger(requested) ? Math.min(pageCount, Math.max(1, requested)) : 1;
  const start = (page - 1) * itemSetPageSize;
  const visible = matched.slice(start, start + itemSetPageSize);
  body.innerHTML = visible.length ? itemSetRows(visible, classIcons, nameGroups) : '<tr><td colspan="5">没有符合条件的套装。</td></tr>';
  summary.textContent = visible.length ? '共 ' + matched.length + ' 套 · 显示 ' + (start + 1) + '–' + (start + visible.length) : '共 0 套';
  pageLabel.textContent = '第 ' + page + ' / ' + pageCount + ' 页';
  previous.disabled = page <= 1;
  next.disabled = page >= pageCount;
}

function update(params) {
  const url = new URL(location.href);
  url.search = params.toString();
  if (url.href !== location.href) history.pushState({}, '', url);
  showFromUrl();
}

function apply(event) {
  event?.preventDefault();
  if (!form.reportValidity()) return;
  const params = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    const text = String(value).trim();
    if (text && (name !== 'sort' || text !== 'name')) params.set(name, text);
  }
  update(params);
}

function changePage(offset) {
  const params = new URLSearchParams(current);
  const target = page + offset;
  if (target > 1) params.set('page', String(target));
  else params.delete('page');
  update(params);
}

try {
  const response = await fetch('/data/item-sets.json');
  if (!response.ok) throw new Error('Could not load sets');
  ({ rows, classIcons } = await response.json());
  nameGroups = groupItemSetsByName(rows);
  showFromUrl();
  form.addEventListener('submit', apply);
  sort.addEventListener('change', apply);
  directory.querySelector('[data-set-clear]').addEventListener('click', () => update(new URLSearchParams()));
  previous.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));
  window.addEventListener('popstate', showFromUrl);
} catch {
  body.replaceChildren();
  summary.textContent = '后台资料暂时无法读取，请稍后重试。';
  for (const control of form.elements) control.disabled = true;
}
