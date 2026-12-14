"""Build web maps from the Forever client's Wago table exports and CASC textures."""
import csv
import json
import subprocess
import struct
import time
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

BUILD = "1.60.1.70938"
tables = Path(sys.argv[1])
public = Path("public")
images = public / "images" / "atlas"
cache = tables / "textures"
images.mkdir(parents=True, exist_ok=True)
cache.mkdir(exist_ok=True)


def read(name):
    with (tables / (name + ".csv")).open(encoding="utf-8-sig", newline="") as source:
        return list(csv.DictReader(source))


def library(name):
    return json.loads((public / "data" / "library" / (name + ".json")).read_text(encoding="utf-8"))["rows"]


def index(rows, key):
    return {int(row[key]): row for row in rows}


def group(rows, key):
    grouped = defaultdict(list)
    for row in rows:
        grouped[int(row[key])].append(row)
    return grouped


def save(data, path):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def complete_texture(path):
    try:
        with path.open("rb") as source:
            header = source.read(148)
        if header[:4] == b"BLP2" and len(header) == 148:
            start = struct.unpack_from("<I", header, 20)[0]
            count = struct.unpack_from("<I", header, 84)[0]
            return count > 0 and path.stat().st_size >= start + count
        with Image.open(path) as image:
            image.load()
        return True
    except (OSError, ValueError):
        return False


def download(file_id):
    path = cache / (str(file_id) + ".blp")
    if complete_texture(path):
        return path
    partial = path.with_suffix(".download")
    url = f"https://wago.tools/api/casc/{file_id}?download&version={BUILD}"
    for pause, suffix in ((0, ""), (0.8, "&product=wow_classic_beta"), (2, "&download=1"), (2, "&locale=zhCN")):
        time.sleep(pause)
        result = subprocess.run(
            ["curl.exe" if sys.platform == "win32" else "curl", "-fsSL", "--max-time", "15", "-o", str(partial), url + suffix],
            capture_output=True,
        )
        if result.returncode == 0 and complete_texture(partial):
            partial.replace(path)
            return path
    partial.unlink(missing_ok=True)
    return None


def texture(file_id):
    try:
        with Image.open(cache / (str(file_id) + ".blp")) as texture_image:
            return texture_image.convert("RGBA")
    except (OSError, ValueError):
        return None


def crop_map(tiles, size, stride, offset=(0, 0), base=None):
    layer = Image.new("RGBA", size)
    for tile in tiles:
        image = texture(tile["FileDataID"])
        if image is None:
            if base is None:
                return None
            continue
        x = int(tile["ColIndex"]) * stride[0]
        y = int(tile["RowIndex"]) * stride[1]
        layer.paste(image, (x, y))
    if base is None:
        return layer
    base.alpha_composite(layer, offset)
    return base


maps = index(read("UiMap"), "ID")
map_art = {
    int(row["UiMapID"]): int(row["UiMapArtID"])
    for row in read("UiMapXMapArt") if int(row["PhaseID"]) == 0
}
art = index(read("UiMapArt"), "ID")
dimensions = index([row for row in read("UiMapArtStyleLayer") if row["LayerIndex"] == "0"], "UiMapArtStyleID")
tiles = group([row for row in read("UiMapArtTile") if row["LayerIndex"] == "0"], "UiMapArtID")
overlays = group(read("WorldMapOverlay"), "UiMapArtID")
overlay_tiles = group([row for row in read("WorldMapOverlayTile") if row["LayerIndex"] == "0"], "WorldMapOverlayID")
assignments = group(read("UiMapAssignment"), "UiMapID")
taxi = index(read("TaxiNodes"), "ID")
connections = group(read("TaxiPath"), "FromTaxiNode")
nodes = library("map")
screens = index(read("LoadingScreens"), "ID")
instances = index(read("Map"), "ID")
dungeons = library("dungeons") + library("raids")
screen_ids = {}
for dungeon in dungeons:
    instance = instances.get(dungeon.get("id"), {})
    screen = screens.get(int(instance.get("LoadingScreenID", 0)), {})
    file_id = next((int(screen[k]) for k in ("WideScreen169FileDataID", "WideScreenFileDataID", "MainImageFileDataID", "NarrowScreenFileDataID") if int(screen.get(k, 0))), 0)
    if file_id:
        screen_ids[dungeon["id"]] = file_id


