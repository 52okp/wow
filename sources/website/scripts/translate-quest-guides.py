"""Produce provisional Chinese objectives from the imported English quest text."""
import json
import re
import sys
from pathlib import Path

model = Path(sys.argv[1])
sys.path.insert(0, str(model / "python-libs"))
import ctranslate2
import sentencepiece

path = Path("src/data/quest-guides.json")
data = json.loads(path.read_text(encoding="utf-8"))
processor = sentencepiece.SentencePieceProcessor(model_file=str(model / "m/sentencepiece.model"))
engine = ctranslate2.Translator(str(model / "m/model"), device="cpu", compute_type="int8", intra_threads=6)

action = re.compile(r"^(?:go|talk|speak|report|return|give|bring|find|locate|search|look for|kill|slay|defeat|gather|collect|deliver|take|enter|head|travel|retrieve|recover|meet|use|investigate|help|seek|visit|follow|obtain)\b", re.I)
tasks = []
for quest_id, guide in data.items():
    if guide.get("goal"):
        continue
    if guide.get("goalEn"):
        english = guide["goalEn"][:600]
        if english.strip():
            tasks.append((quest_id, english, "goalDraft"))
        continue
    original = guide.get("storyEn", "")
    sentences = re.split(r"(?<=[.!?])\s+|\n{2,}", original)
    actionable = [s for s in sentences if action.match(s.strip()) and 18 < len(s) <= 400 and "?" not in s]
    if actionable:
        tasks.append((quest_id, " ".join(actionable[-2:])[:500], "storyDraft"))

print(f"Translating {len(tasks)} English objective texts or actionable excerpts", flush=True)
drafts = {}
for offset in range(0, len(tasks), 72):
    batch = tasks[offset:offset + 72]
    tokens = [processor.encode(text, out_type=str)[:144] for _, text, _ in batch]
    results = engine.translate_batch(tokens, beam_size=1, max_batch_size=72, max_decoding_length=125, repetition_penalty=1.09)
    for (id, source, key), result in zip(batch, results):
        text = processor.decode(result.hypotheses[0]).strip().replace("▁", " ")
        # Preserve verifiable objective quantities by falling back to the original if a numeral was lost.
        expected = re.findall(r"\b\d+\b", source)
        if not text or not re.search(r"[\u3400-\u9fff]", text) or any(n not in text for n in expected):
            continue
        drafts[id] = (key, text)
    if offset % 288 == 0:
        print(f"{min(len(tasks),offset+72)}/{len(tasks)}", flush=True)

for id, (key, text) in drafts.items():
    data[id][key] = text
temp = path.with_suffix(".pending")
temp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
temp.replace(path)
print(json.dumps({"translated": len(drafts)}), flush=True)
