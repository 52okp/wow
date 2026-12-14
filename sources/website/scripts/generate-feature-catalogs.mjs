import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [featureDir, professionDir, spellText] = process.argv.slice(2);
if (!featureDir || !professionDir || !spellText) {
  throw new Error('Usage: node scripts/generate-feature-catalogs.mjs <feature CSVs and reference> <profession CSVs> <localized Spell.csv>');
}

function* csvRows(file) {
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  let row = [];
  let names;
  for (const [, cell, delimiter] of text.matchAll(/("(?:[^"]|"")*"|[^,\r\n]*)(,|\r\n|\n|$)/g)) {
    if (!delimiter && !cell && !row.length) break;
    row.push(cell.startsWith('"') ? cell.slice(1, -1).replaceAll('""', '"') : cell);
    if (delimiter === ',') continue;
    if (names) yield Object.fromEntries(names.map((name, index) => [name, row[index]]));
    else names = row;
    row = [];
  }
}

const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const library = name => readJson(resolve('public/data/library', name + '.json')).rows;
const items = library('items');
const spells = library('spells');
const npcs = library('npcs');
const recipes = ['profession-enchanting', 'profession-leatherworking', 'profession-engineering'].flatMap(library);
const baseEnchants = library('raid-enchants');
const iconMap = readJson(resolve('public/data/item-icons.json'));
const recipeMeta = readJson(resolve('public/data/profession-recipes.json'));
const descriptions = new Map(Array.from(csvRows(spellText), row => [Number(row.ID), row]));
const spellById = new Map(spells.map(row => [row.id, row]));
const misc = new Map();
for (const row of csvRows(resolve(professionDir, 'SpellMisc.csv'))) if (!Number(row.DifficultyID)) misc.set(Number(row.SpellID), row);

const normalize = text => String(text ?? '').normalize('NFKC').replace(/[\s—–-]+/g, '').toLowerCase();
function nameIndex(rows) {
  const index = new Map();
  for (const row of rows) {
    const key = normalize(row.name);
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(row);
  }
  return index;
}

const itemsByName = nameIndex(items);
const npcsByName = nameIndex(npcs);
const spellsByName = nameIndex(spells);
const enchantsByName = nameIndex(baseEnchants);
const recipesByName = nameIndex(recipes);
const recipesById = new Map(recipes.map(row => [row.id, row]));
const enchantsById = new Map(baseEnchants.map(row => [row.id, row]));

function iconForSpell(id) {
  const icon = Number(misc.get(id)?.SpellIconFileDataID);
  return icon && icon !== 136235 && icon !== 134400 ? icon : undefined;
}

const duplicateItems = { 105: 11645, 107: 11646, 108: 11647, 109: 11648, 110: 11649 };
const reference = Array.from({length: 5}, (_, i) => readJson(resolve(featureDir, 'enchant-reference-' + i + '.json'))).flat();
const displayed = new Set();

