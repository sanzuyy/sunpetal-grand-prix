# Sunpetal Grand Prix

![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/sanzuyy/sunpetal-grand-prix/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/sanzuyy/sunpetal-grand-prix/reward.svg)

A complete top-down kart racer that plays offline in a desktop browser from
static files. Built for the make.fun bounty
[Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

Eight karts — you plus seven named rivals with their own racing lines,
overtaking nudges and rubber-band pace — line up on a two-wide grid, launch
on a three-light countdown (hold the gas at the last beep for a rocket
start), and race three laps. Drift through corners to charge a blue, then
orange, drift boost; grass slows you right down; rivals bump and shove.

Item boxes line every circuit and hand out five original items, weighted by
race position: **Turbo Pepper** boost, **Banana Peel** hazard, **Bubble
Shield**, **Homing Acorn** that chases the kart ahead, and a rare **Comet
Star** that makes you fast and untouchable.

Three hand-built spline circuits — Sunpetal Circuit through the flower
meadows, Harbour Hairpins, and Ember Canyon GP — with kerbs, a chequered
start line, a start gantry, and procedurally scattered trees, blossom,
bushes and rocks. The HUD shows position and lap, race clock and best lap, a
live minimap, speedometer, held item and drift-charge bar. Results rank all
eight racers with times and cup points that carry across the three tracks.

Every sound is synthesized with WebAudio: engine pitch following speed,
drift-boost chimes, item pickups, slips, countdown beeps, a finish fanfare
and a marimba music loop.

## Play

Serve the folder and open the game:

    node serve.ts
    # then open http://localhost:8080

Controls: arrows / WASD drive, Shift or Space drift, E or Ctrl use item,
M mute, P pause. Touch buttons appear on coarse-pointer devices. On the
title screen, 1/2/3 or ←/→ pick a track and Enter starts.

## Entry program

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
