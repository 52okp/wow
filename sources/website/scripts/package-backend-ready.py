"""Package changed static files with explicit Unix permissions; keep local data as the default."""
from pathlib import Path
import hashlib,json,zipfile,stat
root=Path(__file__).resolve().parents[1];workspace=root.parent
baseline=json.loads((workspace/'.tools/frontend-api-dist-baseline.json').read_text(encoding='utf-8'))
dist=root/'dist';target=root/'wow-frontend-backend-ready-local-default-2026-12-04.zip'
assert not target.exists(),'Refusing to overwrite an existing delivery'
assert (dist/'record/index.html').is_file()
assert json.loads((dist/'data-source.json').read_text())['mode']=='local'
assert not (dist/'renderers.mjs').exists(),'Astro build is not complete'
assert (dist/'pagefind/pagefind.js').is_file()
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
files={p.relative_to(dist).as_posix():p for p in dist.rglob('*') if p.is_file()}
changed={name:path for name,path in files.items() if baseline.get(name)!=digest(path)}
# Always include the switch and PHP entry, even when repackaging an identical build.
changed.update({name:dist/name for name in ['data-source.json','wow-api.php']})
# Carry the entire small JS/CSS asset set so HTML never depends on a prior bundle being present.
changed.update({name:path for name,path in files.items() if name.startswith('assets/')})
assert all(name in files for name in baseline if name.startswith(('data/library/','data/tooltip/','data/talents/'))),'Local data missing'
for name,path in files.items():
 if name.startswith('data/library/'):assert digest(path)==baseline[name],name
manifest={}
with zipfile.ZipFile(target,'x',zipfile.ZIP_DEFLATED) as out:
 for name,path in sorted(changed.items(),key=lambda entry:(entry[0].endswith('.html'),entry[0])):
  assert not any(part in ['.env','runtime','node_modules','config.php'] for part in Path(name).parts)
  info=zipfile.ZipInfo(name);info.create_system=3;info.external_attr=(stat.S_IFREG|0o644)<<16;info.compress_type=zipfile.ZIP_DEFLATED
  content=path.read_bytes();out.writestr(info,content);manifest[name]=hashlib.sha256(content).hexdigest()
with zipfile.ZipFile(target) as check:
 assert check.testzip() is None
 for info in check.infolist():
  assert stat.S_IMODE(info.external_attr>>16)==0o644
  assert hashlib.sha256(check.read(info.filename)).hexdigest()==manifest[info.filename]
summary={'file':target.name,'files':len(changed),'bytes':target.stat().st_size,'sha256':digest(target),'default_mode':'local','local_library_unchanged':True,'unix_file_permissions':'0644','baseline_files':len(baseline)}
(root/'docs/frontend-backend-package.json').write_text(json.dumps(summary,indent=2),encoding='utf-8')
(root/'docs/frontend-backend-files.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
Path(str(target)+'.sha256').write_text(summary['sha256']+'  '+target.name+'\n',encoding='utf-8')
print(json.dumps(summary,indent=2))
