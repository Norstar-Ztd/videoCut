import json, csv, sys, os, argparse
def load(d):
    meta = json.load(open(os.path.join(d,'meta.json'), encoding='utf-8'))
    tabs = {}
    for n in ['rough','handles','shots','sfx']:
        p = os.path.join(d, n+'.csv')
        tabs[n] = list(csv.DictReader(open(p, encoding='utf-8-sig'))) if os.path.exists(p) else []
    return meta, tabs
def main():
    ap = argparse.ArgumentParser(); ap.add_argument('query'); ap.add_argument('-d','--dir', default='.')
    a = ap.parse_args(); meta, tabs = load(a.dir); fps = meta['fps']
    q = a.query
    if q.startswith('f'): fr = int(q[1:]); sec = fr/fps
    else: sec = float(q); fr = round(sec*fps)
    print(f"fps={fps} frame={fr} sec={sec:.3f}")
    for n, key in [('shots','in_frame'),('rough','map_in_frame'),('sfx','hit_frame')]:
        for r in tabs[n]:
            if n=='sfx':
                if int(r['hit_frame'])==fr: print(f"  sfx {r['id']} {r['category']} hit@{r['hit_sec']}")
            else:
                i,o = int(r[key]), int(r['out_frame'])
                if i<=fr<o: print(f"  {n} {r['seg_id']} [{r.get('in_sec','')}-{r.get('out_sec','')}] {r.get('main_picture', r.get('type',''))}")
if __name__=='__main__': main()
