# Captions (switched off)

Shawn captions his films in another app afterwards, so captions in ChikiMovieMagic are **off by default**
(APP › Settings › "Captions in the app", saved per device as `cmm.caps`). While they're off nothing here is shown:
ACTION's Captions tab becomes Mouths, EDIT has no Captions tab or caption lanes, no 3D bubbles, no flat film captions, no Caption Bench.

**Don't read or change these files unless Shawn asks about captions.** They're pasted into the page by
`tools/build_app.py` at the `// @include captions/...` lines in `../page.html`, in the same scope as everything else.

| File | What it is |
|---|---|
| `subtitles.js` | a voice line's words split into timed bits (`capEnsure`, `capPieceAt`, `editSub`) |
| `timeline.js` | ACTION › Captions › Clips timeline (`drawCapTimeline`) |
| `bubbles.js` | 3D speech bubbles (`updateSubs`, `subPool`), caption fonts, Whisper (`CAP`, `capHear`, uses `../../capworker.js`), placing them, ACTION/EDIT caption pages |
| `film.js` | flat film captions (`fc*`: script, speakers, `fcDraw`, `fcCompose` burns them into the export) |
| `bench.js` | the Caption Bench screen in EDIT on a computer (`cb*`, `#cbench`) |

Still in `page.html`: the gates (`capsOn()`, `setCaps`, `capsRails`), the caption lanes inside the EDIT timeline (`capLanes`), the voice editor's 💬 button.
Mouth shapes are not captions: they stay in `page.html` ("MOUTH SHAPES", `drawLipTimeline`, ACTION › Mouths).
