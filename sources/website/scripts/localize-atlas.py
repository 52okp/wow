"""Generate simplified Chinese atlas artwork at the original pixel dimensions.

Usage: python scripts/localize-atlas.py <original-map-directory> <output-directory> <Chinese-font>
Requires Pillow and OpenCV. Unmodified client maps can be built with build-atlas.py.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont


def rect_union(rectangles):
    return (
        min(rect[0] for rect in rectangles), min(rect[1] for rect in rectangles),
        max(rect[2] for rect in rectangles), max(rect[3] for rect in rectangles),
    )


def draw_title(image, draw, name, positions, font_path):
    width, height = image.size
    font = ImageFont.truetype(str(font_path), max(17, round(width * .026)))
    use_medium_weight(font)
    left, top, right, bottom = draw.textbbox((0, 0), name, font=font, anchor="lt")
    box_width, box_height = right - left + 32, bottom - top + 20
    gap = max(15, round(width * .027))
    choices = [(gap, gap), (width - gap - box_width, gap),
               (gap, height - gap - box_height), (width - gap - box_width, height - gap - box_height)]
    for x, y in choices:
        title = (x, y, x + box_width, y + box_height)
        if any(x < r + 8 and x + box_width > l - 8 and y < b + 8 and y + box_height > t - 8 for l, t, r, b in positions):
            continue
        draw.rounded_rectangle(title, radius=6, fill=(65, 44, 24), outline=(195, 155, 83), width=1)
        draw.text((x + box_width / 2, y + box_height / 2), name, font=font, anchor="mm", fill=(252, 227, 168))
        return


def use_medium_weight(font):
    try:
        font.set_variation_by_name("SemiBold")
    except OSError:
        pass


def localize(source, target, data, font_path):
    original = Image.open(source).convert("RGB")
    width, height = original.size
    if list(original.size) != data["size"]:
        raise ValueError(f"Atlas artwork size changed: {source.name}")

    rgb = np.asarray(original)
    gray = cv2.bilateralFilter(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY), 5, 18, 5)
    structure = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    raised = cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, structure)
    recessed = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, structure)
    engravings = np.uint8((raised >= 19) | (recessed >= 19)) * 255
    engravings = cv2.dilate(engravings, np.ones((3, 3), np.uint8))
    mask = np.zeros((height, width), dtype=np.uint8)
    positions = []
    for item in data["labels"]:
        for left, top, right, bottom in item["rects"]:
            # Include the fine engraved outline around the English glyphs.
            margin = 4 if bottom - top >= 18 else 3
            span = (slice(max(0, top - margin), min(height, bottom + margin)),
                    slice(max(0, left - margin), min(width, right + margin)))
            mask[span] = np.maximum(mask[span], engravings[span])
        positions.append(rect_union(item["rects"]))

    pixels = cv2.inpaint(rgb, mask, 3, cv2.INPAINT_TELEA) if mask.any() else rgb
    image = Image.fromarray(pixels).copy()
    draw = ImageDraw.Draw(image)
    for item, (left, top, right, bottom) in zip(data["labels"], positions):
        label = item["label"]
        if not label:
            continue
        letter_height = max(box[3] - box[1] for box in item["rects"])
        font_size = max(14, min(36, round(letter_height * 1.22)))
        font = ImageFont.truetype(str(font_path), font_size)
        use_medium_weight(font)
        x, y = item.get("at", ((left + right) / 2, (top + bottom) / 2))
        half = draw.textlength(label, font=font) / 2
        x = max(half + 8, min(x, width - half - 8))
        y = max(font_size / 2 + 8, min(y, height - font_size / 2 - 8))
        draw.text((x + 1, y + 1), label, font=font, anchor="mm", fill=(83, 52, 22), stroke_width=2, stroke_fill=(95, 62, 30))
        draw.text((x, y), label, font=font, anchor="mm", fill=(49, 33, 20), stroke_width=1, stroke_fill=(237, 203, 133))

    if data["title"]:
        draw_title(image, draw, data["name"], positions, font_path)

    image.save(target, "WEBP", quality=88, method=4)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("originals", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("font", type=Path)
    args = parser.parse_args()
    ledger = Path(__file__).resolve().parents[1] / "src" / "data" / "atlas-labels.zh-CN.json"
    maps = json.loads(ledger.read_text(encoding="utf-8"))
    args.output.mkdir(parents=True, exist_ok=True)
    for map_id, labels in maps.items():
        filename = f"{map_id}.webp"
        localize(args.originals / filename, args.output / filename, labels, args.font)
    print(f"Localized {len(maps)} maps.")


if __name__ == "__main__":
    main()
