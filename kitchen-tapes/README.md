# Breakfast Tape and Supper Tape

One kitchen, one weekend in October 1993, and you hold the camcorder. On Saturday night Ray sets brandy alight in the pan, on Sunday morning his mother Dot makes pancakes under the soot he left on the ceiling. Neither of them exists. Play [Supper Tape](https://52in1.com/lab#/g/supper-tape) or [Breakfast Tape](https://52in1.com/lab#/g/breakfast-tape).

```
npm install
npm run build        writes breakfast-tape.html and supper-tape.html, each with everything in one file (WebGPU only)
npm test             the words in all ten languages, then every control with a stand-in controller, keys, a mouse and fingers.
                     Needs a Chrome that has WebGPU in software: CHROME=/path/to/chrome-headless-shell
```

| | |
|---|---|
| `src/` | What both share. `sim.js` whoever holds the camera, `talk.js` questions and answers, `cook.js` hands that pick things up and arms that reach for them, `body.js` a person who does what he is told, `splats.js` draws the person, `room.js` the kitchen, `light.js` all the light there is, `air.js` fire, steam and gas, `camera.js` the camcorder (from Night Tape), `input.js` controls, `menu.js` and `osd.js` what is written on the picture, `sound.js`, `attract.js` scenes for a trailer |
| `tapes/` | What each has of its own: `tape.js` the light, the shots and the script, `acts.js` what the cook can do, `lines.json` and `translations/` the words. `base.json` and `base-translations/` are the words both share |
| `data/` | The two rooms, the two cooks, the fire and the voices, ready to build |
| `place/` | How the kitchen was furnished and lit. Blender's Python (`bpy`) works out what each lamp does to the room, one lamp at a time, so the page can switch them |
| `make-person/` | One picture in, a person out. `setup.py` once (9 GB), then `run.sh` |
| `person/` | The movements, and a skeleton for each of them (Microsoft Rocketbox, MIT) |
| `tools/` | `film.mjs` takes pictures without a browser, `shot.mjs` takes them of the page itself, `listen.mjs` works out the sound of a scene, `when.mjs` lists what happens when, `controls.mjs` and `words.mjs` are the tests, `voices/` makes the voices |

## The pieces

- **The kitchen** is triangles. The light of every lamp, of the sun and of the sky is worked out beforehand, all of it, light from walls and worktops too. The page adds the lamps up and puts in what changes: shadows of whoever moves, the fire, the lamp on the camera.
- **The cooks** are some 38,000 soft blobs each (Gaussian splats), made from one generated picture, on a skeleton. They are lit by the same lamps as the room.
- **The fire** is a small simulation of burning brandy (`place/flame.c`), played back in a loop that has no seam.
- **What is held** hangs on the hand, and the arm is worked out from where the hand has to be. A tossed pancake falls as a pancake falls.

## Another act

An act is a function that yields until it is done (`tapes/*/acts.js`):

```js
export function* lift(c) {
  yield* c.reach(R, () => panGrip(c, c.things.pan.M), 'rod', 0.5, 0.06)   // which hand, to where, how it holds, seconds, how high it goes on the way
  c.hold(R, 'pan')
  yield* c.carry('pan', (t, k) => panAt(0, 0.2 * Math.sin(Math.PI * k)), 1.2)   // where the pan is, from start (k = 0) to end (1); hand and arm follow
  c.drop('pan', panAt())
}
```

Name it in `tape.js` under `acts`, and in `script` as `{ act: 'lift' }`. Pictures of it, without a graphics card: `TAPE=supper node tools/film.mjs "a.png" 6 0 "D.sim.act('lift'); for (let i = 0; i < 60; i++) D.advance(1 / 60)"`.

## The rooms again

```
bv/bin/python place/pictures.py                     # the pictures on things
bv/bin/python place/bake.py day 2048 28             # what each light does to the room (twenty minutes on two processor cores)
bv/bin/python place/around.py day                   # the light in the air, and the things that get picked up
bv/bin/python place/pack.py day breakfast           # evens out what is left of the noise (even.c) and writes data/breakfast/room.*   (night supper for the other one)
```

They start from two downloads, under `/tmp/k` unless you change it at the top of the scripts: the Tungsten version of "Country Kitchen" from [Benedikt Bitterli's rendering resources](https://benedikt-bitterli.me/resources/), unpacked to `/tmp/k/ck/kitchen/`, and the [Poly Haven](https://polyhaven.com) models that [CREDITS.md](../CREDITS.md) lists, each as glTF in `/tmp/k/ph/m/<name>/`. `bv/` is a Python environment with `bpy` (Blender 5.3), `numpy`, `scipy` and `pillow` in it; `place/even.c` is compiled with gcc when it is first needed.

## Not known

- How fast they run on a real graphics card. They take as many exposures per picture as the card has time for (1 to 16; `I` shows what it does), and start with 8, on a phone with 3.
- How the DualSense's tilt, triggers, light bar and loudspeaker feel. They were tried with a stand-in only.

## Whose work is in it

[CREDITS.md](../CREDITS.md) says so. LHM hangs its people on SMPL-X, a body model for non-commercial use that may not be passed on. `person.py` pulls Rocketbox's bodies over the blobs instead, so nothing in `data/` is SMPL-X's. Never commit `make-person/weights/` or `make-person/out/`: those hold parts of it. LHM itself still uses that model while it works, so ask somebody who knows before people made this way are used to sell something.
