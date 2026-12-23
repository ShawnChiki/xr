cd /home/claude/work/bg; python3 hall.py | head -1; python3 -c "
import json; P=json.load(open('hall.json')); json.dump(dict(id='x',parts=P,nopaint=[[-1.2,.9,0,1.75,.38,1.5]]),open('st/place.json','w'))"
python3 /home/claude/xr/sanuk-site/dev/bake.py st views.json 4096 | grep -v gains && python3 tv.py st
