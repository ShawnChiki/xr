"""Print the section headings of src/page.html with their current line numbers.  python3 dev/map.py [word]"""
import re, sys, pathlib
src = (pathlib.Path(__file__).resolve().parent.parent / 'src' / 'page.html').read_text().splitlines()
word = (sys.argv[1] if len(sys.argv) > 1 else '').lower()
pat = re.compile(r'^\s*(/\*\s*-{4,}|//\s*-{4}|//\s*={4,}|/\*\s*-{6,})\s*(.*)')
for i, l in enumerate(src, 1):
    m = pat.match(l)
    if m and word in l.lower():
        t = re.sub(r'[-=*/\s]+$', '', m.group(2)).strip()
        print(f'{i:6}  {t[:110]}')
