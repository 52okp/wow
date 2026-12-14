"""Join quest guidance, actors and map positions from site and public game data.

Usage: python scripts/build-quest-guides.py <source-dir> <quest-export-dir> <localization-dir> <client-dir>
The source directory contains QuestieDB Forever Lua and the optional EG Link JSON exports.
Requires lupa. Only Lua data blocks are loaded in an empty environment.
"""
import csv
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

from lupa import LuaRuntime

sources, exports, locale, client = (Path(arg) for arg in sys.argv[1:5])
public = Path("public/data")
runtime = LuaRuntime(register_eval=False, register_builtins=False)
table_from_lua = runtime.eval("function(text) return assert(load(text, 'data', 't', {}))() end")


def json_read(path, default=None):
    if default is not None and not path.is_file():
        return default
    return json.loads(path.read_text(encoding="utf-8-sig"))


def lua_tables(path):
    text = path.read_text(encoding="utf-8-sig")
    return [table_from_lua(block) for block in re.findall(r"\[\[(return\s*\{[\s\S]*?)\]\]", text)]


def values(table):
    if table is None:
        return []
    return [value for key, value in sorted(table.items()) if isinstance(key, int)]


def library(name):
    return json_read(public / "library" / (name + ".json"))


def first_table(path):
    return lua_tables(path)[0]


def index(rows):
    return {entry["id"]: entry for entry in rows}


def area_rows():
    with (client / "AreaTable.csv").open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def display_text(value):
    if not value:
        return ""
    return re.sub(r"\$[NnCcRr]", "旅行者", re.sub(r"(?:\$[Bb])+", "\n\n", value)).strip()


def has_chinese(value):
    return bool(re.search(r"[\u3400-\u9fff]", value or ""))


base_quests = index(library("quests")["rows"])
raw = index(json_read(exports / "quests.json")["data"])
site_npcs = index(library("npcs")["rows"])
site_items = index(library("items")["rows"])
site_maps = index(json_read(public / "atlas.json")["maps"])
areas = {int(row["ID"]): row["AreaName_lang"] for row in area_rows() if row["AreaName_lang"]}
dungeons = index(library("dungeons")["rows"])
dungeon_data = json_read(Path("src/data/dungeon-details.json"))
dungeon_by_area = {row["areaId"]: id for id, row in ((int(k), v) for k, v in dungeon_data.items()) if row["areaId"]}
dungeon_npc_names = {
    boss["npc"]: boss["name"] for row in dungeon_data.values() for boss in row["bosses"] if boss.get("npc")
}
# This localized name is used by the in-game objective for quest 96391.
dungeon_npc_names[264936] = "大地先知法森"

quest_db = first_table(sources / "quest.lua")
npc_db = first_table(sources / "npc.lua")
object_db = first_table(sources / "object.lua")
item_db = first_table(sources / "items.lua")
quest_cn = first_table(exports / "Forever.lua")
npc_cn = first_table(locale / "npc-forever.lua")
object_cn = first_table(sources / "objects-cn.lua")
item_cn = first_table(locale / "items-forever.lua")

override, mapping = lua_tables(sources / "areas.lua")
area_maps = dict(mapping.items())
area_maps.update(override.items())
localized_maps = {entry["name"]: entry for entry in site_maps.values() if entry["parent"]}

eg_quests = json_read(sources / "eg-quests.json", {}).get("quests", {})
eg_positions = defaultdict(list)
eg_objectives = defaultdict(list)
for prefix in ("eg", "eg-new"):
    visits = json_read(sources / f"{prefix}-npc.json", {})
    for field, kind in [("npcs", "npc"), ("objects", "object")]:
        for key, row in visits.get(field, {}).items():
            entity = key.rsplit(":", 1)[-1]
            if entity.isdecimal():
                eg_positions[kind, int(entity)].extend(row.get("positions", []))
    locations = json_read(sources / f"{prefix}-objectives.json", {}).get("quests", {})
    for quest_id, steps in locations.items():
        for step in steps.values():
            eg_objectives[int(quest_id)].extend(step.get("positions", []))
    # Creature positions are used only for quest targets, not for contact NPCs.
creature_file = locale / "creatures-full.json"
observed_creatures = json_read(creature_file, {}).get("creatures", {})

role_cells = {"npc": 1, "object": 2, "item": 3}
kind_labels = {"npc": "角色", "object": "物件", "item": "物品"}


