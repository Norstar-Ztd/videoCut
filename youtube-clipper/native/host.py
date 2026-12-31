#!/usr/bin/env python3
"""Native Messaging host. No listening ports, no shell execution."""
import json, math, os, re, shutil, signal, struct, subprocess, sys, tempfile, threading, time, uuid
from pathlib import Path
from urllib.parse import urlparse, parse_qs

OUTPUT = Path.home() / 'Downloads' / 'YouTube Clips'
WRITE_LOCK = threading.Lock()
JOB_LOCK = threading.Lock()
ACTIVE = None
LAST_OUTPUTS = set()
ENCODER = None
os.environ['PATH'] = '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:' + os.environ.get('PATH', '')


def send(message):
    data = json.dumps(message, ensure_ascii=False).encode('utf-8')
    with WRITE_LOCK:
        sys.stdout.buffer.write(struct.pack('=I', len(data)) + data)
        sys.stdout.buffer.flush()


def read_message(stream):
    header = stream.read(4)
    if not header: return None
    if len(header) != 4: raise ValueError('Incomplete message header')
    length = struct.unpack('=I', header)[0]
    if length > 65536: raise ValueError('Message too large')
    body = stream.read(length)
    if len(body) != length: raise ValueError('Incomplete message body')
    value = json.loads(body)
    if not isinstance(value, dict): raise ValueError('Expected an object')
    return value


def validate(data):
    url = urlparse(str(data.get('url', '')))
    vid = parse_qs(url.query).get('v', [''])[0]
    if url.scheme != 'https' or url.netloc != 'www.youtube.com' or url.path != '/watch' or not re.fullmatch(r'[A-Za-z0-9_-]{11}', vid):
        raise ValueError('只支持标准 YouTube 视频链接。')
    start, end = data.get('start'), data.get('end')
    if any(type(n) not in (float, int) or not math.isfinite(n) for n in (start, end)) or start < 0 or end - start < .1 - 1e-8 or end - start > 600:
        raise ValueError('选区必须为 0.1–600 秒，起点不能小于零。')
    if data.get('height') not in (720, 1080, 2160): raise ValueError('不支持的分辨率。')
    if not isinstance(data.get('id'), str) or not re.fullmatch(r'[\w-]{1,64}',data['id']): raise ValueError('无效的任务 ID。')
    return f'https://www.youtube.com/watch?v={vid}', float(start), float(end), vid


def filename(title, start, end, vid):
    title = re.sub(r'[\x00-\x1f/\\:*?"<>|]', '_', str(title))[:65].strip(' .') or vid
    return f'{title} [{start:.3f}-{end:.3f}s] {uuid.uuid4().hex[:8]}'



