#!/usr/bin/env python3
"""Makes shared/movie-songs.js from ChikiMovieMagic: its song library, its tempo stretch and its way of putting sound in an MP4.
Run it again after adding songs to ChikiMovieMagic, then push the new file: python3 tools/movie_songs.py"""
import pathlib
R = pathlib.Path(__file__).resolve().parent.parent; T = (R / 'chiki-movie-magic/src/page.html').read_text()
def cut(a, b, start=0):
    i = T.index(a, start); return T[i:T.index(b, i)]
songs = cut('// ---- background songs: ten little tunes', "// ---- songs you've used:")
simple = cut("    const S = SONGS[i], sr = 44100, beat = 60/S.bpm", '  })();\n  songBufs.set(i, p); return p;')
human = cut('const HUMAN = ', '\nfor (const [name, f, by] of HUMAN)') + '\n' + cut('for (const [name, f, by] of HUMAN)', '\n') + '\n'   # (songs people made: their files stay in chiki-movie-magic/human)
stretch = cut('function wsola(x, f){', '// a newer take of the same voice')
sound = cut('function ascFor(sr, ch){', 'const opusHead = ')
out = """// Made by tools/movie_songs.py from ChikiMovieMagic. Don't edit it here: change the songs there and run the script again.
const clamp = (v,a,b) => v<a?a:v>b?b:v, outBus = ctx => ctx.destination, exporting = null, requestUI = () => {}, fmtTime = s => Math.round(s) + ' s';
let acx = null; const ac = () => acx || (acx = new (window.AudioContext || window.webkitAudioContext)());
""" + songs + 'async function renderSimple(i){\n' + simple + '}\n' + human + stretch + sound + """
const renderAny = S => S.compose ? renderSong(S) : renderSimple(SONGS.indexOf(S));
export { SONGS, MOODS, renderAny, renderSong, wsola, encodeSoundTrack, ac };
"""
(R / 'shared/movie-songs.js').write_text(out); print('shared/movie-songs.js:', len(out) // 1024, 'KB,', out.count('compose'), 'songs with a score')
