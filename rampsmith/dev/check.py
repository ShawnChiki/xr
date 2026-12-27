#!/usr/bin/env python3
"""Frames every test design and looks for structural mistakes: pieces sharing space, boards poking through the skin or the floor,
ends with nothing under them, boards too light for a landing, bare skin, sheets that don't fit.
    python3 rampsmith/dev/check.py [names…] [--random 30] [--page other.html] [--json out.json]"""
import json, sys
from rig import *
A = sys.argv[1:]; page = out = None
if '--page' in A: i = A.index('--page'); page = A[i+1]; del A[i:i+2]
if '--json' in A: i = A.index('--json'); out = A[i+1]; del A[i:i+2]
N = 0
if '--random' in A: i = A.index('--random'); N = int(A[i+1]); del A[i:i+2]
def rnd(seed):
    import random; r = random.Random(seed); u = r.uniform; q = lambda a, b: round(u(a, b) * 4) / 4
    L, W, H = q(110, 280), q(80, 190), q(24, 56); ops = []
    for i in range(r.randint(1, 4)):
        t = r.choice(['cyl', 'cyl', 'cone', 'cone', 'bowl', 'box']); o = dict(uid=i+1, type=t, on=True, name='', mode='sub', x=q(-L/2, L/2), z=q(-W/2, W/2), ry=0, rz=0)
        if t == 'cyl': R = q(50, 100); o.update(r=R, len=600, y=R + q(1, 12), rx=q(70, 110), ry=q(-60, 60), seg=96)
        if t == 'cone': o.update(r1=q(10, 40), r2=q(60, 120), h=q(80, 180), y=q(30, 80), rx=q(-80, 80), ry=q(-180, 180), rz=q(-20, 20), seg=64)
        if t == 'bowl': o.update(r=q(24, 44), R=q(36, 60), ang=q(50, 80), roll=8, h=q(30, 60), y=q(3, 8), rx=0, seg=72, rings=10)
        if t == 'box': o.update(sx=q(40, 90), sy=60, sz=q(40, 90), y=30 + q(4, H - 6), rx=0, ry=q(-45, 45))
        ops.append(o)
    b = dict(system='stick', chord='2x8', modular=True, rim='2x6', splitDecks=True, ribAxis='x', spacing=r.choice([16, 24]), layup='std', lumber='2x4', sTrans=8, sFlat=12)
    return dict(stock=dict(L=L, W=W, H=H), ops=ops, build=b, cop=dict(od='2.375', reveal=.375, runs=[]), autoLip=True, uidSeq=9)
D = HERE / 'designs'; P = Page(page); R = {}
names = A or [p.stem for p in sorted(D.glob('*.json'))] + ['mini', 'qp', 'spine', 'waves', 'funnel', 'wave', 'hump', 'blank']
if N: names = [f'r{i}' for i in range(N)]
for n in names:
    try:
        ms = P.load(rnd(int(n[1:])) if n[0] == 'r' and n[1:].isdigit() else str(D / f'{n}.json') if (D / f'{n}.json').exists() else n); o = P.pg.evaluate((HERE / 'audit.js').read_text())
    except Exception as e: print(n, 'FAILED', str(e)[:300], P.logs[-1:]); R[n] = {'failed': 1}; continue
    R[n] = o; bad = [f'{k}:{len(o[k]) if isinstance(o[k], list) else o[k]}' for k in ('clash', 'proud', 'under', 'loose', 'over', 'skinBig', 'err', 'brackets', 'tiesLost', 'noBlock') if o.get(k)]
    print(f"{n} {ms}ms {o['kinds']} worst {o['worst']} far {o['far']}/{o['farMax']} filled {o['filled']} skins {o['skins']} full {o['full']} small {o['small']} area {o['skinArea']} | {' '.join(bad) or 'clean'}")
    for k in ('clash', 'proud', 'under', 'loose', 'over', 'skinBig'):
        if o.get(k): print('   ', k, '; '.join(o[k][:5]))
    if o.get('err'): print('    ERR', o['err'][:600])
    sys.stdout.flush()
if P.logs: print('PAGE ERRORS', P.logs[:5])
if out: Path(out).write_text(json.dumps(R))
P.close()
