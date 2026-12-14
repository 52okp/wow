import { element } from './tree-view.js';
import { setupMarket } from './market.js';

const decimal = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const value = (input, name) => Number(input.get(name));

function simulate(input) {
  const duration = value(input, 'duration');
  const hit = value(input, 'hit') / 100;
  const crit = value(input, 'crit') / 100;
  const multiplier = value(input, 'critMultiplier');
  const mitigation = 1 - value(input, 'mitigation') / 100;
  const trials = 300;
  const dps = [];
  const actions = [
    [Math.floor(duration / value(input, 'swing')), value(input, 'weapon')],
    [Math.floor(duration / value(input, 'cooldown')), value(input, 'skill')],
  ];
  for (let trial = 0; trial < trials; trial++) {
    let damage = 0;
    for (const [casts, baseDamage] of actions) {
      for (let attack = 0; attack < casts; attack++) {
        if (Math.random() < hit) damage += baseDamage * (Math.random() < crit ? multiplier : 1);
      }
    }
    dps.push(damage * mitigation / duration);
  }
  dps.sort((a, b) => a - b);
  const average = dps.reduce((sum, hit) => sum + hit, 0) / trials;
  return '平均 ' + decimal.format(average) + ' DPS · 10–90 百分位 ' +
    decimal.format(dps[30]) + '–' + decimal.format(dps[269]) + ' DPS · ' + trials + ' 次试算';
}

function threshold(input) {
  const difference = value(input, 'target') - value(input, 'current') - value(input, 'bonus');
  if (difference > 0) return input.get('stat') + '还需补足 ' + decimal.format(difference);
  return input.get('stat') + '已达到目标，余量 ' + decimal.format(-difference);
}

function rage(input) {
  const speed = value(input, 'perHit') / value(input, 'interval') + value(input, 'other');
  const need = value(input, 'target') - value(input, 'current');
  const estimate = need <= 0 ? '已达到目标' : speed > 0
    ? '预计 ' + decimal.format(need / speed) + ' 秒达到目标'
    : '请填写有效的怒气来源';
  return '每秒约 ' + decimal.format(speed) + ' 怒气 · ' + estimate;
}

const nameParts = {
  wind: [['长风', '星汐', '微云', '远岚', '北辰', '霁空'], ['云渡', '暮星', '晴岭', '拂晓', '天幕', '风庭']],
  forest: [['青枝', '野棠', '鹿影', '苔歌', '溪羽', '绿昼'], ['林语', '薄雾', '清谷', '秋坡', '长叶', '山眠']],
  stone: [['炉火', '赤岩', '铁穗', '砂铃', '烛纹', '灰脊'], ['锤歌', '余烬', '锻痕', '深炉', '石脉', '火环']],
};

function generateNames(input) {
  const [first, last] = nameParts[input.get('theme')];
  const choices = new Set();
  while (choices.size < 4) {
    const prefix = first[Math.floor(Math.random() * first.length)];
    const suffix = last[Math.floor(Math.random() * last.length)];
    choices.add(prefix + ' · ' + suffix);
  }
  return [...choices].join('　');
}

const calculators = { dps: simulate, threshold, rage, names: generateNames };
for (const form of document.querySelectorAll('[data-native-tool]')) {
  const output = form.querySelector('[data-native-result]');
  if (form.dataset.nativeTool === 'market') {
    setupMarket(form, output);
    continue;
  }
  const calculate = calculators[form.dataset.nativeTool];
  form.addEventListener('submit', event => {
    event.preventDefault();
    output.textContent = calculate(new FormData(form), form);
  });
}

function setupRoster(section) {
  const room = section.querySelector('[data-raid-size]');
  const add = section.querySelector('[data-raid-add]');
  const rows = section.querySelector('[data-raid-rows]');
  const summary = section.querySelector('[data-raid-summary]');
  const classes = ['战士', '圣骑士', '猎人', '潜行者', '牧师', '萨满祭司', '法师', '术士', '德鲁伊'];
  const roles = ['坦克', '治疗', '输出'];

  function selectOptions(title, names) {
    const label = element('label', '', title);
    const select = element('select', 'select');
    for (const name of names) select.append(new Option(name, name));
    label.append(select);
    return label;
  }

  function update() {
    const counts = new Map(roles.map(role => [role, 0]));
    for (const [index, row] of [...rows.children].entries()) {
      row.firstElementChild.textContent = (Math.floor(index / 5) + 1) + ' 队';
      const role = row.querySelector('[data-raid-role]').value;
      counts.set(role, counts.get(role) + 1);
    }
    add.disabled = rows.children.length >= Number(room.value);
    summary.textContent = '已排 ' + rows.children.length + '/' + room.value + ' 人 · ' +
      [...counts].map(([name, count]) => name + ' ' + count).join(' · ');
  }

  add.addEventListener('click', () => {
    const row = element('div', 'raid-member');
    const squad = element('span', 'raid-squad');
    const name = element('label', '', '角色');
    const input = element('input', 'resource-input');
    input.placeholder = '角色名';
    name.append(input);
    const character = selectOptions('职业', classes);
    const role = selectOptions('职责', roles);
    role.querySelector('select').setAttribute('data-raid-role', '');
    const remove = element('button', 'button', '移除');
    remove.type = 'button';
    remove.addEventListener('click', () => { row.remove(); update(); add.focus(); });
    row.append(squad, name, character, role, remove);
    rows.append(row);
    update();
    input.focus();
  });

  rows.addEventListener('change', update);
  room.addEventListener('change', update);
  update();
}

