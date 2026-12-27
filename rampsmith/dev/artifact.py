#!/usr/bin/env python3
"""Writes the page as it is published as a Claude artifact: no repo-relative scripts, plus the search line. python3 rampsmith/dev/artifact.py out.html"""
import sys
from pathlib import Path
s = (Path(__file__).resolve().parent.parent / 'index.html').read_text(encoding='utf-8')
for t in ('<script src="../turn-config.js"></script>\n', '<script src="../updated.js"></script>\n'):
    assert s.count(t) == 1, t
    s = s.replace(t, '')
s = s.replace('<title>Rampsmith</title>', '<title>Rampsmith</title>\n<meta name="claude:search" content="A 3D skate ramp designer. Carve a ramp from a block with cylinders, cones, bowls and fillets, pick the coping, and get a colour-coded plywood and 2x4 frame checked against a hard landing, with skin sheets, steel ground plates, a cut list and DXF files. Bright playground look, works on a phone or a desk.">', 1)
Path(sys.argv[1]).write_text(s, encoding='utf-8')
