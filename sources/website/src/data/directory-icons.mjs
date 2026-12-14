import { itemIconUrl } from './item-icon-url.mjs';

const sectionIcons = {
  attunements: 134237,
  bis: 133071,
  camping: 135805,
  classes: 135274,
  commerce: 133784,
  'dps-rankings': 132355,
  dungeons: 134237,
  'item-changes': 133733,
  items: 133633,
  legacy: 133742,
  map: 134269,
  'mega-servers': 134269,
  npcs: 236448,
  pets: 132161,
  pvp: 134472,
  quests: 134327,
  races: 236450,
  'raid-consumables': 134829,
  'raid-enchants': 135913,
  raids: 134154,
  reputation: 236682,
  'reputation-rewards': 134411,
  sets: 133071,
  'spell-changes': 135932,
  spells: 135932,
  'tier-one': 133071,
  travel: 132239,
  'undermine-real': 133784,
  zones: 134269,
};

const schoolIcons = { 物理: 135274, 神圣: 135920, 火焰: 135810, 自然: 136048, 冰霜: 135846, 暗影: 136197, 奥术: 135728 };
const creatureIcons = {
  亡灵: 236458, 人型生物: 236448, 野兽: 132161, 机械: 134152, 元素生物: 136116,
  龙类: 134154, 小动物: 132161, 恶魔: 136172, 巨人: 134151, 非战斗宠物: 132161,
};
const factionIcons = { 联盟: 236577, 联盟部队: 236577, 部落: 236612, 部落军队: 236612 };
const questIcons = { 职业: 135274, 专业: 133971, 地下城: 134237, 团队: 134154, PvP: 134472, 节日: 134411 };
const transportIcons = { 船只: 1634245, 空中接驳: 132239, 飞艇: 1634246 };
const professionKeys = {
  炼金术: 'alchemy', 锻造: 'blacksmithing', 附魔: 'enchanting', 工程学: 'engineering',
  制皮: 'leatherworking', 裁缝: 'tailoring', 草药学: 'herbalism', 采矿: 'mining',
  剥皮: 'skinning', 烹饪: 'cooking', 急救: 'first-aid', 钓鱼: 'fishing',
};
const professions = {
  alchemy: 136240, blacksmithing: 136241, enchanting: 136244, engineering: 136243,
  leatherworking: 133611, tailoring: 136249, herbalism: 136246, mining: 136248,
  skinning: 134366, cooking: 133971, 'first-aid': 135966, fishing: 136245,
};

export function sectionIconFile(id, page) {
  return page?.iconFileId ?? sectionIcons[id];
}

export function directoryIconFile(section, entry) {
  if (Number.isSafeInteger(entry.iconFile)) return entry.iconFile;
  switch (section) {
    case 'spells':
    case 'spell-changes':
      return schoolIcons[entry.school] ?? sectionIcons[section];
    case 'npcs':
      return creatureIcons[entry.type] ?? sectionIcons.npcs;
    case 'reputation':
      return factionIcons[entry.parent] ?? sectionIcons.reputation;
    case 'quests':
      return questIcons[entry.group] ?? sectionIcons.quests;
    case 'camping':
      return professions[professionKeys[entry.profession]] ?? sectionIcons.camping;
    case 'travel':
      return transportIcons[entry.mode] ?? sectionIcons.travel;
    case 'attunements':
    case 'dps-rankings':
    case 'dungeons':
    case 'pets':
    case 'raids':
    case 'tier-one':
    case 'zones':
      return sectionIcons[section];
    default:
      return undefined;
  }
}

export function directoryIconUrl(section, entry) {
  return itemIconUrl(directoryIconFile(section, entry));
}
