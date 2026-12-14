import { element } from './tree-view.js';
import { directoryIconFile } from '../data/directory-icons.mjs';
import { renderItemIcons } from './item-icons.js';

const guideLink = document.querySelector('.profession-guide-jump');
if (guideLink) {
  const followGuideBookmark = () => {
    if (location.hash === '#leveling-guide') location.replace(guideLink.href);
  };
  followGuideBookmark();
  window.addEventListener('hashchange', followGuideBookmark);
}

const pageSize = 30;
const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('zh-CN');
const textValue = value => Array.isArray(value) ? value.join('、') : String(value ?? '—');

function renderRecipeItems(cell, label, ids) {
  const group = element('div', 'recipe-items');
  label.split('、').forEach((part, index) => {
    const id = ids[index];
    const entry = element(id ? 'a' : 'span', 'recipe-item item-icon-label', part.trim());
    if (id) {
      entry.href = '/item/' + id + '/';
      entry.dataset.tooltip = 'item:' + id;
      entry.dataset.itemIcon = id;
    }
    group.append(entry);
  });
  cell.append(group);
}

function previewImage(src) {
  const image = element('img', 'library-thumbnail item-icon');
  image.src = src;
  image.alt = '';
  image.width = 44;
  image.height = 30;
  image.loading = 'lazy';
  image.decoding = 'async';
  return image;
}

function renderRow(row, columns, kind, itemRows, recipe, sectionId) {
  const line = element('tr');
  for (const column of columns) {
    const label = textValue(row[column.key]);
    const itemId = itemRows && column.key === 'name' && Number.isSafeInteger(row.id) && row.id > 0 ? row.id : undefined;
    const file = column.key === 'name' ? recipe?.icon ?? directoryIconFile(sectionId, row) : undefined;
    const thumbnail = column.key === 'name' ? row.image : undefined;
    const name = itemId || file || thumbnail ? element('span', 'item-icon-label', label) : null;
    if (itemId) name.dataset.itemIcon = itemId;
    if (thumbnail) name.prepend(previewImage(thumbnail));
    else if (file) name.dataset.itemIconFile = file;
    const tooltip = itemId || (column.key === 'name' && recipe?.product);
    const record = kind && Number.isSafeInteger(row.id) ? '/' + kind + '/' + row.id + '/' : '';
    const destination = record || row.link || (row.atlasMap ? '/map/?map=' + row.atlasMap : '');
    const linked = column.key === 'name' && destination ? new URL(destination, location.origin) : null;
    const link = linked?.origin === location.origin ? element('a', '', row.detail ? (row.atlasMap ? '在世界地图中查看' : '查看详情') : label) : null;
    if (link) {
      link.href = linked.href;
      if (record && ['item', 'spell'].includes(kind)) link.dataset.tooltip = kind + ':' + row.id;
      if (kind === 'spell' && file) link.dataset.spellIcon = file;
    }
    const cell = element(column.key === 'name' ? 'th' : 'td');
    if (column.key === 'name') cell.scope = 'row';
    const ingredients = column.key === 'output' || column.key === 'materials' ? recipe?.[column.key] : undefined;
    if (ingredients) {
      renderRecipeItems(cell, label, ingredients);
    } else if (column.key === 'name' && row.detail) {
      const details = element('details', 'library-detail');
      const summary = element('summary');
      summary.append(name ?? label);
      if (tooltip) summary.dataset.tooltip = 'item:' + tooltip;
      details.append(summary, element('p', '', textValue(row.detail)));
      if (link) details.append(link);
      cell.append(details);
    } else if (link) {
      if (name) link.replaceChildren(name);
      cell.append(link);
    } else if (name) {
      if (tooltip) cell.dataset.tooltip = 'item:' + tooltip;
      cell.append(name);
    } else {
      cell.textContent = label;
    }
    line.append(cell);
  }
  return line;
}

