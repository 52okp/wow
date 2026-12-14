import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [metadata, itemTable, spellText, spellEffects] = process.argv.slice(2);
if (!metadata || !itemTable || !spellText || !spellEffects) {
  throw new Error('Usage: node scripts/generate-item-sets.mjs <set CSV directory> <Item.csv> <Spell.csv> <SpellEffect.csv>');
}

function* csvRows(file) {
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  let fields = [];
  let header;
  for (const [, cell, delimiter] of text.matchAll(/("(?:[^"]|"")*"|[^,\r\n]*)(,|\r\n|\n|$)/g)) {
    if (!delimiter && !cell && !fields.length) break;
    fields.push(cell.startsWith('"') ? cell.slice(1, -1).replaceAll('""', '"') : cell);
    if (delimiter === ',') continue;
    if (header) yield Object.fromEntries(header.map((key, index) => [key, fields[index]]));
    else header = fields;
    fields = [];
  }
}

const readLibrary = id => JSON.parse(readFileSync(resolve('public/data/library', id + '.json'), 'utf8'));
const local = readLibrary('sets');
const itemIcons = JSON.parse(readFileSync(resolve('public/data/item-icons.json'), 'utf8'));
const classesByName = JSON.parse(readFileSync(resolve('public/data/talent-catalog.json'), 'utf8')).classes;
const classIcons = Object.fromEntries(classesByName.map(character => [character.name, character.icon]));
const items = new Map(readLibrary('items').rows.map(item => [item.id, item]));
const spells = new Map(readLibrary('spells').rows.map(spell => [spell.id, spell]));
const tierOne = new Map(readLibrary('tier-one').rows.map(set => [set.id, set]));
const qualities = ['粗糙', '普通', '优秀', '精良', '史诗', '传说', '神器', '传家宝'];
const classes = ['战士', '圣骑士', '猎人', '潜行者', '牧师', '', '萨满祭司', '法师', '术士', '', '德鲁伊'];
const slots = ['', '头部', '颈部', '肩部', '衬衣', '胸部', '腰部', '腿部', '脚部', '手腕', '手', '手指', '饰品',
  '单手', '副手', '远程', '背部', '双手', '背包', '战袍', '胸部', '主手', '副手', '副手物品', '弹药', '投掷', '远程', '箭袋', '圣物'];
const armor = ['', '布甲', '皮甲', '锁甲', '板甲', '', '盾牌', '圣契', '神像', '图腾', '魔印'];
const weapons = ['斧', '双手斧', '弓', '枪', '锤', '双手锤', '长柄武器', '剑', '双手剑', '战刃', '法杖',
  '', '', '拳套', '', '匕首', '投掷武器', '', '弩', '魔杖', '鱼竿'];

function indexed(file, key = 'ID') {
  return new Map(Array.from(csvRows(file), row => [Number(row[key]), row]));
}

function pieceIds(row) {
  return Object.entries(row).filter(([key, value]) => key.startsWith('ItemID_') && Number(value) > 0)
    .map(([, value]) => Number(value));
}

function rewardRows(file) {
  const result = new Map();
  for (const row of csvRows(file)) {
    const set = Number(row.ItemSetID);
    const reward = { spellId: Number(row.SpellID), threshold: Number(row.Threshold), spec: Number(row.ChrSpecID) };
    if (!reward.spellId || !reward.threshold) continue;
    if (!result.has(set)) result.set(set, []);
    result.get(set).push(reward);
  }
  for (const rows of result.values()) rows.sort((a, b) => a.threshold - b.threshold || a.spellId - b.spellId || a.spec - b.spec);
  return result;
}

const current = indexed(resolve(metadata, 'ItemSet.csv'));
const classic = indexed(resolve(metadata, 'ItemSet-classic.csv'));
const currentRewards = rewardRows(resolve(metadata, 'ItemSetSpell.csv'));
const classicRewards = rewardRows(resolve(metadata, 'ItemSetSpell-classic.csv'));
const rawItems = indexed(itemTable);
const sparse = indexed(resolve(metadata, 'ItemSparse.csv'));
const descriptions = indexed(spellText);
const effects = new Map();
for (const row of csvRows(spellEffects)) {
  if (Number(row.DifficultyID)) continue;
  effects.set(row.SpellID + ':' + (Number(row.EffectIndex) + 1), Number(row.EffectBasePointsF));
}

function classNames(value) {
  if (!/^-?\d+$/.test(value ?? '')) return [];
  const mask = BigInt(value);
  if (mask <= 0n) return [];
  const names = classes.filter((name, index) => name && (mask & (1n << BigInt(index))));
  return names.length === classes.filter(Boolean).length ? [] : names;
}

function setTag({ id, series, name }) {
  if (series === '新 T1') return series;
  if (id >= 181 && id <= 189) return '地下城套装 1';
  if (id >= 511 && id <= 519) return '地下城套装 2';
  if (id >= 201 && id <= 209) return 'T1';
  if (id >= 210 && id <= 218) return 'T2';
  if (id === 521 || (id >= 523 && id <= 530)) return 'T3';
  if ([494, 495, 498, 500, 502, 504, 506, 508, 510].includes(id)) return '安其拉废墟';
  if ([493, 496, 497, 499, 501, 503, 505, 507, 509].includes(id)) return '安其拉神殿';
  if (/^(勇士|少校|督军|元帅|大元帅|高阶督军|污染者|高地人)的/.test(name)) return 'PvP';
  return '其他套装';
}

