# Chiki XR: rules for every change to this repo

This repo is Sean's set of Quest-browser apps, served by GitHub Pages at https://shawnchiki.github.io/xr/.
The launcher (`index.html`) is how he sees what's new from the headset, so every push keeps it accurate.

## Every push

1. **Commit message first line = what's new, in plain words.** It is shown word for word on the launcher card
   and in the "Just changed" banner. Format: `<App name> vX.Y: <what changed, the part he'll notice first>`.
   Keep it to one readable sentence or two; extra detail goes in the commit body.
   One app per commit where possible, so each card shows its own change.
2. **New app → add a card to `index.html`** in the column that fits:
   - **Games**: something you play to win, race, chase or score (`.col.games`)
   - **Modeling Tools**: something you make geometry, terrain, lines or designs with (`.col.tools`)
   - **Toys & Sims**: open-ended play, simulations, things that run on their own (`.col.toys`)
   Card markup: `<a class="card" href="folder/"><b>App Name</b><span class="blurb">One line on what you do in it</span></a>`.
   Order inside a column doesn't matter; the page sorts newest first.
   If no column fits, ask Sean before adding a new one.
   If phones can join the game too, add `<span class="xplay">Phone + Quest</span>` after the blurb, and add it to the
   **Multiplayer · Multiplatform** section of the Chiki Games launcher (`games` repo, see its CLAUDE.md).
   A new **Modeling Tools** app also gets a card in the "In the headset" section of the Design Tools page (`games` repo, `tools/index.html`).
3. **Every app page loads `updated.js`** just before `</body>`:
   `<script src="../updated.js"></script>` for an app in its own folder, `<script src="updated.js"></script>` for a top-level `.html`.
4. **Times are Toronto time (ET).** `updated.js` handles this (`America/Toronto`); keep it that way.
5. Dates and "what's new" come from git history automatically. Never hand-write dates in the launcher.
6. **Multiplayer (PeerJS) apps load `turn-config.js` in `<head>`**, before any connection is made:
   `<script src="../turn-config.js"></script>` (own folder) or `<script src="turn-config.js"></script>` (top-level `.html`).
   It adds Sean's ExpressTURN relay to every WebRTC connection so players on different wifi or cellular data can connect,
   and drops the dead Open Relay servers. Don't hand-roll TURN logins inside apps; edit `turn-config.js` instead
   (the `games` repo has a matching copy, keep both the same).

## Apps built from source files

Some apps keep their code in small files under `<app>/src/` (plus shared pieces in `shared/`, such as Shawn's fonts in
`shared/fonts.css`), so a session reads only the part it's changing. For those apps:

- **Read `<app>/MAP.md` first**, then open only the file you need.
- **Never edit `<app>/index.html` by hand.** Edit the files in `src/` or `shared/`, then run
  `python3 tools/build_app.py <app>` from the repo root and push the rebuilt `index.html` with your source changes.
- Moving code between files without changing it must rebuild to a byte-identical `index.html`; check with `cmp`.
- If someone else pushed to the same app meanwhile, merge their `src/` changes, then rebuild.
- A push that changes nothing a visitor sees has no version in its first line (`<App name>: <what changed>`), so it
  doesn't appear as an update.

Apps built this way: `parkour-paradise` (tests: `python3 parkour-paradise/dev/smoke.py`), `chiki-kit-alpha` (its tests: `python3 chiki-kit-alpha/dev/smoke.py` after rebuilding, must print OK).
**ChikiMovieMagic** is built this way too (`src/page.html` plus `src/captions/`, which is switched off and can be skipped):
read `chiki-movie-magic/MAP.md` first; it also covers its tests (`dev/smoke.py`) and its Updates list (`dev/changes.py`).
**Rampsmith** too (since Dec 2026): read `rampsmith/MAP.md` first; its structural check is `python3 rampsmith/dev/check.py`.
**Sanuk Site** (first called Postcard Park) is a separate copy of ChikiMovieMagic (its Build phase plus places from Shawn's photos), also one big `index.html`
edited directly. The two are meant to drift: a change in one is never copied to the other unless Shawn asks.
Read `sanuk-site/MAP.md` first; it covers adding a place from a photo (`dev/place_tool.py`), its tests (`dev/smoke.py`) and its Updates list.
`shared/kit/` holds the menu, controller, link and players code those apps share (with the Classic and Bubbly looks);
a change there reaches every app that includes it, so rebuild and check each of them.

## What a change hits

Check these before you push a change to a shared file (found by searching the repo, Dec 2026; search again if in doubt):

| If you change | It reaches |
|---|---|
| `updated.js` | every app page and the launcher (38 pages) |
| `turn-config.js` | every multiplayer app (22 pages); the `games` repo keeps a matching copy |
| `suggest.js` | Chiki Kit, Chiki Logs, Puffery, Squiggle Bender |
| `shared/kit/windows.js`, `shared/fonts.css`, `tools/build_app.py` | Chiki Kit and Parkour Paradise (rebuild both and run their tests) |
| the rest of `shared/kit/` | Chiki Kit only, for now (Parkour Paradise has its own copies of `canvas.js` and `controllers.js`) |
| `edgewise/core.js` | the Edgewise app and Chiki Kit (both load it live) |

Copies that do **not** follow each other: Ply Grammar holds its own pasted copy of the Edgewise core; Puffery holds its own
copy of the kit's menus and controllers; ChikiMovieMagic and Sanuk Site each have their own menus, and Sanuk Site is a copy of
ChikiMovieMagic meant to drift. A fix in one of these reaches the others only if you make it there too (ask Shawn first for
the ChikiMovieMagic / Sanuk Site pair). `postcard-park/` only sends old links on to `sanuk-site/`.

The **Jukebox** (`chiki-movie-magic-jukebox/index.html`, edited directly) holds its own copy of ChikiMovieMagic's song code: a new song
in the app needs copying there too. It plays the human songs from `chiki-movie-magic/human/`.

## Launcher look

Memphis / postmodern: cream paper, thick black outlines, hard offset "slab" shadows, bright pink / yellow / teal / cobalt / violet,
confetti background, floating 3D shapes. Chiki Games (phone) has its own different look; don't copy one into the other.
The button bar at the top links to Chiki Games (https://shawnchiki.github.io/games/) and Design Tools
(https://shawnchiki.github.io/games/tools/); keep it on every launcher, each in its own site's style. Keep it informative and uncluttered: name, one-line blurb, when, what's new. No extra stats.