function setupLibrary(section, data, recipes) {
  const search = section.querySelector('[data-library-search]');
  const rowFilters = section.querySelector('[data-library-filters]');
  const status = section.querySelector('[data-library-status]');
  const head = section.querySelector('[data-library-head]');
  const body = section.querySelector('[data-library-body]');
  const viewport = section.querySelector('[data-library-viewport]');
  const previous = section.querySelector('[data-library-prev]');
  const next = section.querySelector('[data-library-next]');
  const pageLabel = section.querySelector('[data-library-page]');
  const controls = section.querySelector('[data-library-controls]');
  const pager = section.querySelector('[data-library-pager]');

  let page = 0;
  let matches = [];
  const columns = data.columns;
  const itemRows = section.hasAttribute('data-item-rows');
  const entries = data.rows.map(row => ({
    row,
    search: normalize([...columns.map(column => row[column.key]), row.detail].filter(value => value != null).join(' ')),
  }));
  const selectedFilters = [];
  for (const key of data.filters ?? []) {
    const column = columns.find(column => column.key === key);
    if (!column) continue;
    const choices = [...new Set(data.rows.map(row => row[key]).filter(value => value != null && value !== '').map(String))];
    if (choices.length < 2 || choices.length > 100) continue;

    const label = element('label', '', column.label);
    const select = element('select', 'select');
    select.append(new Option('全部', ''));
    for (const value of choices) select.append(new Option(value, value));
    select.addEventListener('change', updateMatches);
    selectedFilters.push([key, select]);
    label.append(select);
    rowFilters.append(label);
  }

  for (const { label } of columns) {
    const column = element('th', '', label);
    column.scope = 'col';
    head.append(column);
  }

  function showPage() {
    const start = page * pageSize;
    const rows = matches.slice(start, start + pageSize);
    body.replaceChildren(...rows.map(({ row }) => renderRow(row, columns, section.dataset.recordKind, itemRows, recipes?.[row.id], section.dataset.directorySection)));
    renderItemIcons(body);
    viewport.hidden = rows.length === 0;
    const pageCount = Math.ceil(matches.length / pageSize);
    pager.hidden = pageCount < 2;
    previous.disabled = page === 0;
    next.disabled = page + 1 >= pageCount;
    pageLabel.textContent = '第 ' + (page + 1) + ' / ' + pageCount + ' 页';
    status.textContent = rows.length
      ? '共 ' + matches.length.toLocaleString('zh-CN') + ' 条 · 显示 ' + (start + 1) + '–' + (start + rows.length)
      : '没有符合条件的记录。';
  }

  function updateMatches() {
    const terms = normalize(search.value).trim().split(/\s+/).filter(Boolean);
    const criteria = selectedFilters.filter(([, select]) => select.value).map(([key, select]) => [key, select.value]);
    page = 0;
    matches = entries.filter(({ row, search: text }) =>
      terms.every(term => text.includes(term)) && criteria.every(([key, value]) => String(row[key]) === value),
    );
    showPage();
  }

  search.value = new URLSearchParams(location.search).get('q') ?? '';
  search.addEventListener('input', updateMatches);
  previous.addEventListener('click', () => { page--; showPage(); });
  next.addEventListener('click', () => { page++; showPage(); });
  controls.hidden = false;
  updateMatches();
}

for (const section of document.querySelectorAll('[data-library]')) {
  try {
    const recipes = section.hasAttribute('data-recipe-rows')
      ? fetch('/data/profession-recipes.json').then(result => result.ok ? result.json() : null).catch(() => null)
      : null;
    const response = await fetch(section.dataset.library);
    if (!response.ok) throw new Error('Could not load library');
    const recipeData = await recipes;
    if (recipes && !recipeData) throw new Error('Recipe data unavailable');
    setupLibrary(section, await response.json(), recipeData);
  } catch {
    section.querySelector('tbody')?.replaceChildren();
    section.querySelector('[data-library-status]').textContent = '后台资料暂时无法读取，请稍后重试。';
  }
}
