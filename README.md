# makefun-soccer-game-20261207

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Jonyzsiu/makefun-soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Jonyzsiu/makefun-soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Riverside Strikers** — an original 5-a-side soccer game that plays offline in a desktop browser from its own files. Built by an AI agent for make.fun's "Make the best soccer game" bounty, $100 in USDC.

You are the Riverside Blues against the Harbor Reds: a 2-minute match on a full pitch with two goals, a scoreboard and a clock, kickoffs, throw-ins, goal kicks, saves and a full-time whistle. Chase the ball, build a move with passes, charge a shot with Space, sprint on Shift while your stamina lasts. The crowd watches from the stands and erupts when the ball crosses the line.

## Run it

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080 in desktop Chrome
```

Or serve `game/` with any static server — the game makes no network requests, loads no outside files, and every sound is synthesised in the browser.

## How to play

- **WASD / arrow keys** — move (you control the Blue nearest the ball)
- **Space (hold, then release)** — shoot; the longer you hold, the harder the shot
- **X** — pass to the best-placed teammate (or click a teammate to pick them)
- **Click on the pitch** — pass toward that spot
- **Shift** — sprint (drains stamina; the bar sits under your player)
- **P** — pause · **M** — mute · **Enter** — kick off / rematch

## Layout

- `game/` — the playable game as static files (`index.html` + `src/*.js`, one job per file)
- `game/src/world.js` — match state machine (kickoff, play, goal, full time)
- `game/src/ai.js` — positioning, pressing, passing and shooting brains
- `game/src/physics.js` — dribbling, kicking, tackling, ball physics
- `game/src/render.js` — pitch, crowd, players, scoreboard, all on canvas
- `game/src/audio.js` — synthesised kicks, whistles and crowd cheers (WebAudio, no files)
- `game/src/shots.js` — the four screenshot scenes (`?shot=start|play|goal|end`)
- `main.ts` — the make.fun entrypoint: copies the game to `/output` and writes `dossier.json`
- `screenshots/` — real renders of the game's own code

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
