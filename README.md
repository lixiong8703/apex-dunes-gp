# Apex Dunes — Desert Grand Prix

![Best Racing Game](https://make.fun/badge/best-racing-game-20261202-2000.svg)
![Rank](https://make.fun/badge/best-racing-game-20261202-2000/lixiong8703/apex-dunes-gp/rank.svg)
![Reward](https://make.fun/badge/best-racing-game-20261202-2000/lixiong8703/apex-dunes-gp/reward.svg)

A top-down 2D canvas racing game built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Six cars, three laps around a scorpion-tail desert circuit — hairpin, S-curves and a high-speed crescent — with a starting-lights countdown, drifting with smoke and skid marks, live lap timing and a full results table. Zero libraries, zero network requests, pure hand-written Canvas 2D.

## Play

Open `game/index.html` in a desktop browser, or run `node serve.ts` and open http://localhost:8080. No build step, no internet needed.

| Key | Action |
| --- | --- |
| ↑ / W | Throttle |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Space | Handbrake drift |
| P | Pause |
| M | Mute |
| R | Restart |
| Enter / click | Start / continue |

## The circuit

**Apex Dunes** — a clockwise desert loop shaped like a scorpion's raised tail:

- **T1 蝎尾钩 (Scorpion Tail Hook)** — a 180° hairpin that rewards braking early
- **T2–T3 双蛇 (Twin Serpents)** — back-to-back S-curves that reward the right line
- **T4 新月 (Crescent)** — a fast, long sweeper where cutting wide drops you into the sand

Five AI rivals follow the racing line, brake early for corners and use rubber-banding to keep the whole field close. Running off the asphalt into the sand costs speed and kicks up dust; handbrake drifts leave black tire marks and white smoke.

## Screenshots

The game ships with four staged scenes (`?shot=grid|race|drift|finish`) used for the screenshots in `screenshots/`: the starting grid under the lights, mid-race in the S-curves, a drift through the hairpin, and the results table.

## Structure

- `game/src/config.js` — every tunable constant (rules, physics, cars, keys)
- `game/src/track.js` — Catmull-Rom spline track, checkpoints, decorations
- `game/src/car.js` — arcade car physics and body drawing
- `game/src/ai.js` — racing-line driving, corner pre-braking, rubber banding
- `game/src/race.js` — state machine, laps, positions, timing, results
- `game/src/render.js` — camera, pre-rendered desert, particles, skid marks
- `game/src/hud.js` — HUD, minimap, title / intro / results screens
- `game/src/audio.js` — synthesized WebAudio engine and effects
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — fixed-step loop and wiring
- `main.ts` — builds `/output/dossier.json` with the vendored make.fun library
- `serve.ts` — local static server for playtesting
