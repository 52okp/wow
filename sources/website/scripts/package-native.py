"""After npm run build: python scripts/package-native.py. No historical ZIP needed."""
from pathlib import Path
import argparse, hashlib, io, json, re, stat, subprocess, sys, zipfile
root=Path(__file__).resolve().parents[1]
args=argparse.ArgumentParser();args.add_argument('--output');args.add_argument('--native-assets');options=args.parse_args()
subprocess.run([sys.executable,str(root/'scripts/generate-native-templates.py')],check=True)
# Build only from this checkout. A stale dist silently drops new core styles.
dist=root/'dist';public=root/'public';templates=root/'.release/templates'
if not (dist/'index.html').is_file() or 'name="renderer"' not in (dist/'index.html').read_text(encoding='utf-8'):
    raise SystemExit('Missing or outdated dist. Run npm run build first.')
protected={'tools','map','ah','auction','dps-sim','stat-caps','raid-planner','name-generator','rage-calculator','legacy'}
def keep(n):
    if n.startswith(('pagefind/','data/library/','data/tooltip/','_wow/templates/')):return False
    if n in ['data-source.cloud.example.json','data/item-sets.json','data/profession-recipes.json','data/raid-enhancements.json']:return False
    if n.endswith('.html'):return n.split('/')[0] in protected
    if n.startswith('sitemap') and n.endswith('.xml'):return False
    return Path(n).name not in {'.env','.user.ini','config.php'}
files={p.relative_to(dist).as_posix():p for p in dist.rglob('*') if p.is_file() and keep(p.relative_to(dist).as_posix())}
for n in ['.env.example','index.php','wow-content.php','wow-api.php','_wow/GuideClient.php','_wow/VisitorError.php','_wow/QuestView.php','_wow/QuestMaps.php','quest-route.css','quest-route.js','_wow/GuidePanels.php','guides/index.php','guides/sitemap.php','wow-guides.php','wow-guides.css','wow-guides-widget.js','wow-site-settings.js']:
    files[n]=public/n
files['data-source.json']=public/'data-source.cloud.example.json'
manifest=json.loads((templates/'manifest.json').read_text())
for n in [k+'.php' for k in manifest['templates']]+['routes.php']:files['_wow/templates/'+n]=templates/n
assetdir=Path(options.native_assets) if options.native_assets else dist/'native-assets'
assert assetdir.is_dir(),'Missing native-assets; run the current build-site.mjs first'
for p in assetdir.rglob('*'):
    if p.is_file():files['native-assets/'+p.relative_to(assetdir).as_posix()]=p
shell=(dist/'record/index.html').read_text(encoding='utf-8')
shell=re.sub(r'<main\b[\s\S]*?</main>','<main id="wow-guide-server-content" class="content-width guide-page"></main>',shell,count=1)
if '/wow-guides-widget.js' not in shell:shell=shell.replace('</head>','<link rel="stylesheet" href="/wow-guides.css"><script type="module" src="/wow-guides-widget.js"></script></head>')
target=Path(options.output) if options.output else root/'.release/wow-frontend-full.zip';target.parent.mkdir(parents=True,exist_ok=True)
hashes={}
with zipfile.ZipFile(target,'w',compression=zipfile.ZIP_DEFLATED) as z:
    for n in sorted(set(files)|{'guide-shell/index.html'}):
        data=shell.encode() if n=='guide-shell/index.html' else files[n].read_bytes()
        i=zipfile.ZipInfo(n,(2026,12,12,0,0,0));i.create_system=3;i.external_attr=(stat.S_IFREG|0o644)<<16;i.compress_type=zipfile.ZIP_DEFLATED;z.writestr(i,data);hashes[n]=hashlib.sha256(data).hexdigest()
with zipfile.ZipFile(target) as z:
    assert z.testzip() is None
    for n,h in hashes.items():assert hashlib.sha256(z.read(n)).hexdigest()==h
report={'file':target.name,'files':len(hashes),'bytes':target.stat().st_size,'sha256':hashlib.file_digest(target.open('rb'),'sha256').hexdigest()}
target.with_suffix('.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print(json.dumps(report),flush=True)
