import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const metadata = process.argv[2];
if (!metadata) throw new Error('Usage: node scripts/generate-profession-recipes.mjs <DB2 CSV directory>');

const library = new URL('../public/data/library/', import.meta.url);
const readLibrary = id => JSON.parse(readFileSync(new URL(id + '.json', library), 'utf8')).rows;
const items = new Map(readLibrary('items').map(row => [row.id, row.name]));
const icons = JSON.parse(readFileSync(new URL('../public/data/item-icons.json', import.meta.url), 'utf8'));
const names = new Map();
for (const [id, name] of items) names.set(name, names.has(name) ? null : id);

const recipeRows = new Map();
for (const file of readdirSync(library)) {
  if (!/^(profession|upgrade)-[^.]+\.json$/.test(file)) continue;
  for (const row of readLibrary(file.slice(0, -5))) recipeRows.set(row.id, row);
}

function* readNumericTable(file, fields) {
  const [header, ...lines] = readFileSync(resolve(metadata, file), 'utf8').trim().split(/\r?\n/);
  const columns = header.replace(/^\uFEFF/, '').split(',');
  const indices = fields.map(field => {
    const index = columns.indexOf(field);
    if (index === -1) throw new Error(file + ' is missing ' + field);
    return index;
  });
  for (const line of lines) {
    const values = line.split(',');
    const spell = Number(values[indices[0]]);
    if (recipeRows.has(spell)) yield indices.map(index => Number(values[index]));
  }
}

const placeholderIcons = new Set([134400, 136235]);
const spellIcons = new Map();
for (const [spell, difficulty, icon] of readNumericTable('SpellMisc.csv', ['SpellID', 'DifficultyID', 'SpellIconFileDataID'])) {
  if (icon > 0 && !placeholderIcons.has(icon) && (difficulty === 0 || !spellIcons.has(spell))) {
    spellIcons.set(spell, icon);
  }
}

const products = new Map();
for (const [spell, effect, item] of readNumericTable('SpellEffect.csv', ['SpellID', 'Effect', 'EffectItemType'])) {
  if (!items.has(item) || ![24, 157].includes(effect)) continue;
  if (!products.has(spell)) products.set(spell, []);
  products.get(spell).push(item);
}

const ingredients = new Map();
const reagentFields = Array.from({ length: 8 }, (_, index) => 'Reagent_' + index);
for (const [spell, ...ids] of readNumericTable('SpellReagents.csv', ['SpellID', ...reagentFields])) {
  ingredients.set(spell, ids.filter(id => items.has(id)));
}

function matchItems(label, candidates = []) {
  if (!label || label === '—') return undefined;
  const matches = label.split('、').map(part => {
    const name = part.replace(/\s*×\s*\d+$/, '').trim();
    return candidates.find(id => items.get(id) === name) ?? names.get(name) ?? null;
  });
  return matches.some(Boolean) ? matches : undefined;
}

const recipes = {};
for (const [id, row] of recipeRows) {
  const output = matchItems(row.output, products.get(id));
  const materials = matchItems(row.materials, ingredients.get(id));
  const product = output?.find(itemId => items.get(itemId) === row.name);
  const productIcon = [product, ...(output ?? [])].map(itemId => icons[itemId])
    .find(fileId => fileId && !placeholderIcons.has(fileId));
  const icon = productIcon ?? spellIcons.get(id);
  if (icon || output || materials) recipes[id] = { icon, product, output, materials };
}
if (!Object.keys(recipes).length) throw new Error('No profession recipe metadata matched.');

writeFileSync(new URL('../public/data/profession-recipes.json', import.meta.url), JSON.stringify(recipes) + '\n');
console.log(JSON.stringify({
  recipes: Object.keys(recipes).length,
  rows: recipeRows.size,
  withIcons: Object.values(recipes).filter(row => row.icon).length,
  withMaterials: Object.values(recipes).filter(row => row.materials).length,
}));
