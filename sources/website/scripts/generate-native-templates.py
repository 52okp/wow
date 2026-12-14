from pathlib import Path
import base64, hashlib, json, re

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
out = root / '.release/templates'
out.mkdir(exist_ok=True,parents=True)
import os
paths=[]
protected={'tools','map','ah','auction','dps-sim','stat-caps','raid-planner','name-generator','rage-calculator','legacy','item','spell','npc','quest','guide-shell','guides','record','assets','native-assets','data','images','icons','pagefind','_wow'}
for directory, dirs, files in os.walk(dist):
    if Path(directory)==dist:dirs[:]=[d for d in dirs if d not in protected]
    if 'index.html' in files:
        path='/'+Path(directory).relative_to(dist).as_posix().strip('.')
        source=(Path(directory)/'index.html').read_text(encoding='utf-8')
        if 'class="site-header portal-header"' in source and '<main' in source:paths.append(path.rstrip('/')+'/')

main = re.compile(r'<main\b[\s\S]*?</main>', re.I)
tag = r'''(?:[^>"']|"[^"]*"|'[^']*')*'''
seo = re.compile(r'<title>[\s\S]*?</title>|<meta\b'+tag+r'(?:name|property)=["\'](?:description|keywords|robots|og:title|og:description|og:url)["\']'+tag+r'>|<link\b'+tag+r'rel=["\'](?:canonical|alternate)["\']'+tag+r'>|<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>[\s\S]*?</script>', re.I)
templates = {}

def build(path):
    source = (dist / path.strip('/') / 'index.html').read_text(encoding='utf-8')
    assert len(main.findall(source)) == 1, path
    shell = main.sub('<main id="main-content"></main>', source, count=1)
    shell = seo.sub('', shell).replace('</head>', '<title>魔兽世界无限</title></head>')
    key = hashlib.sha256(shell.encode()).hexdigest()
    templates[key] = shell
    return key

routes = {'records': {}, 'pages': {}, 'default': build('/record/')}
for kind, sample in {'item': '25', 'spell': '1', 'npc': '100', 'quest': '10'}.items():
    routes['records'][kind] = build(f'/{kind}/{sample}/')
for path in sorted(paths):
    if path.startswith(('/data/', '/_')) or re.fullmatch(r'/(item|spell|npc|quest)/[0-9]+/', path):
        continue
    routes['pages'][path] = build(path)
for key, shell in templates.items():
    (out / (key+'.php')).write_text("<?php\nreturn base64_decode('"+base64.b64encode(shell.encode()).decode()+"');\n", encoding='ascii')
(out/'routes.php').write_text("<?php\nreturn json_decode(base64_decode('"+base64.b64encode(json.dumps(routes,separators=(',',':')).encode()).decode()+"'), true, 512, JSON_THROW_ON_ERROR);\n", encoding='ascii')
(out/'manifest.json').write_text(json.dumps({'templates':list(templates),'pageRoutes':len(routes['pages']),'recordTypes':list(routes['records'])},indent=2),encoding='utf-8')
print(json.dumps({'sharedTemplates':len(templates),'otherPageRoutes':len(routes['pages']),'recordTypes':4}),flush=True)
