#!/usr/bin/env python3
import base64, hashlib, json, os, shutil, sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
manifest = json.loads((PROJECT/'extension/manifest.json').read_text())
digest = hashlib.sha256(base64.b64decode(manifest['key'])).hexdigest()[:32]
ext_id = ''.join(chr(ord('a')+int(c,16)) for c in digest)
name = 'com.motionworkbench.youtube_clipper'
if sys.platform != 'darwin': raise SystemExit('当前安装器适用于 macOS。')
missing = [x for x in ('yt-dlp','ffmpeg','ffprobe','node') if not shutil.which(x)]
if missing: raise SystemExit('缺少组件：'+', '.join(missing)+'。可使用 Homebrew 安装：brew install yt-dlp ffmpeg node')
root = Path.home()/'Library/Application Support/YouTube Clipper'
root.mkdir(parents=True,exist_ok=True)
shutil.copy2(PROJECT/'native/host.py',root/'host.py')
launcher = root/'launch-host'
import shlex
launcher.write_text('#!/bin/sh\nexec '+shlex.quote(sys.executable)+' '+shlex.quote(str(root/'host.py'))+' "$@"\n')
launcher.chmod(0o755)
host = {'name':name,'description':'YouTube Clipper local video exporter','path':str(launcher),'type':'stdio','allowed_origins':[f'chrome-extension://{ext_id}/']}
for browser in ('Google/Chrome','Microsoft Edge','Chromium'):
    directory = Path.home()/'Library/Application Support'/browser/'NativeMessagingHosts'
    directory.mkdir(parents=True,exist_ok=True)
    (directory/(name+'.json')).write_text(json.dumps(host,indent=2))
print('本地助手已安装。\n扩展 ID：'+ext_id+'\n打开 chrome://extensions，开启开发者模式，选择「加载已解压的扩展程序」：\n'+str(PROJECT/'extension'))