function itemType(row, slot) {
  if (slot === '手指') return '戒指';
  if (slot === '颈部') return '项链';
  if (slot === '饰品' || slot === '圣物' || slot === '战袍') return slot;
  if (Number(row?.ClassID) === 4) return armor[row.SubclassID] || slot;
  if (Number(row?.ClassID) === 2) return weapons[row.SubclassID] || slot;
  return slot;
}

function partFor(id, slotHint) {
  const known = items.get(id);
  const info = sparse.get(id);
  const raw = rawItems.get(id);
  const slot = known?.slot || slotHint || slots[info?.InventoryType || raw?.InventoryType] || '';
  const name = known?.name || info?.Display_lang || '';
  return {
    id, name, slot, type: itemType(raw, slot) || '',
    icon: itemIcons[id] || (Number(raw?.IconFileDataID) > 0 ? Number(raw.IconFileDataID) : undefined),
    quality: known?.quality || (name ? qualities[info?.OverallQualityID] : undefined),
    level: known?.level || (name ? Number(info?.ItemLevel) || undefined : undefined),
    required: known?.required || (name ? Number(info?.RequiredLevel) || undefined : undefined),
    known: Boolean(known),
  };
}

function bonusText(spellId, seen = new Set()) {
  if (seen.has(spellId)) return '';
  seen.add(spellId);
  const row = descriptions.get(spellId);
  const raw = row?.Description_lang || row?.AuraDescription_lang;
  if (!raw) return '';
  const text = raw.replace(/\$@spelldesc(\d+)/gi, (match, id) => bonusText(Number(id), seen) || match)
    .replace(/\$(\d+)?[sm](\d+)/gi, (match, spell, index) => {
      const value = effects.get((spell || spellId) + ':' + index);
      return Number.isFinite(value) ? String(Math.round(Math.abs(value) * 1000) / 1000) : match;
    })
    .replace(/\$\{(\d+(?:\.\d+)?)\}\.([0-6])(?!\d)/g, (_, value, precision) => Number(value).toFixed(Number(precision)))
    .replace(/\$\{(\d+(?:\.\d+)?)\}/g, '$1')
    .replace(/\|n/g, '\n').replace(/\|c[0-9a-f]{8}|\|r/gi, '').trim();
  return !text.includes('$') && !/\|[HTA]/.test(text) ? text : '';
}

function existingBonuses(detail) {
  return Array.from(detail.matchAll(/(?:^奖励\s*| · )(\d+) 件 (.*?)(?= · \d+ 件 |$)/gmu),
    ([, threshold, text]) => [Number(threshold), text]);
}

const setIds = new Set();
const rows = local.rows.map(set => {
  const source = current.get(set.id);
  if (!source || setIds.has(set.id)) throw new Error('Invalid item set ID ' + set.id);
  setIds.add(set.id);
  const members = pieceIds(source);
  const slotHints = new Map(Array.from((set.detail.split('\n')[0] ?? '').matchAll(/([^、#\s]+)\s+#(\d+)/gu),
    ([, slot, id]) => [Number(id), slot]));
  const parts = members.map(id => partFor(id, slotHints.get(id)));
  const restrictions = members.map(id => classNames(sparse.get(id)?.AllowableClass)).filter(names => names.length);
  const allowed = restrictions.length ? restrictions[0].filter(name => restrictions.every(names => names.includes(name))) : [];
  const character = tierOne.get(set.id)?.character;
  const roles = character ? [character] : allowed;
  const levels = parts.flatMap(part => part.level ? [part.level] : []);
  const old = classic.get(set.id);
  const effects = currentRewards.get(set.id) ?? [];
  const baseline = classicRewards.get(set.id) ?? [];
  const origin = old
    ? JSON.stringify([...members].sort()) === JSON.stringify(pieceIds(old).sort()) && JSON.stringify(effects) === JSON.stringify(baseline)
      ? '经典沿用' : '无限调整'
    : '无限新增';
  const existing = existingBonuses(set.detail);
  const used = new Set();
  const bonuses = effects.map(({ threshold, spellId }) => {
    const alternative = existing.findIndex(([count], index) => count === threshold && !used.has(index));
    if (alternative >= 0) used.add(alternative);
    const spell = spells.get(spellId);
    const description = bonusText(spellId) || existing[alternative]?.[1] || spell?.detail || '';
    return { threshold, spellId, name: spell?.name || '', description, known: Boolean(spell) };
  });
  return {
    id: set.id, name: set.name, tag: setTag(set), origin, classes: roles,
    qualities: [...new Set(parts.flatMap(part => part.quality ? [part.quality] : []))],
    types: [...new Set(parts.flatMap(part => part.type ? [part.type] : []))],
    itemLevels: levels.length ? [Math.min(...levels), Math.max(...levels)] : [],
    requiredLevel: Math.max(0, ...parts.map(part => part.required || 0)),
    role: tierOne.get(set.id)?.role,
    parts, bonuses,
  };
});

if (rows.length !== local.rows.length) throw new Error('Incomplete item sets');
writeFileSync(resolve('public/data/item-sets.json'), JSON.stringify({ build: local.build, classIcons, rows }) + '\n');
console.log(JSON.stringify({ sets: rows.length, linkedParts: rows.flatMap(row => row.parts).filter(part => part.known).length,
  missingParts: rows.filter(row => !row.parts.length).map(row => row.id), bonuses: rows.flatMap(row => row.bonuses).length, describedBonuses: rows.flatMap(row => row.bonuses).filter(bonus => bonus.description).length }));
