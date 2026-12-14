import { setDropdownValue } from './dropdowns.js';

const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('zh-CN');
const directory = document.querySelector('[data-dungeon-directory]');
const detail = document.querySelector('[data-dungeon-detail]');
const lootPanel = detail?.querySelector('[data-dungeon-loot]');
if (directory) setupDirectory(directory);
if (detail) {
  setupDetailTabs(detail);
  setupEntranceMap(detail);
  detail.querySelectorAll('[data-dungeon-sortable]').forEach(setupTableSort);
}
if (lootPanel?.querySelector('[data-loot-row]')) setupLoot(lootPanel);

function setupDirectory(root) {
  const form = root.querySelector('[data-dungeon-filter]');
  const list = root.querySelector('[data-dungeon-list]');
  const count = root.querySelector('[data-dungeon-count]');
  const empty = root.querySelector('[data-dungeon-empty]');
  const rows = Array.from(root.querySelectorAll('[data-dungeon-row]'));
  const search = form.elements.namedItem('q');
  const area = form.elements.namedItem('area');
  const kind = form.elements.namedItem('kind');
  const sort = form.elements.namedItem('sort');
  const names = new Intl.Collator('zh-CN');

  function render() {
    const query = normalize(search.value).trim();
    let matches = 0;
    for (const row of rows) {
      row.hidden = (area.value && row.dataset.area !== area.value)
        || (kind.value && row.dataset.kind !== kind.value)
        || !normalize(row.dataset.search).includes(query);
      if (!row.hidden) matches++;
    }
    const byLevel = (a, b) => Number(a.dataset.level) - Number(b.dataset.level);
    const compare = sort.value === 'name' ? (a, b) => names.compare(a.dataset.name, b.dataset.name)
      : sort.value === 'level-desc' ? (a, b) => byLevel(b, a) : byLevel;
    list.append(...rows.slice().sort(compare));
    count.textContent = '显示 ' + matches + ' / ' + rows.length + ' 个地下城';
    empty.hidden = matches > 0;
  }

  function read() {
    const params = new URLSearchParams(location.search);
    search.value = params.get('q') ?? '';
    for (const field of [area, kind, sort]) {
      const choice = params.get(field.name);
      setDropdownValue(field, Array.from(field.options).some(option => option.value === choice) ? choice : field.options[0].value);
    }
    render();
  }

  function apply() {
    render();
    const url = new URL(location.href);
    for (const field of [search, area, kind, sort]) {
      const value = field.value.trim();
      if (value && !(field === sort && value === 'level')) url.searchParams.set(field.name, value);
      else url.searchParams.delete(field.name);
    }
    history.replaceState(history.state, '', url);
  }

  read();
  form.addEventListener('submit', event => { event.preventDefault(); apply(); });
  form.addEventListener('input', apply);
  form.addEventListener('change', apply);
  window.addEventListener('popstate', read);
}

function setupDetailTabs(root) {
  const tablist = root.querySelector('[data-dungeon-tabs]');
  const tabs = Array.from(tablist.querySelectorAll('a'));
  const panels = tabs.map(tab => document.getElementById(tab.hash.slice(1)));
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', '副本内容');

  function activate(index) {
    tabs.forEach((tab, i) => {
      const active = index === i;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[i].hidden = !active;
    });
  }

  function select(index) {
    activate(index);
    const hash = tabs[index].hash;
    if (location.hash !== hash) history.pushState(history.state, '', hash);
  }

  function restore() {
    const hash = location.hash === '#entrance' ? '#overview' : location.hash;
    activate(Math.max(0, tabs.findIndex(tab => tab.hash === hash)));
  }

  tabs.forEach((tab, index) => {
    const panel = panels[index];
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.tabIndex = 0;

    tab.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      select(index);
    });

    tab.addEventListener('keydown', event => {
      const targets = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
        ' ': index,
      };
      if (!Object.prototype.hasOwnProperty.call(targets, event.key)) return;
      event.preventDefault();
      select(targets[event.key]);
      tabs[targets[event.key]].focus({ preventScroll: true });
    });
  });

  restore();
  root.setAttribute('data-dungeon-tabs-ready', '');
  window.addEventListener('hashchange', restore);
}