def entity_name(kind, entity, fallback_collection=""):
    if kind == "npc":
        zh = npc_cn[entity]
        record = site_npcs.get(entity, {})
        return (zh and zh[1]) or dungeon_npc_names.get(entity) or record.get("name") or fallback_collection or (npc_db[entity] and npc_db[entity][1])
    if kind == "object":
        return object_cn[entity] or fallback_collection or (object_db[entity] and object_db[entity][1])
    if kind == "item":
        return site_items.get(entity, {}).get("name") or item_cn[entity] or fallback_collection or (item_db[entity] and item_db[entity][1])
    return fallback_collection


def location_records(kind, entity, role):
    if kind == "item":
        return [], ""
    entry = npc_db[entity] if kind == "npc" else object_db[entity]
    default_area = entry and entry[9 if kind == "npc" else 5]
    spawns = entry and entry[7 if kind == "npc" else 4]
    points = []
    for area, coords in spawns.items() if spawns is not None else []:
        map_id = area_maps.get(area)
        if map_id not in site_maps:
            continue
        for coord in values(coords):
            x, y = coord[1], coord[2]
            if valid(x, y):
                points.append((map_id, x, y))
    if not points:
        observations = eg_positions[kind, entity]
        if kind == "npc" and role == "goal" and not observations:
            observations = observed_creatures.get(str(entity), {}).get("positions", [])
        points = map_observations(observations)
    name = areas.get(default_area, "")
    if not name and points:
        name = site_maps[points[0][0]]["name"]
    return points, name


def valid(x, y):
    return (isinstance(x, (int, float)) and isinstance(y, (int, float))
            and math.isfinite(x) and math.isfinite(y) and 0 <= x <= 100 and 0 <= y <= 100
            and (x != 0 or y != 0))


def map_observations(positions):
    result = []
    for row in positions:
        key = row.get("uiMap")
        x, y = row.get("mapX"), row.get("mapY")
        if key in site_maps and valid(x, y) and x <= 1 and y <= 1:
            result.append((key, x * 100, y * 100))
    return result


def spread(points, maximum):
    kept = []
    for map_id, x, y in points:
        if len(kept) >= maximum:
            break
        if any(key == map_id and (px - x) ** 2 + (py - y) ** 2 < 7 for key, px, py in kept):
            continue
        kept.append((map_id, round(x, 2), round(y, 2)))
    return kept


def parse_ids(value):
    return [int(x) for x in re.findall(r"\d+", str(value or "")) if int(x)]


def contact(kind, entity, fallback="", role="start", fallback_area=""):
    name = entity_name(kind, entity, fallback)
    name = name or f"{kind_labels[kind]} #{entity}"
    coords, known_area = location_records(kind, entity, role)
    return {"id": entity, "kind": kind, "name": name, "area": known_area or fallback_area}, spread(coords, 4)


def from_quest_database(quest, field):
    data = quest and quest[field]
    return [(kind, id) for kind, slot in role_cells.items() for id in values(data and data[slot]) if isinstance(id, int) and id > 0]


def contacts(quest, meta, field):
    role = "start" if field == 2 else "end"
    key = "giver" if field == 2 else "ender"
    rows = from_quest_database(quest, field)
    entity = meta.get(key + "_id", 0)
    # The structured database identifies objects separately, while the export's giver_id can be either kind.
    if entity and not rows:
        kind = "npc" if npc_db[entity] is not None or object_db[entity] is None else "object"
        rows = [(kind, entity)]
    if not rows and field == 2 and meta.get("start_item"):
        rows = [("item", meta["start_item"])]
    fallback = meta.get("giver" if field == 2 else "end_at", "")
    output = []
    for kind, id in rows[:6]:
        actor, positions = contact(kind, id, fallback if id == entity and field == 2 else "", role)
        output.append((actor, positions))
    return output


