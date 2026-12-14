// Equipment quality and levels are cross-checked with the in-game tooltip transcriptions:
// https://wowkp.com/wowdb/forever.php?dungeon=ragefire_chasm
const equipment = new Map([
  [272999, '野蛮十字弓'],
  [272996, '穴居人节杖'],
  [272998, '骨质指虎'],
  [14149, '地下斗篷'],
  [14148, '水晶腕轮'],
  [14145, '被诅咒的魔刃'],
  [14150, '招魂法袍'],
  [14147, '洞穴护腕'],
  [14151, '圣歌之刃'],
  [273003, '灼热匕首'],
  [273005, '萨特皮披风'],
  [273007, '裂谷行者'],
]);

const dungeonQuests = new Set([5722, 5723, 5724, 5725, 5728, 5761]);

export function ragefireDetails(details) {
  const drops = new Map(details.loot.map(drop => [drop.id, drop]));
  const loot = [...equipment].flatMap(([id, name]) => {
    const drop = drops.get(id);
    return drop ? [{ ...drop, name, quality: '精良', required: 13, level: 18 }] : [];
  });
  const questDrop = drops.get(14540);
  if (questDrop) loot.push(questDrop);
  const quests = details.quests.filter(quest => dungeonQuests.has(quest.id))
    .slice().sort((a, b) => a.level - b.level || a.id - b.id);
  return { ...details, loot, quests };
}
