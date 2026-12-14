"""Export a rebuildable source archive. The frontend runtime is application code."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import sys

root = Path(__file__).resolve().parents[1]
target = Path(sys.argv[1]) if len(sys.argv)>1 else root/'.release/frontend-source.zip'
target.parent.mkdir(parents=True, exist_ok=True)
paths = [root/f for f in ('package.json','package-lock.json','build-site.mjs','serve.mjs','astro.config.mjs','.gitignore')]
for directory in ('src','public','scripts','site','tests','deploy'):
    for p in (root/directory).rglob('*'):
        if not p.is_file() or '__pycache__' in p.parts or p.suffix=='.pyc': continue
        if p.name in {'.env','.user.ini','config.php'} or (p.name.startswith('.env.') and p.name!='.env.example'): continue
        if p.is_symlink(): raise ValueError(p)
        paths.append(p)
expected = {'wow.52okp.com/'+p.relative_to(root).as_posix():p for p in paths}
with ZipFile(target,'w',ZIP_DEFLATED) as z:
    for name,p in sorted(expected.items()): z.write(p,name)
with ZipFile(target) as z:
    assert z.testzip() is None
    assert set(z.namelist())==set(expected)
    for p in (root/'src').rglob('*'):
        if p.is_file(): assert z.read('wow.52okp.com/'+p.relative_to(root).as_posix())==p.read_bytes()
    for module in ('model','app','navigation','tooltip','data-source'):
        assert 'wow.52okp.com/src/runtime/'+module+'.js' in z.namelist()
print(len(expected),'files',target)
