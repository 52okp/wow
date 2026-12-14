import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ragefireDetails } from './ragefire.mjs';
import { recordsFor } from './records.mjs';
import { pageUrl } from './routes.mjs';

export function dungeonUrl(id) {
  return pageUrl('dungeons') + id + '/';
}

export function dungeonLevel(level) {
  if (!level) return '待公布';
  return typeof level === 'number' ? level + '+' : level;
}

export const dungeonRows = JSON.parse(readFileSync(resolve('public/data/library/dungeons.json'), 'utf8')).rows;

const details = JSON.parse(readFileSync(resolve('src/data/dungeon-details.json'), 'utf8'));
const atlas = JSON.parse(readFileSync(resolve('public/data/atlas.json'), 'utf8'));
const mapById = new Map(atlas.maps.map(map => [map.id, map]));

function lookup(kind) {
  return new Map(recordsFor(kind).rows.map(row => [row.id, row]));
}

const itemById = lookup('item');
const npcById = lookup('npc');
const questById = lookup('quest');

export function dungeonDetails(id) {
  const data = details[id];
  const entranceMap = mapById.get(data.entrance?.map);
  const continent = mapById.get(entranceMap?.parent)?.name;
  const territory = ({ 1453: '联盟', 1454: '部落', 1455: '联盟', 1456: '部落', 1457: '联盟', 1458: '部落' })[entranceMap?.id];
  const staff = new Map(data.npcs.map(npc => [npc.id, npc]));
  const encounters = data.bosses.map(boss => {
    const npc = staff.get(boss.npc);
    return { ...npc, ...boss, id: boss.npc, local: npcById.has(boss.npc) };
  });
  const bossIds = new Set(encounters.map(boss => boss.id));
  const inhabitants = data.npcs.filter(npc => !bossIds.has(npc.id))
    .map(npc => ({ ...npc, local: npcById.has(npc.id), boss: false }));
  const loot = data.loot.map(drop => ({ ...drop, ...itemById.get(drop.id), local: itemById.has(drop.id) }));
  const result = { ...data, entranceMap, continent, territory, encounters, inhabitants, loot, quests: data.quests.map(id => questById.get(id)).filter(Boolean) };
  return id === 389 ? ragefireDetails(result) : result;
}

export function dungeonTotals(id) {
  const { encounters, loot, quests } = dungeonDetails(id);
  return { bosses: encounters.length, loot: loot.length, quests: quests.length };
}
