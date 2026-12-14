import { escapeHtml, recordUrl } from './routes.mjs';
import { itemIconUrl } from './item-icon-url.mjs';

export const itemSetPageSize = 50;
export const itemSetSorts = [
  ['name', '名称 A–Z'], ['level-high', '物品等级从高到低'],
  ['level-low', '物品等级从低到高'], ['pieces', '部件数量从多到少'], ['required', '需求等级从高到低'],
];
const collator = new Intl.Collator('zh-CN', { numeric: true });
const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase();

export function itemSetUrl(id) { return '/sets/' + id + '/'; }

export function groupItemSetsByName(rows) {
  const groups = new Map();
  for (const set of rows) {
    const group = groups.get(set.name) ?? [];
    group.push(set);
    groups.set(set.name, group);
  }
  return groups;
}

export function itemLevelLabel(levels) {
  return levels.length ? [...new Set(levels)].join('–') : '—';
}

export function selectItemSets(rows, params = new URLSearchParams()) {
  const selected = ['class', 'tag', 'quality', 'type', 'origin'].map(key => params.get(key) || '');
  const [className, tag, quality, type, origin] = selected;
  const terms = normalize(params.get('q')).trim().split(/\s+/).filter(Boolean);
  const [minRequired, maxRequired, minLevel, maxLevel] = ['min-required', 'max-required', 'min-level', 'max-level']
    .map(key => /^\d+$/.test(params.get(key) ?? '') ? Number(params.get(key)) : null);
  const matched = rows.filter(set => {
    if (className && !set.classes.includes(className)) return false;
    if (tag && set.tag !== tag) return false;
    if (quality && !set.qualities.includes(quality)) return false;
    if (type && !set.types.includes(type)) return false;
    if (origin && set.origin !== origin) return false;
    const required = set.requiredLevel;
    const [low, high] = set.itemLevels;
    if ((minRequired !== null && (!required || required < minRequired)) ||
        (maxRequired !== null && (!required || required > maxRequired)) ||
        (minLevel !== null && (!high || high < minLevel)) ||
        (maxLevel !== null && (!low || low > maxLevel))) return false;
    if (!terms.length) return true;
    const search = normalize([set.name, set.id, set.tag, ...set.classes, ...set.parts.flatMap(part => [part.name, part.id])].join(' '));
    return terms.every(term => search.includes(term));
  });
  const nameOrder = (a, b) => collator.compare(a.name, b.name) || a.id - b.id;
  const comparators = {
    'level-high': (a, b) => (b.itemLevels[1] ?? -1) - (a.itemLevels[1] ?? -1),
    'level-low': (a, b) => (a.itemLevels[0] ?? Infinity) - (b.itemLevels[0] ?? Infinity),
    pieces: (a, b) => b.parts.length - a.parts.length,
    required: (a, b) => b.requiredLevel - a.requiredLevel,
  };
  const sort = params.get('sort');
  const compare = Object.prototype.hasOwnProperty.call(comparators, sort) ? comparators[sort] : null;
  return matched.sort(compare ? (a, b) => compare(a, b) || nameOrder(a, b) : nameOrder);
}

function pieceThumb(part) {
  const src = itemIconUrl(part.icon);
  if (!src) return '';
  const name = escapeHtml(part.name || part.slot || '物品 #' + part.id);
  const img = '<img class="item-icon" src="' + src + '" alt="" width="24" height="24" loading="lazy" decoding="async" referrerpolicy="no-referrer">';
  return part.known ? '<a href="' + recordUrl('item', part.id) + '" aria-label="' + name + '" data-tooltip="item:' + part.id + '">' + img + '</a>'
    : '<span title="' + name + '">' + img + '</span>';
}

export function setClassLabels(names, icons) {
  if (!names.length) return '—';
  return '<span class="set-class-labels">' + names.map(name => {
    const icon = icons[name];
    const img = icon ? '<img class="game-icon" src="/icons/' + icon + '.webp" alt="" width="20" height="20" loading="lazy" decoding="async">' : '';
    return '<span>' + img + escapeHtml(name) + '</span>';
  }).join('') + '</span>';
}

export function itemSetRows(rows, classIcons, nameGroups) {
  return rows.map(set => {
    const sharedName = nameGroups.get(set.name).length > 1;
    const nameLabel = sharedName ? ' aria-label="' + escapeHtml(set.name + '，' + set.origin + '，套装 ID ' + set.id) + '"' : '';
    const tag = set.tag === '其他套装' ? '' : escapeHtml(set.tag);
    const notes = sharedName ? [tag, escapeHtml(set.origin), 'ID ' + set.id].filter(Boolean).join(' · ') : tag;
    const level = !set.itemLevels.length && sharedName ? '未收录' : itemLevelLabel(set.itemLevels);
    return '<tr><th scope="row"><a class="set-name" href="' + itemSetUrl(set.id) + '"' + nameLabel + '>' + escapeHtml(set.name) + '</a>' +
      (notes ? '<small class="set-list-tag">' + notes + '</small>' : '') +
      '</th><td class="set-level">' + level + '</td>' +
      '<td><div class="set-piece-summary"><span class="set-piece-icons">' + set.parts.slice(0, 6).map(pieceThumb).join('') +
      '</span><span class="set-piece-count">' + (set.parts.length ? set.parts.length + ' 件' : '—') + '</span></div></td>' +
      '<td>' + escapeHtml(set.types.join(' · ') || '—') + '</td><td>' + setClassLabels(set.classes, classIcons) + '</td></tr>';
  }).join('');
}
