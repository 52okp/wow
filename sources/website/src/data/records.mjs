import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { recordKinds } from './routes.mjs';

export const listingSize = 50;
const memo = new Map();
const qualityNames = {
  粗糙: 'poor', 普通: 'common', 优秀: 'uncommon', 精良: 'rare', 史诗: 'epic', 传说: 'legendary', 传家宝: 'heirloom',
};

export function recordsFor(kind) {
  if (memo.has(kind)) return memo.get(kind);
  const { section } = recordKinds[kind];
  const data = JSON.parse(readFileSync(resolve('public', 'data', 'library', section + '.json'), 'utf8'));
  const rows = data.rows.filter(row => Number.isSafeInteger(row.id) && row.id > 0);
  const slots = new Map();
  if (kind === 'item') {
    for (const row of rows) {
      if (!row.slot || /\b(test|unused|deprecated)\b|测试|占位|废弃|调试/iu.test(row.name)) continue;
      const key = equipmentGroup(row);
      const list = slots.get(key) ?? [];
      slots.set(key, list);
      list.push(row);
    }
    for (const options of slots.values()) options.sort((a, b) => Number(a.level ?? 0) - Number(b.level ?? 0));
  }
  const record = { ...data, rows, slots };
  memo.set(kind, record);
  return record;
}

export function qualityClass(quality) {
  return qualityNames[quality] ? 'quality-' + qualityNames[quality] : '';
}

export function displayFact(value) {
  return Array.isArray(value) ? value.join('、') : String(value ?? '');
}

export function recordFacts(collection, record) {
  return collection.columns
    .filter(column => column.key !== 'name' && record[column.key] != null && record[column.key] !== '')
    .map(column => ({ label: column.label, value: displayFact(record[column.key]) }));
}

export function listPages(total) {
  return Math.ceil(total / listingSize);
}


function equipmentGroup(row) {
  return [row.slot, row.category, row.quality].join('|');
}

export function similarItems(collection, row) {
  const options = collection.slots.get(equipmentGroup(row)) ?? [];
  const position = options.findIndex(item => Number(item.level ?? 0) >= Number(row.level ?? 0));
  const start = Math.max(0, (position < 0 ? options.length : position) - 3);
  return options.slice(start, start + 7).filter(item => item.id !== row.id).slice(0, 6);
}