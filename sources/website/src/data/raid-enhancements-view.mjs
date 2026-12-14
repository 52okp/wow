import { escapeHtml, recordUrl } from './routes.mjs';
import { itemIconUrl } from './item-icon-url.mjs';

export const enhancementPageSize = 30;

export function enhancementOptions(rows, field) {
  return [...new Set(rows.map(row => row[field]).filter(Boolean))];
}

export function filterEnhancements(rows, params) {
  const clean = text => String(text ?? '').normalize('NFKC').toLowerCase();
  const terms = clean(params.get('q')).trim().split(/\s+/).filter(Boolean);
  return rows.filter(row => {
    if (row.phase !== 'P1' && params.get('more') !== '1') return false;
    if (['slot', 'change', 'category'].some(field => params.get(field) && params.get(field) !== row[field])) return false;
    const searchable = clean([row.name, row.slot, row.effect, row.category, row.formula?.name, row.acquire, row.itemId, row.spellId,
      ...row.sources.map(source => source.name), ...row.materials.map(material => material.name)].join(' '));
    return terms.every(term => searchable.includes(term));
  });
}

function icon(id) {
  const url = itemIconUrl(id);
  return url ? '<img class="item-icon" src="' + url + '" alt="" width="32" height="32" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : '';
}

function entity(name, kind, id, contents = escapeHtml(name)) {
  if (!id) return '<span>' + contents + '</span>';
  const hover = kind === 'item' || kind === 'spell' ? ' data-tooltip="' + kind + ':' + id + '"' : '';
  return '<a href="' + recordUrl(kind, id) + '"' + hover + '>' + contents + '</a>';
}

function materialTile({ name, quantity, id, icon: file }) {
  if (!file) return '<span class="enchant-material-text">' + entity(name, 'item', id, escapeHtml(name) + ' ×' + quantity) + '</span>';
  const contents = icon(file) + '<small>' + quantity + '</small>';
  const label = escapeHtml(name) + ' ×' + quantity;
  const attrs = ' class="enchant-material-icon" aria-label="' + label + '" title="' + label + '"';
  return id ? '<a href="' + recordUrl('item', id) + '" data-tooltip="item:' + id + '"' + attrs + '>' + contents + '</a>'
    : '<span' + attrs + '>' + contents + '</span>';
}

export function enhancementRows(rows) {
  if (!rows.length) return '<tr><td colspan="5">没有符合条件的附魔或强化。</td></tr>';
  return rows.map(row => {
    const labels = [row.change !== '沿用' && row.change, row.phase !== 'P1' && '来源待核对'].filter(Boolean);
    const recipe = row.formula ? '<div class="enchant-formula">' + entity(row.formula.name, 'item', row.formula.id) + '</div>' : '';
    const sources = row.sources.map(source => entity(source.name, source.npc ? 'npc' : 'item', source.npc || source.item)).join(' · ');
    const subtype = [row.skill && '需要技能 ' + row.skill, row.category !== '附魔' && row.category].filter(Boolean).join(' · ');
    const components = row.materials.length ? '<div class="enchant-materials">' + row.materials.map(materialTile).join('') + '</div>' : '—';
    return '<tr><th scope="row"><div class="enchant-title"><div>' + icon(row.icon) + '</div><div>' +
      entity(row.name, row.itemId ? 'item' : 'spell', row.itemId || row.spellId) +
      (labels.length ? '<small class="enchant-row-meta">' + escapeHtml(labels.join(' · ')) + '</small>' : '') +
      '</div></div></th><td>' + escapeHtml(row.slot || '—') +
      (subtype ? '<small class="enchant-row-meta">' + escapeHtml(subtype) + '</small>' : '') +
      '</td><td>' + escapeHtml(row.effect || '—') + '</td><td>' + components +
      '</td><td class="enchant-source">' + (recipe || sources || row.acquire ? recipe +
      (sources ? '<div>' + sources + '</div>' : '') + (row.acquire ? '<small class="enchant-row-meta">' + escapeHtml(row.acquire) + '</small>' : '') :
      '<span class="enchant-row-meta">来源待核对</span>') + '</td></tr>';
  }).join('');
}
