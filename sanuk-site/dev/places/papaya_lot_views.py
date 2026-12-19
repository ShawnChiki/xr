"""Papaya lot's other photos, lined up with the set (run after papaya_lot.py if the set changes).
Pairs: (pixel in the first photo IMG_8104, the same spot in the other photo). The camera stays on the balcony (same height,
same 13 mm lens); only where along it, which way, tilt and roll are fitted. Spots: building corners, the pink board, the graffiti."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from view_tool import Site
SRC = sys.argv[1] if len(sys.argv) > 1 else '.'          # the folder holding Shawn's originals
s = Site('papaya-lot')
s.add_view(f'{SRC}/IMG_8097.jpg', [((1245, 825), (595, 724)), ((1245, 1090), (595, 991)), ((890, 885), (216, 788)), ((890, 1090), (216, 1000)),
           ((1405, 835), (716, 724)), ((1325, 660), (612, 517)), ((1080, 1290), (552, 1155)), ((1030, 1525), (548, 1388))],
           dict(x=3, h=13.5, z=0, yaw=-40, pitch=-12, roll=0, f35=13), fix=('h', 'lf'), index=0)            # looking right, down the lane
s.add_view(f'{SRC}/IMG_8101.jpg', [((420, 1110), (888, 663)), ((150, 1098), (678, 595)), ((550, 770), (1190, 169)), ((697, 868), (1314, 414)),
           ((410, 1165), (850, 700)), ((110, 1225), (620, 700))],
           dict(x=-2, h=13.5, z=0, yaw=60, pitch=-30, roll=0, f35=13), fix=('h', 'z', 'lf'), index=1)       # looking left along the balcony
