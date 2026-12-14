"""Build the display metadata for rewards on the dungeon task tabs.

Usage: python scripts/build-dungeon-rewards.py <dungeon-client-export-dir> <appearance-export-dir>
The client export directory contains Item-current.csv, ItemSparse.csv, and items-forever.lua.
"""
import csv
import json
import re
import sys
from pathlib import Path

client, appearance = map(Path, sys.argv[1:3])


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def read_table(path):
    with path.open(encoding="utf-8-sig", newline="") as source:
        return list(csv.DictReader(source))


dungeons = read_json("src/data/dungeon-details.json")
library = read_json("public/data/library/quests.json")
quest_ids = {quest for dungeon in dungeons.values() for quest in dungeon["quests"]}
items = {item for quest in library["rows"] if quest["id"] in quest_ids
         for key in ("rewardItems", "rewardChoices") for item in quest.get(key, [])}
base_names = library.get("rewardCatalog", {})
items_by_id = {int(row["ID"]): row for row in read_table(client / "ItemSparse.csv") if int(row["ID"]) in items}
icons = {int(row["ID"]): int(row["IconFileDataID"]) for row in read_table(client / "Item-current.csv") if int(row["ID"]) in items}
default_icons = {int(row["ID"]): int(row["DefaultIconFileDataID"]) for row in read_table(appearance / "ItemAppearance.csv")}
variants = sorted(
    (row for row in read_table(appearance / "ItemModifiedAppearance.csv") if int(row["ItemID"]) in items),
    key=lambda row: (row["ItemAppearanceModifierID"] != "0", int(row["OrderIndex"])),
)
for variant in variants:
    item_id = int(variant["ItemID"])
    icon = default_icons.get(int(variant["ItemAppearanceID"]))
    if icon and not icons.get(item_id):
        icons[item_id] = icon

locales = (client / "items-forever.lua").read_text(encoding="utf-8-sig")
names = {int(id): value.replace('\\"', '"') for id, value in re.findall(r'^\[(\d+)\]\s*=\s*"((?:\\.|[^"\\])*)"', locales, re.M)}
names.setdefault(270003, "要塞护腕")
qualities = ("粗糙", "普通", "优秀", "精良", "史诗", "传说")
known_uncommon = {15449, 15450, 15451, 15452, 15453, 270003}
supplemental = {}
for id in sorted(items):
    row = items_by_id.get(id, {})
    level = int(row.get("OverallQualityID", "-1"))
    quality = qualities[level] if 0 <= level < len(qualities) else "优秀" if id in known_uncommon else None
    name = row.get("Display_lang") or names.get(id)
    data = {"name": name, "icon": icons.get(id), "quality": quality}
    entry = {key: value for key, value in data.items() if value and not base_names.get(str(id), {}).get(key)}
    if entry:
        supplemental[id] = entry

path = Path("src/data/dungeon-rewards.json")
path.write_text(json.dumps(supplemental, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
covered = sum(bool(base_names.get(str(id), {}).get("icon") or supplemental.get(id, {}).get("icon")) for id in items)
print(f"{covered} reward icons for {len(items)} distinct dungeon quest rewards.")
