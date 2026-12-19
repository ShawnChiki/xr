"""Stair alley's other photo, lined up with the set (run after alley_stairs.py if the set changes).
Pairs: (pixel in the first photo IMG_8106, the same spot in IMG_8107): the stair column's top, the wall top at a buttress,
the vent's corner, the tower's roof, the white building just under its roof, the wall top at the left."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from view_tool import Site
SRC = sys.argv[1] if len(sys.argv) > 1 else '.'
s = Site('alley-stairs')
s.add_view(f'{SRC}/IMG_8107.jpg', [((832, 730), (1133, 756)), ((905, 1305), (1311, 2040)), ((432, 1168), (200, 1729)), ((960, 528), (1360, 333)),
           ((700, 700), (840, 658)), ((362, 1250), (33, 1911))], dict(x=0, h=1.5, z=0, yaw=0, pitch=35, f35=24), index=0)