def map_bounds(map_id, x, y, game_map):
    for assignment in assignments.get(map_id, []):
        if int(assignment["MapID"]) != game_map:
            continue
        south, east, north, west = [float(assignment[f"Region_{i}"]) for i in (0, 1, 3, 4)]
        if not (south <= x <= north and east <= y <= west and south < north and east < west):
            continue
        u, v = (west - y) / (west - east), (north - x) / (north - south)
        low_u, low_v, high_u, high_v = [float(assignment[k]) for k in ("UiMin_0", "UiMin_1", "UiMax_0", "UiMax_1")]
        return [round((low_u + u * (high_u - low_u)) * 100, 3), round((low_v + v * (high_v - low_v)) * 100, 3)]
    return None


def build_map(map_id):
    if map_id not in map_art:
        return None
    art_id = map_art[map_id]
    dim = dimensions.get(int(art[art_id]["UiMapArtStyleID"]))
    if not dim or not tiles[art_id]:
        return None
    size = tuple(int(dim[k]) for k in ("LayerWidth", "LayerHeight"))
    stride = tuple(int(dim[k]) for k in ("TileWidth", "TileHeight"))
    canvas = crop_map(tiles[art_id], size, stride)
    if canvas is None:
        return None
    for overlay in overlays[art_id]:
        size = tuple(int(overlay[k]) for k in ("TextureWidth", "TextureHeight"))
        offset = tuple(int(overlay[k]) for k in ("OffsetX", "OffsetY"))
        if min(size) > 0 and 0 <= offset[0] < canvas.width and 0 <= offset[1] < canvas.height:
            crop_map(overlay_tiles[int(overlay["ID"])], size, (256, 256), offset, canvas)
    width, height = canvas.size
    canvas = canvas.convert("RGB")
    canvas.thumbnail((1350, 900))
    canvas.save(images / f"{map_id}.webp", "WEBP", quality=84, method=4)
    row = maps[map_id]
    return {"id": map_id, "name": row["Name_lang"], "parent": int(row["ParentUiMapID"]), "type": int(row["Type"]), "width": width, "height": height}


used_art = set(map_art.values())
base_ids = {int(row["FileDataID"]) for art_id in used_art for row in tiles[art_id]}
overlay_ids = {int(tile["FileDataID"]) for art_id in used_art for overlay in overlays[art_id] for tile in overlay_tiles[int(overlay["ID"])]}
priority = {int(row["FileDataID"]) for mid in (947, 1414, 1415, 1459, 2521) for row in tiles.get(map_art.get(mid), [])}
priority.update(screen_ids.values())
if "--base" in sys.argv:
    overlay_ids = {int(tile["FileDataID"]) for mid in (1414, 1415, 2521) for overlay in overlays.get(map_art.get(mid), []) for tile in overlay_tiles[int(overlay["ID"])]}
ordered = sorted(priority) + sorted(base_ids - priority) + sorted(overlay_ids - priority - base_ids)
print(f"Downloading {len(ordered)} textures", flush=True)
with ThreadPoolExecutor(max_workers=8) as pool:
    results = list(pool.map(download, ordered))
print(f"Available {sum(path is not None for path in results)}/{len(ordered)}", flush=True)


world_maps = [entry for map_id in maps if (entry := build_map(map_id))]
official_ids = {row["id"] for row in nodes}
flight = []
for node in nodes:
    client = taxi.get(node["id"])
    if not client:
        continue
    x, y = float(client["Pos_0"]), float(client["Pos_1"])
    game_map = int(client["ContinentID"])
    pins = {}
    for world_map in world_maps:
        map_id = world_map["id"]
        point = map_bounds(map_id, x, y, game_map)
        if point:
            pins[map_id] = point
    if not pins:
        print("No map for", node["id"], file=sys.stderr)
    flight.append({
        **{key: node[key] for key in ("id", "name", "continent", "faction")},
        "maps": pins,
        "routes": sorted({int(route["ToTaxiNode"]) for route in connections[node["id"]] if int(route["ToTaxiNode"]) in official_ids}),
    })

presentations = {}
for map_id, file_id in screen_ids.items():
    image = texture(file_id)
    if image is None:
        continue
    image = image.convert("RGB")
    image.thumbnail((720, 440))
    image.save(images / f"instance-{map_id}.webp", "WEBP", quality=78, method=4)
    presentations[map_id] = True

save({"build": BUILD, "maps": world_maps, "points": flight, "instances": presentations}, public / "data" / "atlas.json")
print(f"{len(world_maps)} maps, {len(flight)} flight points, {len(presentations)} instance illustrations", flush=True)