def objective_refs(server, quest, observed, instance):
    targets = []
    type_map = {
        "monster": ("npc", "击败"),
        "item": ("item", "取得"),
        "object": ("object", "调查"),
        "gameobject": ("object", "调查"),
        "talkto": ("npc", "对话"),
    }
    for goal in server.get("objectives", []):
        mode = type_map.get(goal.get("type"))
        if not mode or not isinstance(goal.get("objectId"), int) or goal["objectId"] <= 0:
            continue
        kind, action = mode
        targets.append((kind, goal["objectId"], action, goal.get("amount") or 0))
    if not targets:
        objectives = quest and quest[10]
        for slot, kind, action in [(1, "npc", ""), (2, "object", "调查"), (3, "item", "取得")]:
            for entry in values(objectives and objectives[slot])[:8]:
                if isinstance(entry[1], int) and entry[1] > 0:
                    targets.append((kind, entry[1], action, 0))

    found = []
    seen = set()
    for kind, entity, action, amount in targets[:10]:
        if (kind, entity) in seen:
            continue
        seen.add((kind, entity))
        item, direct = contact(kind, entity, role="goal")
        if not direct and kind == "item" and item_db[entity] and not instance:
            item_info = item_db[entity]
            candidate = []
            for slot, ref in [(2, "npc"), (3, "object")]:
                for target in values(item_info[slot])[:5]:
                    coords, _ = location_records(ref, target, "goal")
                    candidate.extend(coords)
            direct = [pos for pos in candidate if not observed or any(map_id == pos[0] for map_id, _, _ in observed)]
        if observed:
            direct = [pos for pos in direct if any(m == pos[0] for m, _, _ in observed)]
        item["action"] = action
        if amount:
            item["amount"] = amount
        found.append((item, spread(direct, 3)))
    return found


def dungeon_starts():
    # ATT's top-level coord in a single-giver quest group describes its starting location.
    tokens = {
        "ALTERAC_MOUNTAINS": 1416, "ARATHI_HIGHLANDS": 1417, "ASHENVALE": 1440, "AZSHARA": 1447,
        "BADLANDS": 1418, "BURNING_STEPPES": 1428, "DESOLACE": 1443, "DUN_MOROGH": 1426,
        "DUSTWALLOW_MARSH": 1445, "EASTERN_PLAGUELANDS": 1423, "ELWYNN_FOREST": 1429,
        "FERALAS": 1444, "IRONFORGE": 1455, "LOCH_MODAN": 1432, "MULGORE": 1412,
        "ORGRIMMAR": 1454, "REDRIDGE_MOUNTAINS": 1433, "RIVERGLADES": 2548, "SEARING_GORGE": 1427,
        "SILVERPINE_FOREST": 1421, "STORMWIND_CITY": 1453, "STRANGLETHORN_VALE": 1434,
        "SWAMP_OF_SORROWS": 1435, "TANARIS": 1446, "THE_BARRENS": 1413, "THUNDER_BLUFF": 1456,
        "TIRISFAL_GLADES": 1420, "UNDERCITY": 1458, "UN_GORO_CRATER": 1449, "UNGORO_CRATER": 1449,
        "WESTERN_PLAGUELANDS": 1422, "WESTFALL": 1436, "WETLANDS": 1437, "WINTERSPRING": 1452,
    }
    starts = {}
    for dungeon_id in dungeons:
        path = locale / f"{dungeon_id}.lua"
        if not path.is_file():
            continue
        current, indent, actor, position = None, "", None, None
        for line in path.read_text(encoding="utf-8-sig").splitlines() + [""]:
            row = re.match(r"^([\t ]*)q\((\d+),\s*\{", line)
            if current and (row or not line.startswith(indent + "\t")):
                if actor and position:
                    starts.setdefault(current, (actor, position))
                current, actor, position = None, None, None
            if row:
                indent, current = row[1], int(row[2])
                continue
            if current and line.startswith(indent + "\t") and not line.startswith(indent + "\t\t"):
                field = line[len(indent) + 1:]
                giver = re.match(r"qg\s*=\s*(\d+)\b", field)
                coord = re.match(r"coord\s*=\s*\{\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*MAP\.(\w+)", field)
                if giver:
                    actor = int(giver[1])
                if coord and tokens.get(coord[3]) in site_maps:
                    x, y = float(coord[1]), float(coord[2])
                    if valid(x, y) and (x, y) != (50, 50):
                        position = (tokens[coord[3]], x, y)
    return starts


curated_starts = dungeon_starts()


