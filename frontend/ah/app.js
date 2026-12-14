import { markets, fetchMarket, fetchHistory, formatPrice, formatChange, number, time, creditUrl } from './market.js';
import { createChart } from './chart.js';
import { parseSearch, filterQuotes, change24h } from './terminal.js';

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([
  'market', 'refresh', 'market-status', 'market-time', 'featured', 'filters', 'search', 'category', 'category-chips', 'quality', 'sort',
  'min-level', 'max-level', 'max-price', 'reset-filters', 'slot', 'subclass', 'clear-search', 'search-error',
  'favorites-only', 'list-count', 'list-empty', 'table-area', 'price-rows', 'pagination', 'next', 'page-number',
  'item-panel', 'item-name', 'item-icon', 'item-context', 'favorite', 'item-min', 'item-median', 'item-quantity', 'item-change',
  'item-category', 'item-quality', 'item-level', 'item-required', 'median-seven', 'median-thirty', 'price-range',
  'ranges', 'chart', 'chart-message', 'chart-tooltip', 'history-details', 'history-rows', 'item-source', 'item-credit', 'observed',
  'change-label', 'depth-min', 'periods', 'chart-mode', 'chart-ma', 'chart-reset', 'chart-fullscreen', 'chart-readout',
  'terminal-fullscreen', 'back-to-list', 'auto-refresh', 'chart-macd',
  'groups-panel', 'watch-group', 'group-name', 'group-create', 'group-rename', 'group-delete', 'group-item', 'group-message',
].map(id => [id, byId(id)]));

const featuredIds = [2589, 14047, 13446, 13468];
const pageSize = 60;
const pollInterval = 90_000;
const storageKey = '52okp-auction-favorites-v2';
const plot = createChart(ui.chart, ui['chart-tooltip'], ui['chart-readout']);
const nameFormat = new Intl.Collator('zh-CN', { numeric: true });
const ageFormat = new Intl.RelativeTimeFormat('zh-CN', { numeric: 'auto' });
const initial = new URLSearchParams(location.search);

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function readFavorites(market) {
  try {
    let all = JSON.parse(localStorage.getItem(storageKey));
    if (!all) {
      all = { [market]: JSON.parse(localStorage.getItem('52okp-auction-favorites-v1')) ?? [] };
      localStorage.setItem(storageKey, JSON.stringify(all));
    }
    const saved = all[market];
    return new Set(Array.isArray(saved) ? saved.map(validId).filter(Boolean) : []);
  } catch {
    return new Set();
  }
}

const state = {
  market: Object.prototype.hasOwnProperty.call(markets, initial.get('m')) ? initial.get('m') : 'pvp-horde',
  item: validId(initial.get('item')),
  range: initial.get('range') === '24h' ? '24h' : '7d',
  period: ['1h', '4h', '1d'].includes(initial.get('period')) ? initial.get('period') : '1h',
  page: 0,
  onlyFavorites: false,
  favorites: readFavorites(Object.prototype.hasOwnProperty.call(markets, initial.get('m')) ? initial.get('m') : 'pvp-horde'),
  snapshot: null,
  history: null,
  group: initial.get('group') || '',
  groups: [],
};
const catalog = new Map();
const remoteNames = new Map();
let catalogUnavailable = false;
let marketRequest;
let historyRequest;
let nextCheck = 0;
let showInitialItem = !state.item;
const changes = new Map();
const changeKey = id => state.market + ':' + id;
const filterFields = { q: 'search', category: 'category', subclass: 'subclass', slot: 'slot', min: 'min-level', max: 'max-level', maxPrice: 'max-price', sort: 'sort' };

function getFilters() {
  return { ...Object.fromEntries(Object.entries(filterFields).map(([key, id]) => [key, ui[id].value])),
    qualities: [...ui.quality.querySelectorAll('input:checked')].map(input => input.value).join(','), watch: state.onlyFavorites };
}