function setupEntranceMap(root) {
  const button = root.querySelector('[data-dungeon-map-expand]');
  const dialog = root.querySelector('[data-dungeon-map-dialog]');
  if (!button || typeof dialog?.showModal !== 'function') return;
  const viewport = dialog.querySelector('[data-dungeon-map-scroll]');

  button.hidden = false;
  button.addEventListener('click', () => {
    if (!viewport.firstElementChild) {
      const map = root.querySelector('[data-dungeon-map-preview]').cloneNode(true);
      map.removeAttribute('data-dungeon-map-preview');
      viewport.append(map);
    }
    dialog.showModal();
    const marker = viewport.querySelector('.dungeon-pin');
    if (!marker) return;
    const mapBounds = marker.getBoundingClientRect();
    const viewportBounds = viewport.getBoundingClientRect();
    viewport.scrollBy(
      mapBounds.left + mapBounds.width / 2 - viewportBounds.left - viewport.clientWidth / 2,
      mapBounds.top + mapBounds.height / 2 - viewportBounds.top - viewport.clientHeight / 2,
    );
  });
}

function setupTableSort(table) {
  const body = table.tBodies[0];
  const buttons = [...table.querySelectorAll('[data-sort-key]')];
  const collator = new Intl.Collator('zh-CN', { numeric: true });
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const header = button.closest('th');
      const descending = header.getAttribute('aria-sort') === 'ascending';
      for (const cell of table.tHead.rows[0].cells) cell.removeAttribute('aria-sort');
      header.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      const key = button.dataset.sortKey;
      const rows = [...body.rows].sort((a, b) => {
        if (a.dataset.boss !== b.dataset.boss) return a.dataset.boss ? -1 : 1;
        const left = a.dataset[key];
        const right = b.dataset[key];
        if (!left || !right) return Number(Boolean(right)) - Number(Boolean(left));
        return (descending ? -1 : 1) * collator.compare(left, right);
      });
      body.append(...rows);
    });
  }
}

function setupLoot(root) {
  const rows = Array.from(root.querySelectorAll('[data-loot-row]'));
  const sources = [...root.querySelectorAll('[data-loot-source]')];
  const slots = [...root.querySelectorAll('[data-loot-slot]')];
  const types = [...root.querySelectorAll('[data-loot-type]')];
  const groups = [...root.querySelectorAll('[data-loot-group]')].map(group => [group, group.querySelectorAll('[data-loot-row]')]);
  const empty = root.querySelector('[data-loot-empty]');
  const search = root.querySelector('[data-loot-query]');
  const count = root.querySelector('[data-loot-count]');
  const initialSource = new URLSearchParams(location.search).get('source');
  const currentSource = sources.find(button => button.dataset.lootSource === initialSource
    || button.dataset.lootSourceAliases?.split('\n').includes(initialSource));
  const itemCount = new Set(rows.map(row => row.dataset.lootId)).size;
  let source = currentSource?.dataset.lootSource ?? '';
  let slot = '';
  let type = '';

  function render() {
    for (const button of sources) button.setAttribute('aria-pressed', String(button.dataset.lootSource === source));
    for (const button of slots) button.setAttribute('aria-pressed', String(button.dataset.lootSlot === slot));
    for (const button of types) button.setAttribute('aria-pressed', String(button.dataset.lootType === type));
    const query = normalize(search.value).trim();
    const matches = new Set();
    for (const row of rows) {
      const sourceMatches = !source || row.dataset.sources === source;
      row.hidden = !sourceMatches || (slot !== '' && row.dataset.slot !== slot)
        || (type !== '' && row.dataset.type !== type) || !normalize(row.dataset.search).includes(query);
      if (!row.hidden) matches.add(row.dataset.lootId);
    }
    for (const [group, items] of groups) group.hidden = [...items].every(row => row.hidden);
    if (empty) empty.hidden = matches.size > 0;
    count.textContent = matches.size ? '显示 ' + matches.size + ' / ' + itemCount + ' 件物品' : '没有匹配的掉落。';
  }
  for (const button of sources) {
    button.addEventListener('click', () => {
      source = button.dataset.lootSource;
      const url = new URL(location.href);
      if (source) url.searchParams.set('source', source);
      else url.searchParams.delete('source');
      history.replaceState(history.state, '', url);
      render();
    });
  }
  for (const button of slots) {
    button.addEventListener('click', () => {
      slot = button.dataset.lootSlot;
      render();
    });
  }
  for (const button of types) {
    button.addEventListener('click', () => {
      type = button.dataset.lootType;
      render();
    });
  }
  search.addEventListener('input', render);
  render();
}
