"""Join local dungeon, quest, NPC and item IDs with client and community exports."""
import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

source = Path(sys.argv[1])
quest_export = Path(sys.argv[2])
data = Path("public/data")

def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))

def library(table):
    return read(data / "library" / (table + ".json"))["rows"]

def client(table):
    with (source / (table + ".csv")).open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))

def index(rows, key="id"):
    return {int(row[key]): row for row in rows}

def cleaned(name):
    return re.sub(r"[^\w]", "", name).casefold()

plugin_names = {}
for filename in ["npc-classic.lua", "npc-forever.lua"]:
    path = source / filename
    if path.exists():
        for match in re.finditer(r'^\[(\d+)\]\s*=\s*\{"((?:\\.|[^"\\])*)"', path.read_text(encoding="utf-8-sig"), re.M):
            plugin_names[int(match[1])] = match[2].replace('\\"', '"')

item_names = {}
item_lookup = source / "items-forever.lua"
if item_lookup.exists():
    for match in re.finditer(r'^\[(\d+)\]\s*=\s*"([^"]+)"', item_lookup.read_text(encoding="utf-8-sig"), re.M):
        item_names[int(match[1])] = match[2]
item_names.update({272996: "穴居人节杖", 272998: "骨质指虎", 272999: "野蛮十字弓"})

creature_names = {int(row["ID"]): row["Name_lang"] for row in client("Creature") if row["Name_lang"]}
npcs = index(library("npcs"))
items = index(library("items"))
supplemental = index(client("ItemSparse"), "ID")
item_records = index(client("Item-current"), "ID")
qualities = ("粗糙", "普通", "优秀", "精良", "史诗", "传说")
slots = {1:"头部", 2:"颈部", 3:"肩部", 4:"衬衣", 5:"胸部", 6:"腰部", 7:"腿部", 8:"脚部", 9:"手腕", 10:"手部", 11:"手指", 12:"饰品", 13:"单手", 14:"副手", 15:"远程", 16:"背部", 17:"双手", 19:"战袍", 20:"胸部", 21:"主手", 22:"副手", 23:"副手", 25:"投掷", 26:"远程", 28:"圣物"}
quests = index(library("quests"))
world_maps = index(read(data / "atlas.json")["maps"])
zones = {entry["name"]: entry["id"] for entry in world_maps.values()}
area_rows = client("AreaTable")
area_maps = defaultdict(set)
for row in area_rows:
    area_maps[row["AreaName_lang"]].add(int(row["ContinentID"]))
encounters = defaultdict(list)
for row in sorted(client("DungeonEncounter"), key=lambda row: int(row["OrderIndex"])):
    encounters[int(row["MapID"])].append(row)

quest_links = defaultdict(set)
for row in read(quest_export)["data"]:
    if row.get("instance_map") and row["id"] in quests:
        quest_links[int(row["instance_map"])].add(row["id"])

observed = defaultdict(dict)
observations = read(source / "creatures-full.json")
for entity, entry in observations["creatures"].items():
    for map_id in {loc["instance"] for loc in entry.get("positions", []) if loc.get("instance")}:
        observed[map_id][int(entity)] = entry

atlas_tokens = {
    "ALTERAC_MOUNTAINS":1416, "ARATHI_HIGHLANDS":1417, "ASHENVALE":1440, "AZSHARA":1447,
    "BADLANDS":1418, "BURNING_STEPPES":1428, "DESOLACE":1443, "DUN_MOROGH":1426,
    "DUSTWALLOW_MARSH":1445, "EASTERN_PLAGUELANDS":1423, "FERALAS":1444, "IRONFORGE":1455,
    "ORGRIMMAR":1454, "RIVERGLADES":2548, "SEARING_GORGE":1427, "SILVERPINE_FOREST":1421,
    "STORMWIND_CITY":1453, "STRANGLETHORN_VALE":1434, "SWAMP_OF_SORROWS":1435, "TANARIS":1446,
    "THE_BARRENS":1413, "TIRISFAL_GLADES":1420, "UNGORO_CRATER":1449, "UN_GORO_CRATER":1449,
    "WESTERN_PLAGUELANDS":1422, "WESTFALL":1436, "WETLANDS":1437,
}
rank_names = {"normal": "普通", "elite": "精英", "rare": "稀有", "rareelite": "稀有精英", "worldboss": "首领"}