function makeEnchant(entry, verified = true) {
  const key = normalize(entry.name);
  const local = enchantsByName.get(key)?.find(row => row.kind === '永久');
  const recipe = recipesById.get(entry.spellId ?? local?.id) ?? recipesByName.get(key)?.[0];
  const itemsNamed = itemsByName.get(key) ?? [];
  const isEnchant = /^附魔|^Enchant/i.test(entry.name);
  const item = isEnchant ? undefined : itemsNamed.find(item => item.id === duplicateItems[entry.ref]) ?? itemsNamed[0];
  const spellId = entry.spellId ?? local?.id ?? recipe?.id ?? spellsByName.get(key)?.[0]?.id;
  if (!item && !spellId) throw new Error('Cannot identify ' + entry.name);
  if (spellId && !item) displayed.add(spellId);
  const raw = recipe?.materials && recipe.materials !== '—' ? recipe.materials : local?.detail?.match(/(?:^| · )材料 (.+)$/u)?.[1];
  const materials = raw ? raw.split('、').flatMap((value, index) => {
    const match = value.match(/^(.*?)\s*×\s*(\d+)$/u);
    if (!match) return [];
    const fromRecipe = recipe && recipeMeta[recipe.id]?.materials?.[index];
    const id = fromRecipe || itemsByName.get(normalize(match[1]))?.[0]?.id;
    return [{ name: match[1], quantity: Number(match[2]), id, icon: iconMap[id] }];
  }) : [];
  const sources = entry.sources ?? [];
  const formulaName = sources.find(name => /^(公式|图样|结构图|设计图|图纸|配方)[：:]/u.test(name))
    ?? local?.detail?.match(/(?:^| · )配方 (.*?)(?: · |$)/u)?.[1];
  const formula = formulaName ? {name: formulaName, id: itemsByName.get(normalize(formulaName))?.[0]?.id} : undefined;
  const trail = (entry.trail ?? '').replace(/^[·、\s]+/, '').trim();
  const names = sources.filter(name => name !== formulaName && !/^另有 \d+/.test(name));
  const sourcesNamed = [...new Set(names)].map(name => ({
    name, npc: npcsByName.get(normalize(name))?.[0]?.id,
    item: itemsByName.get(normalize(name))?.[0]?.id,
  }));
  const slotLabel = entry.slot ?? local?.slot ?? '';
  const slot = slotLabel === '制皮护甲片' ? '护甲片' : slotLabel === '颈部' ? '项链' : slotLabel;
  const category = /护甲片/.test(entry.name) ? '制皮护甲片' : /瞄准镜/.test(entry.name) ? '工程瞄准镜'
    : isEnchant ? '附魔' : '其他永久强化';
  return {
    name: entry.name, slot, category, phase: verified ? 'P1' : '待核对',
    change: entry.flag ?? '待核对', effect: entry.effect || local?.effect || '',
    skill: entry.skill || local?.skill || undefined, itemId: item?.id,
    spellId: !item && spellById.has(spellId) ? spellId : undefined,
    icon: iconMap[item?.id] || iconForSpell(spellId) || recipeMeta[spellId]?.icon || (isEnchant ? 136244 : undefined),
    materials, formula, sources: sourcesNamed,
    acquire: trail && !sourcesNamed.some(source => source.name === trail) ? trail : undefined,
  };
}

if (reference.length !== 193) throw new Error('The P1 reference catalog should contain 193 entries');
const enchantments = reference.map(row => makeEnchant(row));
for (const row of library('profession-enchanting')) {
  if (row.category !== '装备附魔' || displayed.has(row.id)) continue;
  const local = enchantsById.get(row.id);
  if (local?.kind !== '永久') continue;
  enchantments.push(makeEnchant({name: row.name, spellId: row.id, skill: local.skill, slot: local.slot}, false));
}
writeFileSync(resolve('public/data/raid-enhancements.json'), JSON.stringify(enchantments) + '\n');

const duration = new Map(Array.from(csvRows(resolve(featureDir, 'SpellDuration.csv')), row => [Number(row.ID), Number(row.Duration)]));
const cooldowns = new Map();
for (const row of csvRows(resolve(featureDir, 'SpellCooldowns.csv'))) if (!Number(row.DifficultyID)) {
  cooldowns.set(Number(row.SpellID), Math.max(Number(row.CategoryRecoveryTime), Number(row.RecoveryTime)));
}
const effects = new Map();
for (const row of csvRows(resolve(professionDir, 'SpellEffect.csv'))) if (!Number(row.DifficultyID)) {
  effects.set(row.SpellID + ':' + (Number(row.EffectIndex) + 1), row);
}

function durationText(ms) {
  if (ms < 0) return '直到取消';
  if (!ms) return '';
  return ms % 60000 === 0 ? ms / 60000 + ' 分钟' : ms / 1000 + ' 秒';
}

