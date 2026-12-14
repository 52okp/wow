import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { escapeHtml, pageUrl, recordUrl } from './routes.mjs';
import { itemIconUrl } from './item-icon-url.mjs';
import { recordIconUrl } from './item-icons.mjs';

const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const routes = readJson(resolve('src/data', 'profession-leveling-routes.json'));
const recipes = readJson(resolve('public/data', 'profession-recipes.json'));
const stages = [[1, 75], [75, 150], [150, 225], [225, 300]];

export function professionLevelingGuide(skill) {
  const route = routes[skill];
  if (!route) throw new Error('Missing leveling route for ' + skill);
  const id = 'upgrade-' + skill;
  const recipeUrl = pageUrl(id);

  const { rows } = readJson(resolve('public/data/library', id + '.json'));
  const lookup = new Map(rows.map(row => [row.id, row]));
  const reserve = new Map();
  const shopping = new Map();
  const steps = route.steps.map(([from, to, spell, crafts, source, { extra, learnItem, outputs = [] }]) => {
    const recipe = lookup.get(spell);
    if (!recipe) throw new Error('Missing leveling recipe ' + spell + ' in ' + id);
    const materials = [];
    if (recipe.materials && recipe.materials !== '—') {
      for (const [index, part] of recipe.materials.split('、').entries()) {
        const match = part.trim().match(/^(.*?)\s*×\s*(\d+)$/u);
        if (!match) throw new Error('Unrecognized material for recipe ' + spell + ': ' + part);
        const itemId = recipes[spell]?.materials?.[index];
        const name = match[1];
        const quantity = Number(match[2]) * crafts;
        materials.push({ name, itemId, quantity });
        const key = itemId ?? name;
        const used = Math.min(reserve.get(key) ?? 0, quantity);
        if (used) reserve.set(key, reserve.get(key) - used);
        if (quantity > used) {
          const material = shopping.get(key) ?? { name, itemId, quantity: 0 };
          material.quantity += quantity - used;
          shopping.set(key, material);
        }
      }
    }
    for (const [item, amount] of outputs) reserve.set(item, (reserve.get(item) ?? 0) + amount * crafts);
    const { icon, product } = recipes[spell] ?? {};
    return { from, to, recipe, icon, crafts, source, extra, learnItem, materials, product };
  });

  const versionNote = skill === 'blacksmithing'
    ? '<p class="resource-description">青铜短剑在锻造 95 可学，82–95 先用铜质符文护手过渡。</p>'
    : '';
  const intro = route.intro ?? '沿省钱路线分段制作。次数为估算，黄字和绿字配方可能需要多做几次，材料价格以本服为准。';
  const firstRank = route.checkpoints && !route.checkpoints[1]
    ? { text: '先在训练师处学习初级。角色达到 10 级、专业达到 50 时即可学中级，把技能上限从 75 提到 150。' }
    : undefined;
  return '<section class="resource-section profession-leveling" id="leveling-guide" aria-labelledby="leveling-guide-title" tabindex="-1">' +
    '<header class="profession-guide-heading"><h2 id="leveling-guide-title">1–300 级冲级路线</h2>' +
    '<a href="' + recipeUrl + '#recipe-library">查看配方资料</a></header>' +
    '<p class="resource-description">' + escapeHtml(intro) + '</p>' +
    versionNote +
    '<nav class="profession-guide-stages" aria-label="冲级阶段">' +
    stages.map(([from, to]) => '<a class="button" href="#leveling-' + from + '">' + from + '–' + to + '</a>').join('') +
    '</nav>' +
    '<details class="profession-guide-shopping" open><summary>材料清单</summary>' +
    '<p>' + (route.checkpoints
      ? '按制作顺序扣除了先前产出的材料。配方和升阶材料见下方各阶段。'
      : '按路线制作顺序扣除了前面步骤产出的材料。需要另学的配方可查看各步骤的获取方式。') + '</p>' +
    '<ul class="recipe-items">' + [...shopping.values()].map(material => '<li>' + materialLink(material) + '</li>').join('') + '</ul>' +
    '</details>' +
    stages.map(([from, to]) => '<section class="profession-guide-stage" id="leveling-' + from +
      '"><h3>' + from + '–' + to + ' 级</h3>' + checkpointMarkup(route.checkpoints?.[from] ?? (from === 1 ? firstRank : undefined)) +
      '<div class="library-scroll" role="region" aria-label="' + from + '–' + to + ' 级配方" tabindex="0">' +
      '<table class="library-table profession-guide-table"><thead><tr><th scope="col">技能</th><th scope="col">配方</th>' +
      '<th scope="col">制作次数</th><th scope="col">本步所需材料</th></tr></thead><tbody>' +
      steps.filter(step => step.from >= from && step.from < to).map(step => stepRow(step, recipeUrl)).join('') +
      '</tbody></table></div></section>').join('') +
    (route.source ? '<p class="resource-description"><a href="' + escapeHtml(route.source) + '" target="_blank" rel="noopener noreferrer">参考资料</a></p>' : '') +
    '</section>';
}

function checkpointMarkup(checkpoint) {
  if (!checkpoint) return '';
  const links = checkpoint.links?.map(([kind, id, name]) =>
    '<a href="' + recordUrl(kind, id) + '">' + escapeHtml(name) + '</a>',
  ).join(' · ');
  const text = escapeHtml(checkpoint.text).replaceAll('\n', '<br>');
  return '<p class="resource-description">' + text + (links ? ' ' + links : '') + '</p>';
}

function iconMarkup(url) {
  return url ? '<img class="item-icon" src="' + url + '" alt="" width="28" height="28" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : '';
}

function materialLink({ name, itemId, quantity }) {
  const label = escapeHtml(name) + ' ×' + quantity;
  if (!itemId) return '<span class="recipe-item">' + label + '</span>';
  return '<a class="recipe-item item-icon-label" href="' + recordUrl('item', itemId) + '" data-tooltip="item:' + itemId +
    '">' + iconMarkup(recordIconUrl(itemId)) + label + '</a>';
}

function stepRow({ from, to, recipe, icon, crafts, source, extra, learnItem, materials, product }, recipeUrl) {
  const range = from === to ? from + '（备料）' : from + '–' + to;
  const query = recipeUrl + '?q=' + encodeURIComponent(recipe.name) + '#recipe-library';
  const tooltip = product ? ' data-tooltip="item:' + product + '"' : '';
  const materialsMarkup = materials.length ? '<div class="recipe-items">' + materials.map(materialLink).join('') + '</div>' : '—';
  return '<tr><th scope="row">' + range + '</th><td>' +
    '<a class="item-icon-label" href="' + query + '"' + tooltip + '>' + iconMarkup(itemIconUrl(icon)) + escapeHtml(recipe.name) + '</a>' +
    '<small class="profession-guide-meta">' + escapeHtml(source) +
    (learnItem ? ' · <a href="' + recordUrl('item', learnItem) + '">查看食谱</a>' : '') + '</small></td>' +
    '<td>×' + crafts + (extra ? '<small class="profession-guide-meta">含后续备料 ' + extra + ' 次</small>' : '') +
    '</td><td>' + materialsMarkup + '</td></tr>';
}
