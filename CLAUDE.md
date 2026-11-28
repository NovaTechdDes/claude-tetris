# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running the game

No build step or dependencies. Open directly or serve with any static server:

```bash
open index.html                  # macOS direct open
python3 -m http.server 8000      # then visit http://localhost:8000
```

## Architecture

Three files, no framework, no bundler:

- **`index.html`** — DOM structure: `<canvas id="board">` (300×600px) for the playfield, `<canvas id="next-canvas">` (120×120px) for the preview, sidebar HUD (`#score`, `#lines`, `#level`), skin selector `#skin-select`, theme toggle `#theme-toggle`, and three overlays: `#start-overlay` (start screen + records), `#pause-overlay` (pause menu), `#overlay` (GAME OVER + records table/name form `#go-records`).
- **`style.css`** — Dark/retro arcade theme; uses CSS variables, flexbox, and `backdrop-filter` on overlays.
- **`game.js`** — All game logic (~900 lines, `'use strict'`, no modules). Feature code lives in delimited sections at the bottom: `// ==== MENU DE PAUSA ====`, `// ==== RECORDS ====`, `// ==== SKINS ====`; the script ends with `showStartScreen()`.

### game.js internals

| Concern | Key identifiers |
|---|---|
| Board state | `board` — `ROWS×COLS` matrix; `0` = empty, `1–8` = piece color index (8 = "tuerca") |
| Piece representation | `{ type, shape, x, y }` where `shape` is a 2-D matrix |
| Rotation | `rotateCW(shape)` — transpose + reverse; `tryRotate()` applies wall kicks `[0,±1,±2]` |
| Collision | `collide(shape, ox, oy)` — checks bounds and board occupancy |
| Game loop | `loop(ts)` via `requestAnimationFrame`; `dropAccum` tracks elapsed ms against `dropInterval` |
| Line clear | `clearLines()` — iterates board bottom-up, splices full rows, prepends empty row |
| Scoring | `LINE_SCORES = [0,100,300,500,800]` × `level`; hard drop +2/cell, soft drop +1/row |
| Speed | `dropInterval = max(100, 1000 − (level−1) × 90)` ms; level = `max(gameStartLevel, floor(lines/10) + 1)` |
| Ghost piece | `ghostY()` — projects current piece down until collision; drawn at `globalAlpha = 0.2` |
| State flags | `paused`, `gameOver`, `started` (false on start screen), `animId` (RAF handle) |
| Skins | `SKINS` (retro/neon/pastel/pixel) each with `colors` + `drawBlock`; `applySkin(name)` sets `activeSkin`/`COLORS`, `body.skin-<name>`; `redrawForSkin()`; `localStorage['tetris-skin']` |
| Records | `loadRecords`/`saveRecords` on `localStorage['tetris-records']` (`{scores, bestCombo, maxLines}`, top 5); hooks `recordsOnInit`, `recordsOnClear`, `recordsOnGameOver`, `recordsAllowGameKeys` |
| Pause menu | `handlePauseKeys(e)` (P/Esc, menu nav, 150 ms resume grace), `openPauseMenu`/`closePauseMenu`; `startLevel` in `localStorage['tetris-start-level']`, applied by `init()` as `gameStartLevel` |

### Game flow

`showStartScreen()` → (Jugar) `init()` → `spawn()` → `requestAnimationFrame(loop)`. Keydown order: `recordsAllowGameKeys` → `handlePauseKeys` → game keys. Each frame: accumulate dt → auto-drop or `lockPiece()` → `draw()`. `lockPiece()` = `merge()` + `clearLines()` + `spawn()`. If `spawn()` immediately collides → `endGame()`.

## Tunable constants (top of game.js)

`COLS` (10), `ROWS` (20), `BLOCK` (30 px), `LINE_SCORES`. Piece colors live per skin in `SKINS[name].colors` (indexed 1–8). If you change `COLS`/`ROWS`/`BLOCK`, update the canvas `width`/`height` attributes in `index.html` to match (`COLS×BLOCK` and `ROWS×BLOCK`).
