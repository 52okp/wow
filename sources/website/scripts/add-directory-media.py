"""Join spell, pet and map media to the existing local directory entries."""
import csv
import json
import re
import sys
from pathlib import Path

tables = Path(sys.argv[1])
root = Path("public/data")
library = root / "library"


def read_csv(name, directory=tables):
    with (directory / (name + ".csv")).open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def update(section, decorate):
    path = library / (section + ".json")
    data = read_json(path)
    for row in data["rows"]:
        decorate(row)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(section, len(data["rows"]), "rows")


def set_field(row, key, value):
    if value:
        row[key] = value
    else:
        row.pop(key, None)


spell_icons = {}
for row in read_csv("SpellMisc"):
    file_id = int(row["SpellIconFileDataID"])
    spell_id = int(row["SpellID"])
    if row["DifficultyID"] == "0" and file_id > 0 and file_id not in (134400, 136235):
        spell_icons.setdefault(spell_id, file_id)

pets = {int(row["ID"]): int(row["IconFileID"]) for row in read_csv("CreatureFamily")}
atlas = read_json(root / "atlas.json")
atlas_maps = {row["id"]: row for row in atlas["maps"]}
atlas_by_name = {}
for row in atlas["maps"]:
    if row["id"] < 1463 or row["type"] in (3, 6):
        atlas_by_name.setdefault(row["name"], row["id"])


def add_atlas(row, map_id):
    set_field(row, "atlasMap", map_id)
    set_field(row, "image", f"/images/atlas/{map_id}.webp" if map_id else None)


def add_zone(row):
    map_id = row.get("id")
    if map_id not in atlas_maps:
        map_id = atlas_by_name.get(row["name"])
    add_atlas(row, map_id)


def add_instance(row):
    area_map = atlas_by_name.get(row.get("area"))
    set_field(row, "atlasMap", area_map)
    map_id = row.get("id")
    found = atlas["instances"].get(str(map_id))
    set_field(row, "image", f"/images/atlas/instance-{map_id}.webp" if found else None)


for section in ("spells", "spell-changes"):
    update(section, lambda row: set_field(row, "iconFile", spell_icons.get(row["id"])))
update("pets", lambda row: set_field(row, "iconFile", pets.get(row["id"])))
update("zones", add_zone)
for section in ("dungeons", "raids"):
    update(section, add_instance)

item_icons = read_json(root / "item-icons.json")
if len(sys.argv) > 2:
    item_tables = Path(sys.argv[2])
    appearances = {row["ID"]: int(row["DefaultIconFileDataID"]) for row in read_csv("ItemAppearance", item_tables)}
    variants = sorted(
        read_csv("ItemModifiedAppearance", item_tables),
        key=lambda row: (row["ItemAppearanceModifierID"] != "0", int(row["OrderIndex"])),
    )
    for row in read_csv("Item", item_tables):
        if int(row["IconFileDataID"]):
            item_icons.setdefault(row["ID"], int(row["IconFileDataID"]))
    for row in variants:
        icon = appearances.get(row["ItemAppearanceID"])
        if icon:
            item_icons.setdefault(row["ItemID"], icon)


def add_set_icon(row):
    details = row.get("detail", "").partition("\n")[0]
    part_ids = re.findall(r"#(\d+)", details)
    file_id = next((item_icons[part] for part in part_ids if part in item_icons), None)
    set_field(row, "iconFile", file_id)


update("tier-one", add_set_icon)