def npc_name(entity, fallback=""):
    return creature_names.get(entity) or plugin_names.get(entity) or npcs.get(entity, {}).get("name") or fallback

def resolve_entrance(text, dungeon):
    # Only top-level coordinates before the sections describe the dungeon entrance.
    header = re.split(r"(?m)^[\t ]+groups\s*=", text[text.index("instanceroot"):], maxsplit=1)[0]
    entry = []
    for x, y, token in re.findall(r"\{\s*(\d+\.?\d*)\s*,\s*(\d+\.?\d*)\s*,\s*MAP\.(\w+)\s*\}", header):
        map_id = atlas_tokens.get(token)
        x, y = float(x), float(y)
        if map_id in world_maps and 0 <= x <= 100 and 0 <= y <= 100 and (x, y) != (50, 50):
            entry.append({"map": map_id, "x": x, "y": y})
    region = dungeon.get("atlasMap") or zones.get(dungeon["area"])
    matching = next((pin for pin in entry if pin["map"] == region), None)
    if matching:
        return matching
    if dungeon["id"] == 3065:
        return {"map": 1455}
    if dungeon["id"] in (229, 230):
        return {"map": 1428}
    return {"map": region} if region else (entry[0] if entry else None)

def build(dungeon):
    dungeon_id = dungeon["id"]
    raw = (source / (str(dungeon_id) + ".lua")).read_text(encoding="utf-8-sig")
    area_id = next((int(row["ID"]) for row in area_rows
        if int(row["ContinentID"]) == dungeon_id and row["ParentAreaID"] == "0" and row["AreaName_lang"] == dungeon["name"]), None)
    area_tag = re.search(r"(?m)^[\t ]+zoneTextAreaID\s*=\s*(\d+)", raw)
    first_area = next((int(row["ID"]) for row in area_rows
        if int(row["ContinentID"]) == dungeon_id and row["ParentAreaID"] == "0"), None)
    area_id = area_id or (int(area_tag[1]) if area_tag else first_area)
    boss_rows = {int(row["ID"]): {"name": row["Name_lang"], "icon": int(row["SpellIconFileID"])}
        for row in encounters[dungeon_id] if row["Name_lang"]}
    boss_ids = {}
    known_npcs = set(observed[dungeon_id])
    instance_labels = {name for name, map_ids in area_maps.items() if name and map_ids == {dungeon_id}}
    known_npcs.update(entity for entity, npc in npcs.items() if npc.get("area") in instance_labels and npc.get("area") != dungeon["area"])
    stack = []
    drops = {}
    source_names = {}
    source_actors = {}
    quest_ids = quest_links[dungeon_id].copy()

    for line in raw.splitlines():
        stripped = line.lstrip()
        if not stripped or stripped.startswith("--"):
            continue
        indent = len(line) - len(stripped)
        while stack and stack[-1]["indent"] >= indent:
            stack.pop()

        node = re.match(r"(n|e|o|q)\(([\w]+),?\s*", stripped)
        if node:
            form, identifier = node.groups()
            if form == "q" and identifier.isdigit():
                quest_ids.add(int(identifier))
            if form in ("n", "e", "o"):
                description = stripped.partition("--")[2].strip().split(" <", 1)[0]
                if identifier.isdigit() and form == "n":
                    entity = int(identifier)
                    known_npcs.add(entity)
                    description = npc_name(entity, description)
                    for encounter_id, boss in boss_rows.items():
                        if cleaned(boss["name"]) == cleaned(description):
                            boss_ids[encounter_id] = entity
                elif identifier.isdigit() and form == "e" and int(identifier) in boss_rows:
                    description = boss_rows[int(identifier)]["name"]
                if description:
                    source_names[form + identifier] = description
            stack.append({"indent": indent, "form": form, "id": identifier})
            continue

        parent = next((entry for entry in reversed(stack) if entry["form"] in ("n", "e", "o")), None)
        creature = re.match(r"creatureID\s*=\s*(\d+)", stripped)
        if creature and parent and parent["form"] == "e" and parent["id"].isdigit():
            entity = int(creature[1])
            encounter = int(parent["id"])
            source_actors["e" + parent["id"]] = entity
            known_npcs.add(entity)
            if encounter in boss_rows:
                boss_ids[encounter] = entity

        if any(entry["form"] == "q" or entry["id"] in ("QUESTS", "QUEST_REWARDS", "ACHIEVEMENTS") for entry in stack):
            continue
        item = re.match(r"i\((\d+)[,\)]", stripped)
        if item and parent:
            key = parent["form"] + parent["id"]
            if not (parent["id"].isdigit() or parent["id"] == "ZONE_DROPS"):
                continue
            item_id = int(item[1])
            if item_id not in items and not stripped.partition("--")[2].strip():
                continue
            label = stripped.partition("--")[2].strip().split(" (", 1)[0]
            entry = drops.setdefault(item_id, {"id": item_id, "sources": []})
            if item_id not in items and label:
                entry["name"] = label
            if key not in entry["sources"]:
                entry["sources"].append(key)

    # Exact translated names give another ID join for bosses listed without a creature field.
    npc_by_name = {cleaned(npc_name(entity)): entity for entity in sorted(known_npcs) if npc_name(entity)}
    for encounter, boss in boss_rows.items():
        entity = boss_ids.get(encounter) or npc_by_name.get(cleaned(boss["name"]))
        if entity:
            boss["npc"] = entity
            known_npcs.add(entity)

    npc_values = []
    exp = observed[dungeon_id]
    boss_entities = {boss["npc"] for boss in boss_rows.values() if "npc" in boss}
    for entity in sorted(known_npcs):
        mob = exp.get(entity, {})
        old = npcs.get(entity, {})
        name = npc_name(entity, mob.get("name") or source_names.get("n" + str(entity), ""))
        if not name:
            continue
        levels = sorted(int(level) for level in mob.get("levels", {}))
        level = str(levels[0]) if levels and levels[0] == levels[-1] else f"{levels[0]}–{levels[-1]}" if levels else old.get("level")
        ranks = [rank_names.get(rank) for rank in mob.get("classifications", [])]
        npc_values.append({"id": entity, "name": name, "level": level,
           "rank": next((rank for rank in ranks if rank), old.get("rank", "")), "boss": entity in boss_entities})

    expected = dungeon["detail"].removeprefix("首领 ").split(" · 英文 ", 1)[0].split("、")
    ordered_bosses = []
    for name in expected:
        matches = [boss for boss in boss_rows.values() if boss["name"] == name]
        chosen = next((boss for boss in matches if boss.get("npc")), matches[0] if matches else {"name": name})
        ordered_bosses.append(chosen)

    for entry in drops.values():
        item_id = entry["id"]
        if item_id not in items:
            row = supplemental.get(item_id)
            if row:
                entry["name"] = row["Display_lang"] or entry.get("name")
                entry["level"] = int(row["ItemLevel"])
                entry["required"] = int(row["RequiredLevel"])
                entry["slot"] = slots.get(int(row["InventoryType"]))
                quality = int(row["OverallQualityID"])
                entry["quality"] = qualities[quality] if 0 <= quality < len(qualities) else None
            entry["name"] = item_names.get(item_id) or entry.get("name")
            icon = item_records.get(item_id, {}).get("IconFileDataID")
            entry["icon"] = int(icon) if icon and int(icon) else None
        if not (entry.get("slot") or items.get(item_id, {}).get("slot")):
            inventory = item_records.get(item_id, {}).get("InventoryType", "0")
            entry["slot"] = slots.get(int(inventory))
        entry["sources"] = [{
            "id": key,
            "name": source_names.get(key) or ("副本内掉落" if key == "nZONE_DROPS" else "副本内其他来源"),
            **({"npc": source_actors[key]} if key in source_actors else {}),
        } for key in entry["sources"]]
    return {"areaId": area_id, "entrance": resolve_entrance(raw, dungeon),
            "bosses": ordered_bosses, "npcs": npc_values,
            "quests": sorted(quest for quest in quest_ids if quest in quests),
            "loot": sorted(drops.values(), key=lambda row: row["id"])}

output = {str(row["id"]): build(row) for row in library("dungeons")}
Path("src/data/dungeon-details.json").write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(json.dumps({key: [len(row[n]) for n in ("bosses","npcs","quests","loot")] for key, row in output.items()}, ensure_ascii=False))
