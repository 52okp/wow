import sys
from pathlib import Path
import hashlib,json
root=Path(__file__).resolve().parents[1]
for folder,manifest in [('backend','backend'),('frontend','frontend'),('backend','mini-patch')]:
    doc=json.loads((root/'manifests'/(manifest+'.json')).read_text(encoding='utf8'))
    for name,checksum in doc['files'].items():
        p=(root/folder/name).resolve()
        if not p.is_relative_to((root/folder).resolve()) or not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest()!=checksum:
            sys.exit('FAILED '+name)
    print('OK',manifest,len(doc['files']))
