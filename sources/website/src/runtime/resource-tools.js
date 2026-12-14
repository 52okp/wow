import { currentBuild, loadSnapshot } from './model.js';
import { element, icon } from './tree-view.js';

function setupClasses(section, snapshot) {
  const cards = snapshot.classes.map(character => {
    const item = element('li');
    const link = element('a', 'class-resource');
    link.href = '/tools/talent-calc/?class=' + encodeURIComponent(character.token);
    const emblem = element('span', 'resource-icon');
    emblem.append(icon(character.icon));
    const info = element('span', 'class-resource-info');
    info.append(
      element('strong', '', character.name),
      element('span', '', character.trees.map(tree => tree.name).join(' · ')),
    );
    link.append(emblem, info);
    item.append(link);
    return item;
  });
  section.querySelector('[data-class-results]').replaceChildren(...cards);
  section.querySelector('.resource-status').hidden = true;
}

function spellEntry(character, talent) {
  const item = element('li');
  const entry = element('details', 'spell-entry');
  const title = element('summary', '', talent.name);
  const name = element('span', 'item-icon-label', talent.name);
  name.prepend(icon(talent.icon, 'lazy'));
  title.replaceChildren(name, element('small', '', character.name + ' · ' + character.trees[talent.tree].name + ' · ' + talent.spellId));
  const ranks = element('ol', 'spell-ranks');
  ranks.append(...talent.ranks.map(rank => element('li', '', rank)));
  entry.append(title, ranks);
  item.append(entry);
  return item;
}

function setupSpells(section, snapshot) {
  const search = section.querySelector('[data-spell-search]');
  const classes = section.querySelector('[data-spell-class]');
  const results = section.querySelector('[data-spell-results]');
  const more = section.querySelector('[data-spell-more]');
  const status = section.querySelector('.resource-status');
  const entries = snapshot.classes.flatMap(character => character.talents.map(talent => ({ character, talent })));
  const pageSize = 24;
  let limit = pageSize;

  for (const character of snapshot.classes) classes.append(new Option(character.name, character.token));

  function render() {
    const query = search.value.trim().toLowerCase();
    const matches = entries.filter(({ character, talent }) =>
      (!classes.value || character.token === classes.value)
      && (!query || talent.name.toLowerCase().includes(query) || String(talent.spellId).includes(query)),
    );
    const shown = matches.slice(0, limit);
    status.textContent = matches.length ? '显示 ' + shown.length + ' / ' + matches.length + ' 条' : '未找到符合条件的天赋法术。';
    results.replaceChildren(...shown.map(({ character, talent }) => spellEntry(character, talent)));
    more.hidden = shown.length === matches.length;
  }

  function searchAgain() {
    limit = pageSize;
    render();
  }

  search.addEventListener('input', searchAgain);
  classes.addEventListener('change', searchAgain);
  more.addEventListener('click', () => {
    limit += pageSize;
    render();
  });
  render();
}

function costInput(label, type, name, value) {
  const wrapper = element('label', '', label);
  const input = element('input', 'resource-input');
  input.type = type;
  input.name = name;
  input.value = value;
  if (type === 'number') {
    input.min = '0';
    input.step = name === 'quantity' ? '1' : '0.0001';
  }
  wrapper.append(input);
  return wrapper;
}

function setupAuction(section) {
  const rows = section.querySelector('[data-cost-rows]');
  const total = section.querySelector('[data-cost-total]');
  const add = section.querySelector('[data-cost-add]');
  const currency = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 4 });

  function renderTotal() {
    let copper = 0;
    for (const row of rows.children) {
      const quantity = row.querySelector('[name=quantity]').valueAsNumber;
      const price = row.querySelector('[name=price]').valueAsNumber;
      if (quantity >= 0 && price >= 0) copper += Math.floor(quantity) * Math.round(price * 10000);
    }
    total.textContent = '合计 ' + currency.format(copper / 10000) + ' 金';
  }

  function appendRow(focus = false) {
    const row = element('div', 'cost-row');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', '材料');
    const material = costInput('材料', 'text', 'material', '');
    const quantity = costInput('数量', 'number', 'quantity', '1');
    const price = costInput('单价（金币）', 'number', 'price', '');
    const remove = element('button', 'button', '移除');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      row.remove();
      renderTotal();
      add.focus();
    });
    row.append(material, quantity, price, remove);
    rows.append(row);
    if (focus) material.querySelector('input').focus();
  }

  rows.addEventListener('input', renderTotal);
  add.addEventListener('click', () => appendRow(true));
  appendRow();
}

const classes = document.querySelector('[data-class-list]');
const spells = document.querySelector('[data-spell-directory]');
const auction = document.querySelector('[data-auction-cost]');

if (classes || spells) {
  try {
    const snapshot = await loadSnapshot(currentBuild);
    if (classes) setupClasses(classes, snapshot);
    if (spells) setupSpells(spells, snapshot);
  } catch {
    document.querySelector('.resource-status').textContent = '本地天赋数据暂时无法加载。';
  }
}

if (auction) setupAuction(auction);