const groupStorage = '52okp-auction-groups-v1';
function readGroups() {
  try {
    const groups = JSON.parse(localStorage.getItem(groupStorage))?.[state.market];
    state.groups = Array.isArray(groups) ? groups.filter(group => typeof group.id === 'string' && typeof group.name === 'string' && Array.isArray(group.members))
      .map(group => ({ id: group.id, name: group.name.slice(0, 60), members: group.members.map(validId).filter(Boolean) })) : [];
  } catch { state.groups = []; }
  if (!state.groups.some(group => group.id === state.group)) state.group = '';
}
function renderGroups() {
  ui['groups-panel'].hidden = !state.onlyFavorites;
  ui['watch-group'].replaceChildren(new Option('星标关注', ''), ...state.groups.map(group => new Option(group.name + ' (' + group.members.length + ')', group.id)));
  ui['watch-group'].value = state.group;
  const group = state.groups.find(group => group.id === state.group);
  ui['group-rename'].disabled = ui['group-delete'].disabled = !group;
  ui['group-item'].disabled = !group || !state.item;
  ui['group-item'].textContent = group?.members.includes(state.item) ? '将当前物品移出分组' : '将当前物品加入分组';
}
function saveGroups(message) {
  try {
    const all = JSON.parse(localStorage.getItem(groupStorage)) || {};
    all[state.market] = state.groups; localStorage.setItem(groupStorage, JSON.stringify(all));
    ui['group-message'].textContent = message;
  } catch { ui['group-message'].textContent = '浏览器无法保存，分组仅在当前页面保留。'; }
  renderGroups(); resetFiltersPage(true);
}

const selectedMarket = () => markets[state.market];
const metaFor = id => catalog.get(id);
const itemName = id => metaFor(id)?.name || remoteNames.get(id) || '物品 ' + id;
const units = value => Number.isFinite(value) ? number.format(value) : '—';

