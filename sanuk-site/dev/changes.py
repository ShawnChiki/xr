"""Add new versions to changes.json (the in-app Updates list) from git history. Run before committing a new version:
    python3 dev/changes.py "Sanuk Site v0.3: first line" "- a note" "- another note"
With no arguments it only fills in versions already committed but missing from the file.
Entries are oldest first: {"v": "0.2", "date": ISO, "title": first line after "vNNN: ", "notes": [body lines]}."""
import json, re, subprocess, sys, pathlib, datetime
APP = pathlib.Path(__file__).resolve().parent.parent
F = APP / 'changes.json'
data = json.loads(F.read_text())
have = {d['v'] for d in data}
def entry(msg, date):
    lines = [l.strip() for l in msg.strip().splitlines()]
    m = re.match(r'^(?:Sanuk Site|Postcard Park)\s+v(\d+(?:\.\d+)?)\s*:\s*(.*)$', lines[0] if lines else '')
    if not m: return None
    notes = [l[2:].strip() if l.startswith('- ') else l for l in lines[1:] if l and not l.startswith(('Co-Authored-By', 'Claude-Session'))]
    return {'v': m.group(1), 'date': date, 'title': m.group(2), 'notes': notes}
raw = subprocess.run(['git', 'log', '--reverse', '--format=%cI%x1f%B%x1e', '--', str(APP)], capture_output=True, text=True, cwd=APP).stdout
for rec in raw.split('\x1e'):
    rec = rec.strip('\n')
    if not rec: continue
    date, msg = rec.split('\x1f', 1); e = entry(msg, date)
    if e and e['v'] not in have: data.append(e); have.add(e['v'])
if len(sys.argv) > 1:
    e = entry('\n'.join(sys.argv[1:]), datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'))
    if e and e['v'] not in have: data.append(e)
F.write_text(json.dumps(data, ensure_ascii=False) + '\n')
print(f'changes.json: {len(data)} versions, newest {data[-1]["v"]}')
