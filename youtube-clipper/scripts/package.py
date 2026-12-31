#!/usr/bin/env python3
"""Build a portable macOS bundle; never include local test artifacts."""
import hashlib, json, zipfile
from pathlib import Path
root = Path(__file__).resolve().parents[1]
version = json.loads((root/'extension/manifest.json').read_text())['version']
name = f'YouTube-Clipper-{version}-macOS'
out = root/'dist'
out.mkdir(exist_ok=True)
archive = out/(name+'.zip')
files = {p.relative_to(root).as_posix():p for p in (root/'extension').iterdir() if p.is_file() and p.suffix in ('.js','.json','.css','.html')}
for relative in ['native/host.py','native/install.py','安装本地助手.command','LICENSE','README.md']:
    files[relative] = root/relative
for suffix in ['html','md']:
    files['使用文档.'+suffix] = root/'docs'/('使用文档.'+suffix)
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
    for relative,file in files.items(): z.write(file, name+'/'+relative)
    z.writestr(name+'/先读我.txt','首次使用：先打开「使用文档.html」。\n当前仅提供 macOS 安装器，需要另装依赖。\n')
checksum = hashlib.sha256(archive.read_bytes()).hexdigest()
(archive.with_suffix('.zip.sha256')).write_text(checksum+'  '+archive.name+'\n')
print(archive)