function node(tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function applyIcon(frame, meta, lazy = false) {
  frame.dataset.quality = meta?.quality ?? '';
  const current = frame.querySelector('img')?.getAttribute('src');
  if (current === meta?.icon) return;
  frame.replaceChildren();
  if (!meta?.icon) return;
  const img = document.createElement('img');
  img.alt = '';
  img.decoding = 'async';
  if (lazy) img.loading = 'lazy';
  img.addEventListener('error', () => img.remove(), { once: true });
  img.src = meta.icon;
  frame.append(img);
}

function setChange(element, value) {
  element.textContent = formatChange(value);
  element.dataset.direction = value > 0 ? 'up' : value < 0 ? 'down' : '';
}

function updateUrl(push = false) {
  const url = new URL(location.href);
  url.searchParams.set('m', state.market);
  if (state.item) url.searchParams.set('item', state.item);
  else url.searchParams.delete('item');
  const filters = getFilters();
  for (const [key, value] of Object.entries(filters)) {
    if (value && !(key === 'sort' && value === 'quantity')) url.searchParams.set(key, String(value));
    else url.searchParams.delete(key);
  }
  url.searchParams.set('range', state.range);
  url.searchParams.set('period', state.period);
  url.searchParams.set('mode', ui['chart-mode'].value);
  if (ui['chart-ma'].checked) url.searchParams.set('ma', '1'); else url.searchParams.delete('ma');
  if (ui['chart-macd'].checked) url.searchParams.set('macd', '1'); else url.searchParams.delete('macd');
  if (state.group) url.searchParams.set('group', state.group); else url.searchParams.delete('group');
  if (url.href !== location.href) history[push ? 'pushState' : 'replaceState']({ auction: true, listScroll: ui['table-area'].scrollTop }, '', url);
  syncView();
}

function syncView() {
  document.body.dataset.screen = state.item ? 'item' : 'list';
  const back = new URL(location.href); back.searchParams.delete('item');
  ui['back-to-list'].href = back.href;
  for (const option of ui.ranges.children) option.setAttribute('aria-pressed', String(option.dataset.range === state.range));
  for (const option of ui.periods.querySelectorAll('[data-period]')) option.setAttribute('aria-pressed', String(option.dataset.period === state.period));
}

function restoreControls(params) {
  for (const [key, id] of Object.entries(filterFields)) ui[id].value = params.get(key) || (key === 'sort' ? 'quantity' : '');
  if (!['quantity', 'price-asc', 'price-desc'].includes(ui.sort.value)) ui.sort.value = 'quantity';
  const quality = (params.get('qualities') || '').split(',');
  for (const input of ui.quality.querySelectorAll('input')) input.checked = quality.includes(input.value);
  state.onlyFavorites = params.get('watch') === 'true';
  ui['favorites-only'].setAttribute('aria-pressed', String(state.onlyFavorites));
  ui['chart-mode'].value = params.get('mode') === 'line' ? 'line' : 'candles';
  ui['chart-ma'].checked = params.get('ma') === '1';
  ui['chart-macd'].checked = params.get('macd') === '1';
  state.group = params.get('group') || '';
  readGroups(); renderGroups();
  syncCategories();
  syncView();
}

function syncCategories() {
  for (const button of ui['category-chips'].querySelectorAll('[data-category]')) {
    const selected = button.dataset.category === ui.category.value && (button.dataset.subclass || '') === ui.subclass.value;
    button.setAttribute('aria-pressed', String(selected));
    const group = button.closest('.category-tree details');
    if (selected && group) group.open = true;
  }
}

async function loadCatalog() {
  try {
    const response = await fetch('/ah/catalog.json');
    if (!response.ok) throw new Error('Catalog missing');
    const { items, icons } = await response.json();
    for (const [id, name, category, quality, level, required, slot, iconId, subclass] of items) {
      catalog.set(id, {
        name, category: category === '商品' ? '材料' : category, quality, level, required, slot, subclass, icon: icons[iconId],
      });
    }
    const categories = new Set([...catalog.values()].map(item => item.category));
    const qualities = new Set([...catalog.values()].map(item => item.quality).filter(Boolean));
    const categoryButton = (category, label, subclass = '') => {
      const button = node('button', '', label); button.type = 'button'; button.dataset.category = category;
      button.dataset.subclass = subclass; button.setAttribute('aria-pressed', 'false'); return button;
    };
    ui['category-chips'].append(categoryButton('', '全部物品'));
    for (const category of [...categories].sort(nameFormat.compare)) {
      const group = node('details');
      group.append(node('summary', '', category), categoryButton(category, '全部' + category));
      const children = [...new Set([...catalog.values()].filter(item => item.category === category).map(item => item.subclass).filter(Boolean))].sort(nameFormat.compare);
      for (const child of children) group.append(categoryButton(category, child, child));
      ui['category-chips'].append(group);
    }
    for (const quality of [...qualities].sort(nameFormat.compare)) {
      const label = node('label'); const input = node('input'); input.type = 'checkbox'; input.value = quality;
      label.append(input, document.createTextNode(quality)); ui.quality.append(label);
    }
    const slots = [...new Set([...catalog.values()].map(item => item.slot).filter(Boolean))].sort(nameFormat.compare);
    ui.slot.append(...slots.map(label => new Option(label, label)));
  } catch {
    catalogUnavailable = true;
  }
  restoreControls(new URLSearchParams(location.search));
}

function featuredCard(id) {
  const quote = state.snapshot?.quotes.get(id);
  const button = node('button', 'featured-item');
  button.type = 'button';
  button.disabled = !quote;
  button.dataset.featuredId = id;
  button.setAttribute('aria-pressed', String(id === state.item));
  const copy = node('span', 'featured-copy');
  const icon = node('span', 'item-icon');
  applyIcon(icon, metaFor(id));
  const price = node('span', 'featured-price');
  const change = node('span', 'change');
  const comparison = changes.get(changeKey(id));
  setChange(change, comparison?.minimum === quote?.minimum ? comparison?.value : null);
  change.title = '24h 涨跌；选择物品后读取历史基准';
  price.append(node('span', 'price-text', formatPrice(quote?.minimum, true)), change);
  copy.append(node('strong', '', itemName(id)), price);
  button.append(icon, copy);
  return button;
}

function renderFeatured() {
  ui.featured.replaceChildren(...featuredIds.map(featuredCard));
}

function matchingQuotes() {
  if (!state.snapshot) return [];
  const group = state.groups.find(group => group.id === state.group);
  return filterQuotes([...state.snapshot.quotes.values()], catalog, getFilters(), group ? new Set(group.members) : state.favorites);
}

function quoteRow(quote) {
  const { id, minimum, quantity } = quote;
  const meta = metaFor(id);
  const button = node('a', 'row-button');
  const url = new URL(location.href); url.searchParams.set('item', id); button.href = url.href;
  button.dataset.itemId = id;
  button.setAttribute('aria-pressed', String(state.item === id));
  const icon = node('span', 'item-icon');
  applyIcon(icon, meta, true);
  const title = node('span');
  const itemTitle = node('span', 'row-name', itemName(id));
  itemTitle.dataset.quality = meta?.quality ?? '';
  button.title = itemName(id);
  title.append(itemTitle, node('span', 'row-subtitle', units(quantity) + ' 件' + (state.favorites.has(id) ? ' · ★' : '')));
  button.append(icon, title);

  const row = node('tr', state.item === id ? 'is-selected' : '');
  const name = node('td');
  const price = node('td');
  const amount = node('td', 'change');
  const cached = changes.get(changeKey(id));
  const comparison = cached?.minimum === minimum ? cached : null;
  setChange(amount, comparison?.value);
  amount.title = comparison ? '对比 ' + time.format(comparison.time) + ' · ' + formatPrice(comparison.reference) : '选择物品后读取 24h 对比报价';
  const priceText = node('span', 'price-text', formatPrice(minimum, true));
  priceText.title = formatPrice(minimum);
  name.append(button);
  price.append(priceText);
  row.append(name, price, amount);
  return row;
}

function renderList(resetScroll = false) {
  const quotes = matchingQuotes();
  const total = state.snapshot?.quotes.size;
  const focusId = document.activeElement?.dataset.itemId;
  const visible = quotes.slice(0, (state.page + 1) * pageSize);
  ui['price-rows'].replaceChildren(...visible.map(quoteRow));
  ui['list-count'].textContent = state.snapshot
    ? number.format(quotes.length) + ' / ' + number.format(total) + ' 种物品' + (catalogUnavailable ? ' · 中文资料暂不可用' : '')
    : '';
  ui['list-empty'].hidden = quotes.length > 0;
  ui['table-area'].hidden = quotes.length === 0;
  ui.pagination.hidden = !quotes.length;
  ui['page-number'].textContent = '显示 ' + number.format(visible.length) + ' / ' + number.format(quotes.length) + ' 种';
  ui.next.hidden = visible.length === quotes.length;
  if (state.snapshot) ui['list-empty'].textContent = state.onlyFavorites ? '当前市场没有符合条件的自选物品。' : '没有符合条件的报价。';
  if (resetScroll) ui['table-area'].scrollTop = 0;
  if (focusId) ui['price-rows'].querySelector('[data-item-id="' + focusId + '"]')?.focus({ preventScroll: true });
}

function renderSelection() {
  for (const button of ui['price-rows'].querySelectorAll('[data-item-id]')) {
    const selected = Number(button.dataset.itemId) === state.item;
    button.setAttribute('aria-pressed', String(selected));
    button.closest('tr').classList.toggle('is-selected', selected);
  }
  for (const button of ui.featured.querySelectorAll('[data-featured-id]')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.featuredId) === state.item));
  }
}

