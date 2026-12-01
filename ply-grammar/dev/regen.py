import re
exec(open('diag.py').read())
h=open('head.html').read()
h=re.sub(r'\n      <svg class="dg".*?</svg>','',h,flags=re.S)
for k,v in D.items():
    a=f'<h3>{k}</h3>';assert h.count(a)==1,k;h=h.replace(a,a+'\n      '+v)
open('head.html','w').write(h)
d='/tmp/claude-0/-home-claude/f3d32ac7-29d5-57b3-96d3-496098c93dbf/scratchpad/'
pre=open('pre.js').read().split('\n');pre='\n'.join(pre[:4])+'\n/*@@ENGINE-START*/\n'+'\n'.join(pre[4:])
CL='<script src="https://cdn.jsdelivr.net/npm/clipper-lib@6.4.2/clipper.js"></script>';assert CL in h
h=h.replace(CL,'<script id="clipperSrc">'+open('clipper.min.js').read().replace('</script','<\\/script')+'</script>')
import datetime,zoneinfo
BUILT=datetime.datetime.now(zoneinfo.ZoneInfo('America/Toronto')).strftime('%b %-d, %Y')
JS=pre+open('geom.js').read()+open('ew.js').read()+open('eng.js').read()+open('post.js').read()+open('draw.js').read()+open('lock.js').read()+open('kitctl.js').read()+open('net.js').read()+open('av.js').read()+"\nconst PG_BUILT='"+BUILT+"';"+open('kit.js').read()
h=h.replace('</style>',open('kit.css').read()+'</style>',1)
html=h+'<script type="module">\n'+JS+'</script>\n'
open('/home/claude/ply-grammar.html','w').write(html);open('m.mjs','w').write(JS)
