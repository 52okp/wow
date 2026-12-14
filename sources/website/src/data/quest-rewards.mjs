import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { recordsFor } from './records.mjs';

const supplemental = JSON.parse(readFileSync(resolve('src/data/dungeon-rewards.json'), 'utf8'));
const localItems = new Set(recordsFor('item').rows.map(item => item.id));

export function questRewardRows(quest, catalog) {
  return [['固定奖励', quest.rewardItems], ['可选奖励', quest.rewardChoices]].flatMap(([label, ids]) =>
    ids?.length ? [{ label, items: [...new Set(ids)].map(id => {
      const primary = catalog[id];
      const fallback = supplemental[id];
      return {
        id,
        name: primary?.name ?? fallback?.name ?? '物品 #' + id,
        icon: primary?.icon ?? fallback?.icon,
        quality: fallback?.quality,
        local: localItems.has(id),
      };
    }) }] : []);
}