function renderItem() {
  const id = state.item;
  const quote = state.snapshot?.quotes.get(id);
  const latest = state.history?.latest;
  const meta = metaFor(id);
  const favorite = state.favorites.has(id);
  ui['item-name'].textContent = id ? itemName(id) : '选择物品';
  ui['item-name'].dataset.quality = meta?.quality ?? '';
  ui['item-context'].textContent = id
    ? [selectedMarket().label, 'ID ' + id, state.snapshot && !quote ? '当前快照无报价' : ''].filter(Boolean).join(' · ')
    : '从物品列表打开报价和走势';
  applyIcon(ui['item-icon'], meta);
  ui.favorite.disabled = !id;
  ui.favorite.setAttribute('aria-pressed', String(favorite));
  ui.favorite.textContent = favorite ? '已加入自选' : '加入自选';
  ui['item-min'].textContent = formatPrice(latest?.minimum ?? quote?.minimum);
  ui['depth-min'].textContent = ui['item-min'].textContent;
  ui['item-median'].textContent = formatPrice(latest?.median ?? quote?.median);
  ui['item-quantity'].textContent = units(latest?.quantity ?? quote?.quantity);
  ui['item-change'].classList.add('change');
  const comparison = changes.get(changeKey(id));
  setChange(ui['item-change'], comparison?.value);
  ui['change-label'].textContent = comparison?.fallback ? '涨跌 · 最早报价' : '24h 涨跌';
  ui['change-label'].title = comparison ? '对比 ' + time.format(comparison.time) + ' · ' + formatPrice(comparison.reference) : '暂无有效历史对比报价';
  ui['item-category'].textContent = [meta?.category, meta?.slot].filter(Boolean).join(' · ') || '—';
  ui['item-quality'].textContent = meta?.quality || '—';
  ui['item-level'].textContent = units(meta?.level);
  ui['item-required'].textContent = units(meta?.required);
  ui['median-seven'].textContent = formatPrice(quote?.median7d);
  ui['median-thirty'].textContent = formatPrice(quote?.median30d);
  ui['price-range'].textContent = Number.isFinite(quote?.low30d) && Number.isFinite(quote?.high30d)
    ? formatPrice(quote.low30d, true) + ' – ' + formatPrice(quote.high30d, true)
    : '—';
  ui['item-source'].hidden = !quote && !state.history;
  ui['item-credit'].href = creditUrl(state.history?.attribution);
  const observed = state.history?.observedAt;
  ui.observed.textContent = Number.isFinite(observed) ? '单品报价采集 ' + time.format(observed)
    : quote ? '市场快照 ' + time.format(state.snapshot.observedAt) : '';
  renderGroups();
}

