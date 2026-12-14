import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { itemIconDataPath, itemIconLibraryIds } from '../src/data/item-icon-url.mjs';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: node scripts/generate-item-icons.mjs <DB2 CSV directory>');

function readNumericTable(file, fields) {
  const [header, ...lines] = readFileSync(resolve(directory, file), 'utf8').trim().split(/\r?\n/);
  const columns = header.replace(/^\uFEFF/, '').split(',');
  const indices = fields.map(field => {
    const index = columns.indexOf(field);
    if (index === -1) throw new Error(file + ' is missing ' + field);
    return index;
  });
  return lines.map(line => {
    const values = line.split(',');
    return indices.map(index => Number(values[index]));
  });
}

const direct = new Map(readNumericTable('Item.csv', ['ID', 'IconFileDataID']));
const appearances = new Map(readNumericTable('ItemAppearance.csv', ['ID', 'DefaultIconFileDataID']));
const modifications = readNumericTable('ItemModifiedAppearance.csv', [
  'ItemID', 'ItemAppearanceID', 'ItemAppearanceModifierID', 'OrderIndex',
]);
modifications.sort((a, b) => Number(a[2] !== 0) - Number(b[2] !== 0) || a[3] - b[3]);

const appearanceIcons = new Map();
for (const [itemId, appearanceId] of modifications) {
  const fileId = appearances.get(appearanceId);
  if (fileId > 0 && !appearanceIcons.has(itemId)) appearanceIcons.set(itemId, fileId);
}

const items = new Set();
let canonicalCount = 0;
const iconIndex = {};
for (const section of itemIconLibraryIds) {
  const { rows } = JSON.parse(readFileSync(new URL('../public/data/library/' + section + '.json', import.meta.url), 'utf8'));
  for (const row of rows) {
    if (!Number.isSafeInteger(row.id) || row.id <= 0) continue;
    items.add(row.id);
    const icon = direct.get(row.id) || appearanceIcons.get(row.id);
    if (!Number.isSafeInteger(icon) || icon <= 0) continue;
    if (section === 'items') canonicalCount++;
    iconIndex[row.id] = icon;
  }
}
if (!canonicalCount) throw new Error('No icons matched the main items library');

writeFileSync(new URL('../public' + itemIconDataPath, import.meta.url), JSON.stringify(iconIndex) + '\n');
console.log(JSON.stringify({
  canonicalCount,
  requestedIds: items.size,
  mappedIds: Object.keys(iconIndex).length,
  uniqueIcons: new Set(Object.values(iconIndex)).size,
  unmapped: [...items].filter(id => !iconIndex[id]),
}));
