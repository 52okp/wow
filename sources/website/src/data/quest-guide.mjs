import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { recordsFor } from './records.mjs';

const read = path => JSON.parse(readFileSync(resolve(path), 'utf8'));
const dataset = read('src/data/quest-guides.json');
const atlas = new Map(read('public/data/atlas.json').maps.map(map => [map.id, map]));
const names = new Map(recordsFor('quest').rows.map(quest => [quest.id, quest.name]));
const localNpcs = new Set(recordsFor('npc').rows.map(npc => npc.id));
const localItems = new Set(recordsFor('item').rows.map(item => item.id));

const roleNames = { start: '接取', goal: '任务目标', end: '交付', entrance: '副本入口' };
export const missionMarkers = [
  ['start', '接', '接取'], ['goal', '标', '任务目标'], ['end', '交', '交付'], ['entrance', '入', '副本入口'],
];
const marks = Object.fromEntries(missionMarkers.map(([role, symbol]) => [role, symbol]));
const reputationNames = new Map(read('public/data/library/reputation.json').rows.flatMap(row => {
  const english = /(?:^| · )英文 ([^·]+?)(?: · |$)/.exec(row.detail ?? '')?.[1];
  return english ? [[english.trim(), row.name]] : [];
}));

export function questLocation(pin) {
  return pin.x.toFixed(2) + ', ' + pin.y.toFixed(2);
}

export function isQuestRecord(actor) {
  return actor.kind === 'npc' ? localNpcs.has(actor.id) : actor.kind === 'item' && localItems.has(actor.id);
}

export function reputationDisplay(value) {
  return value?.replace(/([^,，]+?)\s*([+-]\d+)/g,
    (_, name, amount) => (reputationNames.get(name.trim()) ?? name.trim()) + ' ' + amount);
}

export function copperDisplay(amount) {
  return [[10000, '金'], [100, '银'], [1, '铜']].map(([unit, suffix], i) => {
    const previousUnit = [Infinity, 10000, 100][i];
    const part = Math.floor(amount % previousUnit / unit);
    return part ? part + ' ' + suffix : '';
  }).filter(Boolean).join(' ');
}

export function guideFor(quest, routePoints) {
  const guide = dataset[quest.id] ?? {};
  const original = guide.goalEn || guide.storyEn;
  const pinsForQuest = routePoints?.map(point => [point.map, point.x, point.y, point.role, point.label]) ?? guide.pins ?? [];
  const mapsForQuest = routePoints ? [...new Set(routePoints.map(point => point.map))] : guide.maps ?? [];
  function mapFor(id) {
    const map = atlas.get(id);
    if (!map) return null;
    const markers = new Map();
    for (const [mapId, x, y, role, name] of pinsForQuest) {
      if (id !== mapId) continue;
      const key = x + ':' + y;
      const entry = markers.get(key) ?? { x, y, roles: [], names: [], descriptions: [] };
      if (!entry.roles.includes(role)) entry.roles.push(role);
      if (!entry.names.includes(name)) entry.names.push(name);
      entry.descriptions.push(role === 'entrance' ? name : roleNames[role] + ' · ' + name);
      markers.set(key, entry);
    }
    const pins = [...markers.values()].map(pin => ({
      ...pin, key: map.id + '-' + pin.x + '-' + pin.y,
      role: pin.roles[0], mark: pin.roles.includes('start') && pin.roles.includes('end') ? '接交' : marks[pin.roles[0]],
      label: pin.descriptions.join('、'),
    }));
    return { ...map, pins };
  }
  function resolveLinks(ids) {
    return (ids ?? []).flatMap(id => names.has(id) ? [{ id, name: names.get(id) }] : []);
  }

  return {
    ...guide,
    original,
    start: guide.start ?? [],
    end: guide.end ?? [],
    targets: guide.targets ?? [],
    maps: mapsForQuest.map(mapFor).filter(Boolean),
    previous: resolveLinks(guide.previous),
    next: resolveLinks(guide.next),
  };
}