def make_guide(entry):
    id = entry["id"]
    lookup = quest_db[id]
    meta = raw.get(id, {})
    eg = eg_quests.get(str(id), {})
    cn = quest_cn[id]
    cn_objectives = [display_text(line) for line in values(cn and cn[2]) if has_chinese(line)]
    reviewed_objectives = {
        96393: "前往旧铁炉堡下方的领主大厅，击败杜根·挽锤并取得任务物品。",
        96395: "在领主大厅击败法德林·安威玛尔，然后返回接取任务处交付。",
    }
    exact_chinese = " ".join(dict.fromkeys(cn_objectives)) or reviewed_objectives.get(id, "")
    en_goal = display_text(eg.get("objectivesText")) or " ".join(display_text(x) for x in values(lookup and lookup[8]))
    legacy_zone = eg.get("zoneAreaId") or meta.get("zone_id") or (lookup and lookup[17])
    instance = meta.get("instance_map") or dungeon_by_area.get(legacy_zone)
    dungeon = dungeons.get(instance)
    area_name = entry.get("area") or (dungeon and dungeon["name"]) or areas.get(legacy_zone) or ""
    observed = spread(map_observations(eg_objectives[id]), 7)
    starts = contacts(lookup, meta, 2)
    supplemental = curated_starts.get(id)
    if supplemental:
        entity, point = supplemental
        if not starts:
            actor, _ = contact("npc", entity, role="start", fallback_area=site_maps[point[0]]["name"])
            starts.append((actor, [point]))
        else:
            for actor, positions in starts:
                if actor["kind"] == "npc" and actor["id"] == entity and not positions:
                    actor["area"] = actor["area"] or site_maps[point[0]]["name"]
                    positions.append(point)
    ends = contacts(lookup, meta, 3)
    if id == 96395 and not ends and starts and starts[0][0]["id"] == 265002:
        actor, positions = starts[0]
        actor["area"] = actor["area"] or "领主大厅"
        ends.append((actor.copy(), list(positions)))
    targets = objective_refs(eg, lookup, observed, instance)
    pins = []
    for section, actors in [("start", starts), ("goal", targets), ("end", ends)]:
        for actor, points in actors:
            pins.extend([map_id, x, y, section, actor["name"]] for map_id, x, y in points)
    if observed:
        pins.extend([map_id, x, y, "goal", "目标记录点"] for map_id, x, y in observed)
    entrance = dungeon_data.get(str(instance), {}).get("entrance") if dungeon else None
    if entrance and valid(entrance.get("x"), entrance.get("y")) and entrance.get("map") in site_maps:
        pins.append([entrance["map"], entrance["x"], entrance["y"], "entrance", dungeon["name"] + "入口"])
    map_ids = list(dict.fromkeys(pin[0] for pin in pins))
    if not map_ids:
        region = localized_maps.get(area_name)
        id_guess = (region and region["id"]) or (entrance and entrance["map"]) or area_maps.get(legacy_zone)
        if id_guess in site_maps:
            map_ids.append(id_guess)

    parents = parse_ids(meta.get("previous")) or values(lookup and lookup[13])
    next_ids = parse_ids(meta.get("next")) or parse_ids(eg.get("nextQuestId")) or parse_ids(lookup and lookup[22])
    guide = {
        "start": [actor for actor, _ in starts],
        "end": [actor for actor, _ in ends],
        "targets": [actor for actor, _ in targets],
        "goal": exact_chinese,
        "goalEn": en_goal if not exact_chinese else "",
        "storyEn": "" if exact_chinese or en_goal else display_text(meta.get("description") or eg.get("description")),
        "previous": [ref for ref in parents if ref in base_quests and ref != id],
        "next": [ref for ref in next_ids if ref in base_quests and ref != id],
        "pins": list(dict.fromkeys(tuple(pin) for pin in pins)),
        "maps": map_ids,
        "area": area_name,
        "instance": dungeon["id"] if dungeon else None,
        "money": meta.get("money", 0),
        "reputation": meta.get("reputation", ""),
    }
    return {key: value for key, value in guide.items() if value}


path = Path("src/data/quest-guides.json")
old = json_read(path, {})
result = {id: make_guide(entry) for id, entry in base_quests.items()}
for id, entry in result.items():
    previous = old.get(str(id), {})
    for english, translation in [("goalEn", "goalDraft"), ("storyEn", "storyDraft")]:
        if entry.get(english) and entry[english] == previous.get(english) and previous.get(translation):
            entry[translation] = previous[translation]
path.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(json.dumps({"total": len(result), **{key: sum(bool(row.get(key)) for row in result.values())
    for key in ("goal", "goalEn", "storyEn", "start", "end", "pins", "maps", "targets")}}))