const raid = document.querySelector('[data-native-raid]');
if (raid) setupRoster(raid);

async function setupLegacy(section) {
  const status = section.querySelector('[data-legacy-status]');
  const budget = section.querySelector('[data-legacy-budget]');
  const reset = section.querySelector('[data-legacy-reset]');
  const trees = section.querySelector('[data-legacy-trees]');
  const controls = section.querySelector('[data-legacy-controls]');
  let data;
  try {
    const response = await fetch('/data/legacy-1.60.1.70938.json');
    if (!response.ok) throw new Error('Could not read local legacy data');
    data = await response.json();
  } catch {
    status.textContent = '本地传承数据暂时无法读取。';
    return;
  }

  const ranks = new Map();
  const slots = [];
  const points = (rankMap, id) => rankMap.get(id) ?? 0;
  const invested = (rankMap, tree) => tree.perks.reduce((total, perk) => total + points(rankMap, perk.id), 0);
  function requirement(tree, perk, rankMap) {
    if (invested(rankMap, tree) - points(rankMap, perk.id) < perk.required) return '本系需投入 ' + perk.required + ' 点';
    for (const arrow of tree.arrows) {
      if (arrow.to !== perk.id) continue;
      const parent = tree.perks.find(item => item.id === arrow.from);
      if (points(rankMap, parent.id) < parent.max) return '需要点满 ' + parent.name;
    }
    return '';
  }

  function refresh() {
    const spent = [...ranks.values()].reduce((sum, point) => sum + point, 0);
    const cap = Math.min(data.seasonalCap, Math.max(0, Math.floor(Number(budget.value) || 0)));
    const remaining = cap - spent;
    status.textContent = '已分配 ' + spent + ' / ' + cap + ' 点 · ' +
      (remaining < 0 ? '超出预算 ' + -remaining + ' 点' : '剩余 ' + remaining + ' 点') +
      ' · 挑战来源 ' + data.groups.length + ' 类';
    reset.disabled = spent === 0;

    for (const { tree, perk, rank, help, plus, minus } of slots) {
      const current = points(ranks, perk.id);
      const blocked = requirement(tree, perk, ranks);
      rank.textContent = current + '/' + perk.max;
      plus.disabled = current >= perk.max || remaining <= 0 || Boolean(blocked);
      help.textContent = blocked;

      const reduced = new Map(ranks);
      reduced.set(perk.id, current - 1);
      minus.disabled = current === 0 || tree.perks.some(node =>
        points(reduced, node.id) > 0 && requirement(tree, node, reduced),
      );
    }
  }

  budget.max = data.seasonalCap;
  budget.value = data.seasonalCap;
  for (const tree of data.trees) {
    const card = element('section', 'legacy-tree');
    card.append(element('h3', '', tree.name));
    for (const perk of tree.perks) {
      const row = element('div', 'legacy-perk');
      const description = element('div', 'legacy-description');
      const help = element('small', '');
      description.append(element('strong', '', perk.name), help);
      const actions = element('div', 'legacy-actions');
      const rank = element('span', '');
      const minus = element('button', 'button', '−');
      const plus = element('button', 'button', '+');
      for (const [button, change] of [[minus, -1], [plus, 1]]) {
        button.type = 'button';
        button.setAttribute('aria-label', (change < 0 ? '退点 ' : '加点 ') + perk.name);
        button.addEventListener('click', () => {
          ranks.set(perk.id, points(ranks, perk.id) + change);
          refresh();
        });
      }
      actions.append(minus, rank, plus);
      row.append(description, actions);
      card.append(row);
      slots.push({ tree, perk, rank, help, plus, minus });
    }
    trees.append(card);
  }
  reset.addEventListener('click', () => { ranks.clear(); refresh(); });
  budget.addEventListener('input', refresh);
  controls.hidden = false;
  refresh();
}

const legacy = document.querySelector('[data-native-legacy]');
if (legacy) setupLegacy(legacy);