function renderHistory(message) {
  const all = state.history?.points ?? [];
  const end = state.history?.latest?.time ?? all[all.length - 1]?.time ?? Date.now();
  const points = state.range === '24h' ? all.filter(point => point.time >= end - 86400000) : all;
  const newest = [...points].reverse();
  ui['chart-message'].textContent = message;
  ui['chart-message'].hidden = points.length > 0;
  ui.chart.hidden = points.length === 0;
  ui['history-details'].hidden = points.length === 0;
  ui['history-rows'].replaceChildren(...newest.map(point => historyRow(point, time, false)));
  plot(points, { range: state.range, period: state.period, mode: ui['chart-mode'].value, ma: ui['chart-ma'].checked, macd: ui['chart-macd'].checked,
    key: state.market + ':' + state.item + ':' + state.range + ':' + state.period });
  if (!points.length) ui['chart-readout'].textContent = message || '暂无历史采样';
}

function historyRow(point, formatter, compact) {
  const row = node('tr');
  const stamp = node('td', '', formatter.format(point.time));
  if (compact) stamp.title = time.format(point.time);
  row.append(stamp, node('td', '', formatPrice(point.min, compact)), node('td', '', formatPrice(point.median, compact)));
  return row;
}

async function loadHistory(keepVisible = false) {
  historyRequest?.abort();
  if (!keepVisible) {
    state.history = null;
    renderHistory(state.item ? '正在读取历史报价…' : '选择一个物品查看历史报价');
    renderItem();
  }
  if (!state.item) return;
  const request = new AbortController();
  historyRequest = request;
  const { item, market } = state;
  try {
    const data = await fetchHistory(selectedMarket().id, item, '7d', request.signal);
    if (request.signal.aborted) return;
    const improvedName = !metaFor(item) && data.name && remoteNames.get(item) !== data.name;
    if (improvedName) remoteNames.set(item, data.name);
    state.history = data;
    const comparison = change24h(data.points, data.latest);
    changes.set(market + ':' + item, comparison ? { ...comparison, minimum: data.latest.minimum } : null);
    renderItem();
    renderList();
    renderFeatured();
    renderHistory('这个时间范围暂无报价记录。');
  } catch (error) {
    if (request.signal.aborted) return;
    if (keepVisible && state.history) {
      ui.observed.textContent += ' · 历史暂未更新';
    } else {
      renderHistory(error.status === 404 ? '这个物品暂无历史行情。' : '历史报价暂时无法读取。可点击刷新行情重试。');
    }
  }
}

