import { menuGroups, pages, shortcuts } from '../../site/catalog.mjs';

export { menuGroups, pages, shortcuts };

export const recordKinds = {
  item: { section: 'items', name: '物品' },
  spell: { section: 'spells', name: '法术' },
  npc: { section: 'npcs', name: 'NPC' },
  quest: { section: 'quests', name: '任务' },
};

export const kindForSection = Object.fromEntries(
  Object.entries(recordKinds).map(([kind, value]) => [value.section, kind]),
);

export function pageName(id) {
  return pages[id]?.title ?? (id === 'talents' ? '天赋模拟器' : id);
}

export function pageUrl(id) {
  if (id === 'home') return '/';
  if (id === 'talents') return '/tools/talent-calc/';
  if (id === 'auction') return '/ah/';
  if (id === 'class-food') return classFoodUrl('paladin');
  return '/' + id + '/';
}

export function pageHref(id) {
  return pages[id]?.externalUrl ?? pageUrl(id);
}

export function classFoodUrl(token) {
  return '/class-food/' + token + '/';
}

export function recordUrl(kind, id) {
  return '/' + kind + '/' + id + '/';
}

export function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, character => entities[character]);
}

export function jsonForHtml(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
