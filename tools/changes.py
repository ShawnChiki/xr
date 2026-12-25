#!/usr/bin/env python3
"""Write <folder>/changes.json from git history, newest first, for an app's Updates list and version label.
Usage: python3 tools/changes.py chiki-kit-alpha
Each entry: {"v": "v0.19", "date": ISO time, "at": commit, "notes": [headline, more lines...]} (taken from the commit messages)."""
import json, re, subprocess, sys
folder = sys.argv[1].strip('/')
raw = subprocess.run(['git', 'log', '--format=%H%x1f%cI%x1f%B%x1e', '--', folder], capture_output=True, text=True, check=True).stdout
out = []
for rec in raw.split('\x1e'):
    rec = rec.strip('\n')
    if not rec: continue
    at, date, msg = rec.split('\x1f', 2)
    lines = [l.strip() for l in msg.strip().splitlines()]
    title = lines[0] if lines else ''
    m = re.match(r'^(.*?)\s+(v\d+(?:\.\d+)*)\s*:\s*(.*)$', title)
    if not m: continue
    v, head = m.group(2), m.group(3)
    parts = [p.strip() for p in re.split(r'\s+-\s+(?=[A-Z])', head) if p.strip()]
    notes = parts[:]
    for l in lines[1:]:
        if not l or l.startswith(('Co-Authored-By', 'Claude-Session')): continue
        notes.append(l[2:].strip() if l.startswith('- ') else l)
    out.append({'v': v, 'date': date, **({'at': at} if out else {}), 'notes': notes})   # at: the commit, so an app can open its earlier versions (not on the newest, whose commit is still being made)
open(f'{folder}/changes.json', 'w').write(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
print(f'{folder}/changes.json: {len(out)} versions, newest {out[0]["v"] if out else "-"}')
