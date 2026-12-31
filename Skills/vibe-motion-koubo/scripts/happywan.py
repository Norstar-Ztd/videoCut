import os, sys, json, time, argparse, re, urllib.request, urllib.error
# HappyWan 直连：经用户自有中转 token-plan.maas.qianwenaiapi.com（DashScope 原生异步视频接口，不经 ChatCut）。
# 报价+确认门：submit 需 --yes 且先经用户同意。token-plan 按量计费，单价以中转控制台为准。
DEFAULT_BASE = "https://token-plan.maas.qianwenaiapi.com"
CFG = r"C:\Users\NORSTAR\.codex\config.toml"
ENV = r"C:\Users\NORSTAR\.codex\happywan.env"
SYN = "/api/v1/services/aigc/video-generation/video-synthesis"

def load_env():
    e = {}
    if os.path.exists(ENV):
        for line in open(ENV, encoding="utf-8"):
            line = line.strip()
            if "=" in line and not line.startswith("#"):
                k, v = line.split("=", 1); e[k] = v
    return e

def base():
    return (os.environ.get("HAPPYWAN_BASE") or load_env().get("HAPPYWAN_BASE") or DEFAULT_BASE).rstrip("/")

def key():
    k = os.environ.get("DASHSCOPE_API_KEY") or load_env().get("DASHSCOPE_API_KEY")
    if not k:
        try:
            m = re.search(r'experimental_bearer_token\s*=\s*"([^"]+)"', open(CFG, encoding="utf-8").read())
            if m: k = m.group(1)
        except Exception: pass
    if not k: raise SystemExit("no API key: set DASHSCOPE_API_KEY in happywan.env")
    return k

def build(args):
    inp = {"prompt": args.prompt}
    if args.img_url: inp["img_url"] = args.img_url
    for m in (args.media or []):
        if m.get("type") and m.get("url"): inp[m["type"]] = m["url"]
    params = json.loads(args.params) if args.params else {}
    if args.resolution: params.setdefault("resolution", args.resolution)
    if args.duration is not None: params.setdefault("duration", args.duration)
    if args.ratio: params.setdefault("ratio", args.ratio)
    return {"model": args.model, "input": inp, "parameters": params}

def post(path, body, async_=True):
    h = {"Authorization": "Bearer " + key(), "Content-Type": "application/json"}
    if async_: h["X-DashScope-Async"] = "enable"
    req = urllib.request.Request(base() + path, data=json.dumps(body).encode(), headers=h)
    try:
        return json.load(urllib.request.urlopen(req, timeout=90))
    except urllib.error.HTTPError as e:
        raise SystemExit(f"HTTP {e.code}: {e.read().decode('utf-8','replace')[:800]}")

def submit(args):
    r = post(SYN, build(args))
    return r["output"]["task_id"]

def get_task(tid):
    req = urllib.request.Request(base() + f"/api/v1/tasks/{tid}", headers={"Authorization": "Bearer " + key()})
    return json.load(urllib.request.urlopen(req, timeout=60))

def video_url(out):
    if out.get("video_url"): return out["video_url"]
    res = out.get("results") or []
    for r in res:
        if r.get("url"): return r["url"]
        if r.get("video_url"): return r["video_url"]
    return None

def poll(tid, out=None, max_min=20):
    t0 = time.time()
    while True:
        r = get_task(tid); st = r["output"]["task_status"]
        if st in ("SUCCEEDED", "FAILED", "UNKNOWN"):
            print(json.dumps(r, ensure_ascii=False)[:2500])
            if st == "SUCCEEDED" and out:
                u = video_url(r["output"])
                if not u: raise SystemExit("SUCCEEDED but no video url in output")
                urllib.request.urlretrieve(u, out); print("saved", out)
            return r
        if time.time() - t0 > max_min * 60: raise SystemExit(f"timeout; last status {st}; task_id {tid}")
        time.sleep(6)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["quote", "dryrun", "submit", "poll"])
    ap.add_argument("--prompt", default=""); ap.add_argument("--img-url", dest="img_url")
    ap.add_argument("--media", type=json.loads, default=[])
    ap.add_argument("--model", default="happywan")
    ap.add_argument("--params", help="raw parameters JSON")
    ap.add_argument("--resolution"); ap.add_argument("--ratio")
    ap.add_argument("--duration", type=int)
    ap.add_argument("--task-id"); ap.add_argument("--out"); ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()
    if a.cmd == "quote":
        print("token-plan 中转按量计费，单价以控制台为准；先 dryrun 看请求体，确认后 submit --yes。")
    elif a.cmd == "dryrun":
        print("POST", base() + SYN); print("Header: X-DashScope-Async: enable")
        print(json.dumps(build(a), ensure_ascii=False, indent=1))
    elif a.cmd == "submit":
        if not a.yes: raise SystemExit("refuse: 先 dryrun 报价并经用户确认, 再加 --yes")
        print("task_id:", submit(a))
    elif a.cmd == "poll":
        poll(a.task_id, a.out)

if __name__ == "__main__": main()
