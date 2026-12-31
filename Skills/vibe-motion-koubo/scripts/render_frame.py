import argparse, base64, os, subprocess, tempfile, shutil
from playwright.sync_api import sync_playwright
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mode', choices=['still','clip']); ap.add_argument('a'); ap.add_argument('b', nargs='?'); ap.add_argument('out')
    ap.add_argument('--url', required=True); ap.add_argument('--fps', type=int, default=30); ap.add_argument('--h', type=int, default=540)
    ap.add_argument('--channel', default='msedge')
    a = ap.parse_args()
    with sync_playwright() as p:
        b = p.chromium.launch(channel=a.channel, headless=True)
        pg = b.new_page(viewport={'width': round(a.h*16/9), 'height': a.h})
        pg.goto('file:///' + os.path.abspath(a.url).replace('\\','/'))
        pg.wait_for_function('window.__ready === true')
        def grab(fr):
            pg.evaluate(f'window.seek({fr})')
            return base64.b64decode(pg.evaluate('window.grab()').split(',',1)[1])
        if a.mode=='still':
            fr = round(float(a.a)*a.fps)
            open(a.out,'wb').write(grab(fr)); print('still', fr, '->', a.out)
        else:
            i,o = int(a.a), int(a.b)
            td = tempfile.mkdtemp(prefix='rf_')
            for k,fr in enumerate(range(i,o)):
                open(os.path.join(td,f'{k:05d}.png'),'wb').write(grab(fr))
            r = subprocess.run(['ffmpeg','-v','error','-y','-framerate',str(a.fps),'-i',os.path.join(td,'%05d.png'),
                                '-c:v','libx264','-pix_fmt','yuv420p',a.out], capture_output=True, text=True)
            shutil.rmtree(td, ignore_errors=True)
            if r.returncode: print(r.stderr[-1500:]); raise SystemExit(1)
            print('clip', i, o, '->', a.out)
        b.close()
if __name__=='__main__': main()
