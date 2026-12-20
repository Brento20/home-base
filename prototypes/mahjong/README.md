# Mahjong prototype

A standalone 3D test page for the daily Mahjong game, built to settle the look and feel before
the game moves into the app. It isn't part of the app build: nothing in `src/` imports it, and
lint skips this folder.

## What it does

- Twelve jade and bone tiles drop onto felt. Draw circles to wash them (Rapier physics, or the
  hand-shaped swirl), tap Deal, then flip two at a time to find pairs. Three rounds, then the
  day's tiles tumble onto the table.
- Same deal for everyone each day (it rolls at 2am Sydney time).
- The table takes its colours from home base's themes, in light and dark mode, and moves with
  the time of day. The round button top right previews every theme.

## Open it

`index.html` is one self-contained page. Its libraries (three.js 0.170, Rapier 0.19, lil-gui
0.20) load from jsdelivr, so it needs a connection. Serve the folder and open it:

```sh
npx serve prototypes/mahjong
```

## Material editor

Add `#dev` to the address, or long-press the "Mahjong" title. lil-gui loads only then. It
adjusts every jade, bone, carving, lighting and shadow setting live, shows frame rate, draw
calls and texture memory, runs a 6-second benchmark, exports and imports settings as JSON,
restores the originals, and switches to the look before the jade and bone refinement. The jade's
"Inner stone" folder holds mineral clouding, milky inclusions, density variation, internal veining,
micro-roughness, inclusion depth and tile-to-tile variation.

## Files

- `template.html`: the page, with `__FACES__` where the tile faces go. Edit this.
- `faces.json`: the 42 traditional faces as SVG (the app has the same file at `src/lib/features/mahjong/board/faces.json`).
- `make_faces.py`: draws the faces and writes `faces.json`.
- `glyphs.json`: the characters' outlines, brush (LXGW WenKai TC) and print (Noto Serif TC),
  both under the SIL Open Font License 1.1.
- `build.py`: writes `index.html` from `template.html` and `faces.json`.

```sh
python3 prototypes/mahjong/make_faces.py   # only if the faces change
python3 prototypes/mahjong/build.py
```

## Moving it into the app

Plan: the game screen loads three.js and Rapier only on its own route (Threlte and
`@threlte/rapier` are the Svelte-native route), reads the live theme tokens instead of the copied
palettes, and follows Letterbox for the daily deal, sharing, postcard challenges and the Today card.
