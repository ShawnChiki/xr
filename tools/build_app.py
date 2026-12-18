#!/usr/bin/env python3
"""Build an app's index.html from its small source files.

    python3 tools/build_app.py chiki-kit-alpha

Reads <app>/src/page.html and replaces every line that is only an include marker
with the whole file it names (paths are relative to the file holding the marker):

    // @include prefab.js            (inside a script)
    /* @include ../../shared/fonts.css */   (inside a style block)
    <!-- @include something.html -->

Included files can include others. Writes <app>/index.html: the page the site serves,
still one file, so it works exactly as before. Edit the files in src/ (and shared/),
never index.html by hand; run this before every push.
"""
import re
import sys
from pathlib import Path

MARK = re.compile(r'^\s*(?://|/\*|<!--)\s*@include\s+(\S+?)\s*(?:\*/|-->)?\s*$')


def expand(path: Path, seen=()):
    if path in seen:
        sys.exit(f'include loop: {" -> ".join(map(str, seen + (path,)))}')
    out = []
    for line in path.read_text(encoding='utf-8').splitlines(keepends=True):
        m = MARK.match(line)
        if not m:
            out.append(line)
            continue
        inc = (path.parent / m.group(1)).resolve()
        if not inc.exists():
            sys.exit(f'{path}: can\'t find {m.group(1)}')
        text = expand(inc, seen + (path,))
        out.append(text if text.endswith('\n') else text + '\n')
    return ''.join(out)


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    app = Path(sys.argv[1])
    page = app / 'src' / 'page.html'
    if not page.exists():
        sys.exit(f'{page} not found')
    html = expand(page.resolve())
    out = app / 'index.html'
    out.write_text(html, encoding='utf-8')
    print(f'{out}: {len(html.splitlines())} lines from {page}')


if __name__ == '__main__':
    main()
