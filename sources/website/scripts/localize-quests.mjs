import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const [directory, mode] = process.argv.slice(2);
if (!directory || !['prepare', 'apply'].includes(mode)) {
  throw new Error('Usage: node scripts/localize-quests.mjs <metadata directory> prepare|apply');
}
const file = resolve('public/data/library/quests.json');
const data = JSON.parse(readFileSync(file, 'utf8'));
const hasHan = value => /\p{Script=Han}/u.test(value ?? '');
const clean = value => String(value ?? '').replace(/\s+/gu, ' ').trim();
const keyFor = value => clean(value).normalize('NFKC').toLowerCase();
const originalTitle = row => row.nameEn ?? row.name;
const matchedById = new Map();
for (const edition of ['Forever', 'Classic', 'TBC', 'Wotlk', 'Cata', 'MoP']) {
  const source = resolve(directory, edition + '.lua');
  if (!existsSync(source)) continue;
  const lua = readFileSync(source, 'utf8');
  for (const [, id, text] of lua.matchAll(/^\s*\[(\d+)\]\s*=\s*\{\s*"((?:[^"\\]|\\.)*)"/gm)) {
    const title = clean(text.replace(/\\([\\"])/g, '$1').replace(/\\[nrt]/g, ' '));
    if (hasHan(title) && !matchedById.has(Number(id))) matchedById.set(Number(id), title);
  }
}
if (!matchedById.size) throw new Error('No valid localization input.');
const observed = new Map();
for (const row of data.rows) {
  const title = matchedById.get(row.id);
  if (!title) continue;
  const key = keyFor(originalTitle(row));
  if (!observed.has(key)) observed.set(key, new Set());
  observed.get(key).add(title);
}
const known = new Map();
for (const row of data.rows) {
  const equivalents = observed.get(keyFor(originalTitle(row)));
  const title = matchedById.get(row.id) ?? (equivalents?.size === 1 ? equivalents.values().next().value : undefined);
  if (title) known.set(row.id, title);
}
const checked = {
  78147: '《侵犯人体的罪行》',
  79007: '……以及你找到的那张字条',
  79008: '……以及你找到的那张字条',
};
for (const [id, title] of Object.entries(checked)) if (!known.has(Number(id))) known.set(Number(id), title);

const needed = [...new Set(data.rows.filter(row => !known.has(row.id)).map(originalTitle))];
writeFileSync(resolve(directory, 'draft-input.json'), JSON.stringify(needed, null, 2));
if (mode === 'prepare') {
  console.log(JSON.stringify({ verified: known.size, missing: data.rows.length - known.size, distinctTitles: needed.length }));
  process.exit(0);
}

const draft = JSON.parse(readFileSync(resolve(directory, 'draft-output.json'), 'utf8'));
Object.assign(draft, {
  "The Hills Have Eyes": "群山有眼",
  "Crimson Crate Delivery": "运送猩红板条箱",
  "Bristleback Retreat": "刺背撤退",
  "Waskily Wabbits!": "狡猾的兔子！",
  "Nar'thalas Almanac": "《纳萨拉斯年鉴》",
  "The Dalaran Digest": "《达拉然文摘》",
  "Bewitchments and Glamours": "《蛊惑与幻术》",
  "Secrets of the Dreamers": "《梦行者的秘密》",
  "Arcanic Systems Manual": "《奥术系统手册》",
  "Goaz Scrolls": "《戈阿兹卷轴》",
  "Runes of the Sorcerer-Kings": "《巫王的符文》",
  "Archmage Antonidas: The Unabridged Autobiography": "《大法师安东尼达斯自传》",
  "Archmage Theocritus' Research Journal": "大法师塞欧克瑞图斯的研究日志",
  "Rumi of Gnomeregan: The Collected Works": "《诺莫瑞根的鲁米作品集》",
  "The Apothecary's Metaphysical Primer": "《药剂师的形而上学入门》",
  "Ataeric: On Arcane Curiosities": "《阿泰里克论奥术奇物》",
  "Baxtan: On Destructive Magics": "《巴克斯坦论毁灭魔法》",
  "Basilisks: Should Petrification be Feared?": "《石化蜥蜴：石化真的可怕吗？》",
  "The Troll Scroll": "《巨魔卷轴》",
  "Geomancy: The Stone-Cold Truth": "《地脉法术：岩石的真相》",
  "Defensive Magics 101": "《防御魔法入门基础》",
  "A Web of Lies: Debunking Myths and Legends": "《网罗谎言：神话传说的真面目》",
  "Mummies: A Guide to the Unsavory Undead": "《木乃伊：恼人亡灵指南》"
});
const metadata = JSON.parse(readFileSync(resolve(directory, 'quests.json'), 'utf8'));
const info = new Map(metadata.data.map(row => [row.id, row]));
const classes = new Set(['Warrior', 'Paladin', 'Hunter', 'Rogue', 'Priest', 'Shaman', 'Mage', 'Warlock', 'Druid']);
const professions = new Set(['Alchemy', 'Blacksmithing', 'Cooking', 'Engineering', 'Enchanting', 'First Aid', 'Fishing', 'Herbalism', 'Leatherworking', 'Mining', 'Skinning', 'Tailoring']);
const holidays = new Set(['Seasonal', 'Lunar Festival', 'Midsummer', 'Darkmoon Faire']);
const localizedAreas = { 'Hyjal Summit': '海加尔峰', 'The Barrow Deeps': '深穴' };
const entries = [];
let substitutions = 0;
let fallbacks = 0;
const ids = value => [...new Set(String(value ?? '').split(',').map(Number).filter(id => Number.isSafeInteger(id) && id > 0))];
for (const row of data.rows) {
  const nameEn = originalTitle(row);
  const published = known.get(row.id);
  const provisional = clean(draft[nameEn]?.replaceAll('▁', ' '));
  const locale = published ? 'zh-CN' : hasHan(provisional) ? 'draft' : 'unknown';
  if (locale === 'draft') substitutions++;
  if (locale === 'unknown') fallbacks++;
  const title = published || (locale === 'draft' ? provisional : '任务 #' + row.id);
  const raw = info.get(row.id);
  const group = ['地下城', '团队', 'PvP'].includes(row.type) ? row.type
    : classes.has(raw?.category) ? '职业' : professions.has(raw?.category) ? '专业'
      : holidays.has(raw?.category) ? '节日' : row.area ? '地区' : '其他';
  const areaEn = row.areaEn ?? (localizedAreas[row.area] ? row.area : undefined);
  entries.push({ ...row, name: title, nameEn, locale, group, area: localizedAreas[areaEn] ?? row.area, areaEn,
    rewardItems: ids(raw?.reward_ids), rewardChoices: ids(raw?.choice_ids) });
}
data.rows = entries;
const wanted = new Set(entries.flatMap(row => [...row.rewardItems, ...row.rewardChoices]));
const itemNames = JSON.parse(readFileSync(resolve('public/data/library/items.json'), 'utf8')).rows;
const iconMap = JSON.parse(readFileSync(resolve('public/data/item-icons.json'), 'utf8'));
data.rewardCatalog = Object.fromEntries(itemNames.filter(item => wanted.has(item.id)).map(item => [item.id, { name: item.name, icon: iconMap[item.id] }]));
data.note = '简体中文名称按任务 ID 优先匹配 QuestieDB，少量同名任务参考已匹配译名。暂无可核实译名的任务标为暂译或显示编号，可用英文原名搜索。分类和奖励来自 EverlookDB 公开导出。';
const source = { name: 'QuestieDB 简体中文任务名称', href: 'https://github.com/Questie/QuestieDB/tree/master/l10n' };
if (!data.sources.some(entry => entry.href === source.href)) data.sources.push(source);
writeFileSync(file, JSON.stringify(data) + '\n');
console.log(JSON.stringify({ total: entries.length, provisionalTitles: substitutions, noChineseTitle: fallbacks,
  matched: entries.length-substitutions-fallbacks, withItems: entries.filter(x => x.rewardItems.length || x.rewardChoices.length).length }));