function changeItem(id, scroll = false) {
  if (state.item === id) return;
  history.replaceState({ ...history.state, listScroll: ui['table-area'].scrollTop }, '', location.href);
  state.item = id;
  updateUrl(true);
  renderSelection();
  ui['history-details'].open = false;
  void loadHistory();
  if (scroll && matchMedia('(max-width: 760px)').matches) {
    ui['item-panel'].focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
}

function setMarketStatus(text, stateName) {
  ui['market-status'].textContent = text;
  ui['market-status'].dataset.state = stateName;
}

function showSnapshotTime(observedAt) {
  const minutes = Math.floor(Math.max(0, Date.now() - observedAt) / 60_000);
  const age = minutes < 1 ? '刚刚'
    : minutes >= 60 ? ageFormat.format(-Math.floor(minutes / 60), 'hour')
      : ageFormat.format(-minutes, 'minute');
  ui['market-time'].textContent = '市场快照 ' + time.format(observedAt) + ' · ' + age;
}

const catalogReady = loadCatalog();

async function refreshMarket() {
  if (marketRequest) return;
  const request = new AbortController();
  marketRequest = request;
  nextCheck = Date.now() + pollInterval;
  ui.refresh.disabled = true;
  if (!state.snapshot) setMarketStatus('正在读取市场报价', 'loading');
  try {
    const [snapshot] = await Promise.all([fetchMarket(selectedMarket().id, request.signal), catalogReady]);
    if (request.signal.aborted) return;
    const previous = state.snapshot;
    state.snapshot = snapshot;
    setMarketStatus(ui['auto-refresh'].checked ? '报价已加载' : '自动刷新已暂停', 'ready');
    showSnapshotTime(snapshot.observedAt);
    if (showInitialItem) {
      showInitialItem = false;
      // Keep the list as the entry point on narrow screens.
      if (!state.item && !matchMedia('(max-width: 760px)').matches) {
        const quotes = matchingQuotes();
        const firstItem = quotes.find(quote => quote.id === featuredIds[0]) ?? quotes[0];
        if (firstItem) {
          state.item = firstItem.id;
          updateUrl();
        }
      }
    }
    if (previous?.text === snapshot.text) { if (state.item) void loadHistory(true); return; }
    renderFeatured();
    renderList();
    if (state.item) {
      renderItem();
      if (!previous || !historyRequest || previous.observedAt !== snapshot.observedAt) void loadHistory(Boolean(previous));
    }
  } catch (error) {
    if (request.signal.aborted) return;
    setMarketStatus(state.snapshot ? '更新受阻 · 保留上次报价' : '行情暂时无法读取', 'error');
    if (!state.snapshot) {
      ui['list-empty'].textContent = error.status === 429
        ? 'AHledger 请求次数已达上限，请稍后再点「刷新行情」。'
        : 'AHledger 报价加载失败，请点击「刷新行情」重试。';
    }
  } finally {
    if (marketRequest === request) {
      marketRequest = undefined;
      ui.refresh.disabled = false;
    }
  }
}

function switchMarket(fromHistory = false) {
  marketRequest?.abort();
  marketRequest = undefined;
  historyRequest?.abort();
  historyRequest = undefined;
  state.market = ui.market.value;
  state.favorites = readFavorites(state.market);
  readGroups(); renderGroups();
  state.snapshot = null;
  state.history = null;
  state.page = 0;
  ui['market-time'].textContent = '';
  ui['list-empty'].textContent = '正在读取市场报价…';
  if (!fromHistory) updateUrl(true);
  else syncView();
  renderList(true);
  renderFeatured();
  renderItem();
  renderHistory('正在切换市场…');
  void refreshMarket();
}

function resetFiltersPage(push = false) {
  state.page = 0;
  const query = parseSearch(ui.search.value);
  const invalidRange = ui['min-level'].value !== '' && ui['max-level'].value !== '' && ui['min-level'].valueAsNumber > ui['max-level'].valueAsNumber;
  ui['search-error'].textContent = query.error || (invalidRange ? '最低物品等级不能高于最高等级。' : '');
  ui['search-error'].hidden = !ui['search-error'].textContent;
  ui.search.setAttribute('aria-invalid', String(Boolean(query.error)));
  syncCategories();
  updateUrl(push);
  renderList(true);
}

ui.market.value = state.market;
ui.market.addEventListener('change', () => switchMarket());
ui.refresh.addEventListener('click', refreshMarket);
ui.filters.addEventListener('submit', event => { event.preventDefault(); resetFiltersPage(true); });
ui['reset-filters'].addEventListener('click', () => {
  ui.filters.reset();
  ui.category.value = ''; ui.subclass.value = ''; ui.sort.value = 'quantity';
  resetFiltersPage(true);
});
for (const field of [ui.search, ui['min-level'], ui['max-level'], ui['max-price']]) field.addEventListener('input', () => resetFiltersPage());
for (const field of [ui.quality, ui.slot, ui.sort]) field.addEventListener('change', () => resetFiltersPage(true));
ui['clear-search'].addEventListener('click', () => { ui.search.value = ''; resetFiltersPage(true); ui.search.focus(); });
ui.search.addEventListener('paste', event => {
  const text = event.clipboardData?.getData('text/plain');
  if (!text || !/[\r\n\t]/.test(text)) return;
  event.preventDefault();
  ui.search.setRangeText(text.replace(/[\r\n\t]+/g, ';'), ui.search.selectionStart, ui.search.selectionEnd, 'end');
  resetFiltersPage();
});
ui['category-chips'].addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  ui.category.value = button.dataset.category;
  ui.subclass.value = button.dataset.subclass || '';
  ui.slot.value = '';
  resetFiltersPage(true);
});
document.querySelector('.market-table thead').addEventListener('click', event => {
  const button = event.target.closest('[data-sort]');
  if (button) { ui.sort.value = button.dataset.sort; resetFiltersPage(true); }
});
ui.next.addEventListener('click', () => { state.page++; renderList(); });
ui['price-rows'].addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  const button = event.target.closest('tr')?.querySelector('[data-item-id]');
  if (button) { event.preventDefault(); changeItem(Number(button.dataset.itemId), true); }
});
ui.featured.addEventListener('click', event => {
  const button = event.target.closest('[data-featured-id]');
  if (button) changeItem(Number(button.dataset.featuredId), true);
});
ui['favorites-only'].addEventListener('click', () => {
  state.onlyFavorites = !state.onlyFavorites;
  ui['favorites-only'].setAttribute('aria-pressed', String(state.onlyFavorites));
  renderGroups();
  resetFiltersPage(true);
});
ui.favorite.addEventListener('click', () => {
  if (!state.item) return;
  if (state.favorites.has(state.item)) state.favorites.delete(state.item);
  else state.favorites.add(state.item);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey)) || {};
    saved[state.market] = [...state.favorites];
    localStorage.setItem(storageKey, JSON.stringify(saved));
  } catch {
    // Favorites still work in memory when browser storage is unavailable.
  }
  renderItem();
  renderList();
});
ui.ranges.addEventListener('click', event => {
  const button = event.target.closest('[data-range]');
  if (!button) return;
  state.range = button.dataset.range;
  updateUrl(true);
  renderHistory('这个时间范围暂无报价记录。');
});
ui.periods.addEventListener('click', event => {
  const button = event.target.closest('[data-period]'); if (!button) return;
  state.period = button.dataset.period; updateUrl(true); renderHistory('暂无报价记录。');
});
for (const field of [ui['chart-mode'], ui['chart-ma'], ui['chart-macd']]) field.addEventListener('change', () => { updateUrl(true); renderHistory('暂无报价记录。'); });
ui['chart-reset'].addEventListener('click', () => plot.reset());
async function fullscreen(element) {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await element.requestFullscreen(); }
  catch { setMarketStatus('此浏览器暂不支持全屏', 'error'); }
}
ui['chart-fullscreen'].addEventListener('click', () => fullscreen(document.querySelector('.chart-section')));
ui['terminal-fullscreen'].addEventListener('click', () => fullscreen(document.documentElement));
document.addEventListener('fullscreenchange', () => {
  ui['chart-fullscreen'].textContent = document.fullscreenElement?.classList.contains('chart-section') ? '退出全屏' : '放大图表';
  ui['terminal-fullscreen'].textContent = document.fullscreenElement ? '退出全屏' : '全屏';
});
ui['back-to-list'].addEventListener('click', event => {
  event.preventDefault(); state.item = null; state.history = null; historyRequest?.abort();
  updateUrl(true); renderItem(); renderSelection(); renderHistory('选择一个物品查看历史报价'); window.scrollTo({ top: 0 });
});
window.addEventListener('popstate', () => {
  showInitialItem = false;
  const params = new URLSearchParams(location.search);
  state.item = validId(params.get('item')); state.range = params.get('range') === '24h' ? '24h' : '7d';
  state.period = ['1h', '4h', '1d'].includes(params.get('period')) ? params.get('period') : '1h';
  restoreControls(params);
  const market = Object.prototype.hasOwnProperty.call(markets, params.get('m')) ? params.get('m') : 'pvp-horde';
  if (market !== state.market) { ui.market.value = market; state.group = params.get('group') || ''; switchMarket(true); }
  else { renderList(); renderSelection(); void loadHistory(); }
  ui['table-area'].scrollTop = history.state?.listScroll || 0;
});
ui['watch-group'].addEventListener('change', () => { state.group = ui['watch-group'].value; renderGroups(); resetFiltersPage(true); });
ui['group-create'].addEventListener('click', () => {
  const name = ui['group-name'].value.trim(); if (!name) { ui['group-message'].textContent = '请先输入分组名称。'; return; }
  const group = { id: crypto.randomUUID(), name, members: [] }; state.groups.push(group); state.group = group.id;
  ui['group-name'].value = ''; saveGroups('分组已创建，可添加当前物品。');
});
ui['group-rename'].addEventListener('click', () => {
  const group = state.groups.find(group => group.id === state.group), name = ui['group-name'].value.trim();
  if (!group || !name) { ui['group-message'].textContent = '请先选择分组并输入新名称。'; return; }
  group.name = name; ui['group-name'].value = ''; saveGroups('分组已重命名。');
});
ui['group-delete'].addEventListener('click', () => {
  state.groups = state.groups.filter(group => group.id !== state.group); state.group = ''; saveGroups('分组已删除，星标关注保留。');
});
ui['group-item'].addEventListener('click', () => {
  const group = state.groups.find(group => group.id === state.group); if (!group || !state.item) return;
  if (group.members.includes(state.item)) group.members = group.members.filter(id => id !== state.item); else group.members.push(state.item);
  saveGroups('分组物品已更新。');
});

function checkWhenVisible() {
  if (ui['auto-refresh'].checked && !document.hidden && Date.now() >= nextCheck) void refreshMarket();
}
ui['auto-refresh'].addEventListener('change', () => {
  try { localStorage.setItem('52okp-auction-refresh', String(ui['auto-refresh'].checked)); } catch {}
  if (ui['market-status'].dataset.state === 'ready') {
    setMarketStatus(ui['auto-refresh'].checked ? '报价已加载' : '自动刷新已暂停', 'ready');
  }
  checkWhenVisible();
});
try { ui['auto-refresh'].checked = localStorage.getItem('52okp-auction-refresh') !== 'false'; } catch {}
syncView();
document.addEventListener('visibilitychange', checkWhenVisible);
window.addEventListener('focus', checkWhenVisible);
setInterval(checkWhenVisible, 5_000);
void refreshMarket();