def encoder_args():
    """Probe hardware once per host; retain accurate decoding/encoding at cuts."""
    global ENCODER
    if ENCODER is None:
        try:
            probe = subprocess.run(['ffmpeg','-nostdin','-v','error','-f','lavfi','-i','color=size=128x128:rate=30','-frames:v','1','-c:v','h264_videotoolbox','-b:v','1M','-f','null','-'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=8)
            ENCODER = 'h264_videotoolbox' if probe.returncode == 0 else 'libx264'
        except (OSError,subprocess.TimeoutExpired): ENCODER = 'libx264'
    return ENCODER


def download_args(url, start, end, height, candidate, encoder):
    import shlex
    codec = ['-c:v',encoder,'-b:v',{720:'6M',1080:'12M',2160:'40M'}[height]] if encoder=='h264_videotoolbox' else ['-c:v','libx264','-preset','veryfast','-crf','18']
    output = [*codec,'-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart','-f','mp4']
    return ['yt-dlp','--ignore-config','--no-playlist','--no-progress','--no-warnings','--socket-timeout','25','--retries','2','--fragment-retries','2',
        '--js-runtimes','node','--download-sections',f'*{start:.3f}-{end:.3f}','--force-keyframes-at-cuts',
        '-f',f'bv*[height<={height}]+ba/b[height<={height}]','--merge-output-format','mp4',
        '--downloader-args','ffmpeg_o:'+shlex.join(output),'-o',str(candidate),url]

class Cancelled(Exception): pass


class Job:
    def __init__(self, data):
        self.data = data
        self.id = data['id']
        self.cancelled = threading.Event()
        self.process = None
        self.lock = threading.Lock()

    def cancel(self):
        self.cancelled.set()
        with self.lock:
            if self.process and self.process.poll() is None:
                try: os.killpg(self.process.pid, signal.SIGTERM)
                except ProcessLookupError: pass

    def run(self, args, stage, timeout=900):
        if self.cancelled.is_set(): raise Cancelled()
        with tempfile.TemporaryFile(mode='w+t') as log:
            with self.lock:
                if self.cancelled.is_set(): raise Cancelled()
                self.process = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, start_new_session=True, text=True)
            then = time.monotonic(); last = 0
            while self.process.poll() is None:
                if self.cancelled.is_set() or time.monotonic()-then > timeout:
                    timed_out = not self.cancelled.is_set()
                    self.cancel()
                    try: self.process.wait(timeout=3)
                    except subprocess.TimeoutExpired:
                        try: os.killpg(self.process.pid, signal.SIGKILL)
                        except ProcessLookupError: pass
                        self.process.wait()
                    if timed_out: raise RuntimeError('处理超时，请检查网络后重试。')
                    raise Cancelled()
                elapsed = int(time.monotonic()-then)
                if elapsed >= last+3:
                    send({'type':'progress','id':self.id,'message':f'{stage} · {elapsed} 秒'})
                    last = elapsed
                time.sleep(.15)
            if self.cancelled.is_set(): raise Cancelled()
            log.seek(0)
            output = log.read()
            if self.process.returncode:
                # Do not expose signed media URLs, cookies, or full process logs to the page.
                if 'Sign in' in output or 'sign in' in output or 'cookies' in output: raise RuntimeError('YouTube 要求登录验证，当前版本无法导出这个视频。')
                if '403' in output or '429' in output: raise RuntimeError('YouTube 暂时拒绝下载，请稍后重试或更新 yt-dlp。')
                if 'resolve' in output.lower() or 'network' in output.lower(): raise RuntimeError('无法连接视频服务，请检查网络或代理设置。')
                raise RuntimeError('视频处理失败，可能是视频不可下载或下载组件需更新。请换一个公开视频重试。')
            return output

    def work(self):
        global ACTIVE
        final = None
        try:
            url, start, end, vid = validate(self.data)
            missing = [x for x in ('yt-dlp','ffmpeg','ffprobe') if not shutil.which(x)]
            if missing: raise RuntimeError('缺少工具：'+', '.join(missing)+'。请重新运行安装脚本。')
            OUTPUT.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(prefix='.clip-', dir=OUTPUT) as temp:
                folder = Path(temp)
                height = self.data['height']
                candidate = folder/'final.mp4'
                started = time.monotonic()
                encoder = encoder_args()
                send({'type':'progress','id':self.id,'message':'正在获取选区并一次编码导出'+('（硬件加速）' if encoder=='h264_videotoolbox' else '')+'…'})
                self.run(download_args(url,start,end,height,candidate,encoder),'正在下载与导出选区')
                if not candidate.is_file(): raise RuntimeError('未能生成有效的视频片段。')
                probe = json.loads(self.run(['ffprobe','-v','error','-show_format','-show_streams','-of','json',str(candidate)],'正在校验片段',30))
                actual = float(probe.get('format',{}).get('duration',0))
                video_stream = next((s for s in probe.get('streams',[]) if s.get('codec_type')=='video'), None)
                from fractions import Fraction
                try: fps = float(Fraction(video_stream.get('avg_frame_rate','30/1'))) if video_stream else 30
                except (ValueError,ZeroDivisionError): fps = 30
                if not video_stream or abs(actual-(end-start)) > max(.08, 2/max(1,fps)):
                    raise RuntimeError('导出时长与选区不符，已停止交付，请重新选择时间段。')
                if self.cancelled.is_set(): raise Cancelled()
                stem = filename(self.data.get('title',vid),start,end,vid)
                final = OUTPUT/(stem+'.mp4')
                candidate.rename(final)
                meta = {'source':url,'title':self.data.get('title',''),'start':start,'end':end,'actual_duration':actual,'requested_height':height,'exported_at':time.strftime('%Y-%m-%dT%H:%M:%S%z'),'method':'single-pass accurate section encoding; H.264/AAC MP4','encoder':encoder,'elapsed_seconds':round(time.monotonic()-started,2)}
                final.with_suffix('.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
                LAST_OUTPUTS.add(str(final))
                send({'type':'done','id':self.id,'path':str(final),'filename':final.name,'duration':actual,'elapsed':round(time.monotonic()-started,2),'encoder':encoder})
        except Cancelled:
            send({'type':'cancelled','id':self.id})
        except Exception as e:
            if final and final.exists() and str(final) not in LAST_OUTPUTS:
                final.unlink(missing_ok=True)
            send({'type':'error','id':self.id,'error':str(e) if isinstance(e,(ValueError,RuntimeError)) else '本地导出失败，请检查磁盘空间和文件夹权限。'})
        finally:
            with JOB_LOCK:
                if ACTIVE is self: ACTIVE = None


def dispatch(message):
    global ACTIVE
    kind = message.get('type')
    if kind == 'status':
        missing = [x for x in ('yt-dlp','ffmpeg','ffprobe','node') if not shutil.which(x)]
        send({'type':'status','ready':not missing,'error':'缺少工具：'+', '.join(missing) if missing else None})
    elif kind == 'export':
        validate(message)
        with JOB_LOCK:
            if ACTIVE: raise ValueError('已有片段正在导出，请等待或取消。')
            ACTIVE = Job(message)
            threading.Thread(target=ACTIVE.work,daemon=True).start()
    elif kind == 'cancel':
        if ACTIVE and message.get('id') == ACTIVE.id: ACTIVE.cancel()
    elif kind == 'reveal':
        target = message.get('path')
        if target in LAST_OUTPUTS and Path(target).is_file(): subprocess.Popen(['/usr/bin/open','-R',target],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    else: raise ValueError('不支持的操作。')


def main():
    try:
        while True:
            message = read_message(sys.stdin.buffer)
            if message is None: break
            try: dispatch(message)
            except Exception as e: send({'type':'error','id':message.get('id'),'error':str(e)})
    finally:
        if ACTIVE: ACTIVE.cancel()


if __name__ == '__main__': main()
