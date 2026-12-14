import { escapeHtml, recordUrl } from './routes.mjs';
import { directoryIconUrl } from './directory-icons.mjs';
import { itemIconUrl } from './item-icon-url.mjs';

export const questPageSize = 50;
export const questGroups = ['全部', '地区', '地下城', '团队', '职业', '专业', 'PvP', '节日', '其他'];
export const questSorts = [
  ['name', '按名称'], ['id', '按编号'], ['level-high', '任务等级从高到低'],
  ['level-low', '任务等级从低到高'], ['required', '需求等级从低到高'],
];
const collator = new Intl.Collator('zh-CN', { numeric: true });
const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase();
function limit(params, key) {
  const text = params.get(key) ?? '';
  return /^\d+$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : null;
}

export function selectQuests(rows, params = new URLSearchParams()) {
  const kind = params.get('group');
  const faction = params.get('faction');
  const area = params.get('area');
  const reward = params.get('reward') === '1';
  const terms = normalize(params.get('q')).trim().split(/\s+/).filter(Boolean);
  const min = limit(params, 'min-level');
  const max = limit(params, 'max-level');
  const minRequired = limit(params, 'min-required');
  const maxRequired = limit(params, 'max-required');

  const filtered = rows.filter(row => {
    if (questGroups.includes(kind) && kind !== '全部' && row.group !== kind) return false;
    if (faction && row.faction !== faction) return false;
    if (area && row.area !== area) return false;
    if (reward && !row.rewardItems?.length && !row.rewardChoices?.length) return false;
    if (min !== null && (!row.level || row.level < min)) return false;
    if (max !== null && (!row.level || row.level > max)) return false;
    if (minRequired !== null && (!row.requiredLevel || row.requiredLevel < minRequired)) return false;
    if (maxRequired !== null && (!row.requiredLevel || row.requiredLevel > maxRequired)) return false;
    const searchable = normalize([row.name, row.nameEn, row.id, row.area, row.areaEn, row.detail].join(' '));
    return terms.every(term => searchable.includes(term));
  });

  const numeric = {
    id: (a, b) => a.id - b.id,
    'level-high': (a, b) => (b.level || 0) - (a.level || 0),
    'level-low': (a, b) => (a.level || Infinity) - (b.level || Infinity),
    required: (a, b) => (a.requiredLevel || Infinity) - (b.requiredLevel || Infinity),
  };
  const sort = params.get('sort');
  const compare = Object.prototype.hasOwnProperty.call(numeric, sort) ? numeric[sort] : null;
  const byName = (a, b) => collator.compare(a.name, b.name) || a.id - b.id;
  return filtered.sort(compare ? (a, b) => compare(a, b) || byName(a, b) : byName);
}

function rewardsFor(quest, catalog) {
  const rewards = [...new Set([...(quest.rewardItems ?? []), ...(quest.rewardChoices ?? [])])];
  if (!rewards.length) return '—';
  const icons = rewards.slice(0, 4).map(id => {
    const known = catalog[id];
    if (!known) return '<small>#' + id + '</small>';
    const label = escapeHtml(known.name);
    const src = itemIconUrl(known.icon);
    const tile = src ? '<img class="item-icon" src="' + src + '" alt="" width="24" height="24" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : label;
    return '<a href="' + recordUrl('item', id) + '" aria-label="' + label + '" data-tooltip="item:' + id + '">' + tile + '</a>';
  }).join('');
  const extra = rewards.length > 4 ? '<a href="' + recordUrl('quest', quest.id) + '#quest-rewards" aria-label="查看其余奖励">+' + (rewards.length - 4) + '</a>' : '';
  return '<div class="quest-reward-icons">' + icons + extra + '</div>';
}

export function questRows(rows, catalog) {
  return rows.map(row => {
    const note = row.locale === 'draft' ? '<small class="quest-name-note">暂译</small>'
      : row.locale === 'unknown' ? '<small class="quest-name-note">译名待补</small>' : '';
    const icon = '<img class="item-icon" src="' + directoryIconUrl('quests', row) +
      '" alt="" width="22" height="22" loading="lazy" decoding="async" referrerpolicy="no-referrer">';
    return '<tr><th scope="row"><a class="quest-name item-icon-label" href="' + recordUrl('quest', row.id) + '">' +
      icon + escapeHtml(row.name) + '</a>' + note + '</th><td>' + (row.level || '—') + '</td><td>' + (row.requiredLevel || '—') +
      '</td><td>' + escapeHtml(row.faction || '—') + '</td><td>' + escapeHtml(row.area || row.group || '—') +
      '</td><td>' + rewardsFor(row, catalog) + '</td></tr>';
  }).join('');
}
