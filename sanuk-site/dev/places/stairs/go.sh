cd /home/claude/work/sk; python3 hall.py | head -1; python3 -c "
import json; P=json.load(open('hall.json')); json.dump(dict(id='x',parts=P,nopaint=[[-6.7,-5.3,-9,-8.6,-7,10]]),open('st/place.json','w'))"
python3 /home/claude/xr/sanuk-site/dev/bake.py st views.json 4096 | grep -v gains && python3 tv.py st