const shortDescriptions = {
  20554: '攻击与施法速度提高 10%，持续 15 秒。',
  20549: '使 8 码内最多 5 个敌人昏迷 2 秒。',
  20577: '从 5 码内的人型生物或亡灵尸体取食，每 2 秒恢复 7% 的生命值和法力值，持续 10 秒。移动、行动或受伤会中断效果。',
  1260189: '法术和攻击有几率吸取目标的生命值。',
  1260201: '法术和攻击有几率吸取目标的生命值。',
  1260270: '引导 6 秒，恢复 50% 的最大生命值。移动、行动或受伤会中断引导。',
};

function spellDescription(id) {
  const raw = descriptions.get(id)?.Description_lang || descriptions.get(id)?.AuraDescription_lang || '';
  const resolved = raw
    .replace(/\$(\d+)?d\b/g, (match, spell) => durationText(duration.get(Number(misc.get(Number(spell ?? id))?.DurationIndex))) || match)
    .replace(/\$(\d+)?[smtw](\d+)(?!\d)/gi, (match, spell, index) => {
      const row = effects.get((spell ?? id) + ':' + index);
      const value = match.includes('t') ? Number(row?.EffectAuraPeriod) / 1000 : Math.abs(Number(row?.EffectBasePointsF));
      return Number.isFinite(value) ? String(Math.round(value * 1000) / 1000) : match;
    })
    .replace(/\$\{(\d+(?:\.\d+)?)\}\.([0-6])(?!\d)/g, (_, value, precision) => Number(value).toFixed(Number(precision)))
    .replace(/\$\{(\d+(?:\.\d+)?)\}/g, '$1')
    .replace(/\|n/g, '\n').replace(/\|c[0-9a-f]{8}|\|r/gi, '').trim();
  return resolved && !resolved.includes('$') && !/\|[HTA]/.test(resolved)
    ? resolved : shortDescriptions[id] || '';
}

const racialLines = {1:754,2:125,3:101,4:126,5:220,6:124,7:753,8:733,95:2980,96:2980};
const portraits = {1:236448,2:236452,3:236444,4:236450,5:236458,6:236454,7:236446,8:236456};
const playable = {战士:1,圣骑士:2,猎人:4,潜行者:8,牧师:16,萨满祭司:64,法师:128,术士:256,德鲁伊:1024};
const racialSpells = Array.from(csvRows(resolve(professionDir, 'SkillLineAbility.csv')))
  .filter(row => Object.values(racialLines).includes(Number(row.SkillLine)));

const races = library('races').map(race => {
  const classes = race.classes.split('、');
  const abilities = race.abilities.split('、').map(name => {
    const variants = racialSpells.filter(row => Number(row.SkillLine) === racialLines[race.id] && spellById.get(Number(row.Spell))?.name === name)
      .map(row => {
        const id = Number(row.Spell);
        const mask = Number(row.ClassMask);
        return { id, classes: mask > 0 ? classes.filter(name => (playable[name] & mask) !== 0) : classes,
          description: spellDescription(id), icon: iconForSpell(id),
          passive: /被动/.test(descriptions.get(id)?.NameSubtext_lang ?? '') || (Number(misc.get(id)?.Attributes_0) & 64) !== 0,
          cooldown: durationText(cooldowns.get(id)) || undefined };
      });
    if (!variants.length) throw new Error('Unmatched racial: ' + race.name + ' ' + name);
    return {name, variants};
  });
  return { id: race.id, name: race.name, faction: race.faction, classes, abilities,
    portrait: portraits[race.id] || abilities[0].variants[0].icon, zone: race.id >= 95 ? '泽风岛' : undefined };
});
writeFileSync(resolve('src/data/race-traits.json'), JSON.stringify(races) + '\n');
console.log(JSON.stringify({
  races: races.length, traits: races.flatMap(race => race.abilities).length,
  missingDescriptions: races.flatMap(race => race.abilities.flatMap(ability=>ability.variants.filter(v=>!v.description).map(v=>[ability.name,v.id]))),
  verifiedEnchantments: reference.length, otherEnchantments: enchantments.length-reference.length,
}));
