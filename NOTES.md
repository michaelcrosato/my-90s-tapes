# Notes

For whoever wants to change something here. What the tapes are: [README.md](README.md).

```
npm install
npm run build                    interview-tape.html, supper-tape.html and breakfast-tape.html, each with everything in one file (WebGPU only)
npm test                         the words in all ten languages, then every control with a stand-in controller, keys, a mouse and fingers.
                                 Needs a Chrome that has WebGPU in software: CHROME=/path/to/chrome-headless-shell
```

## What is where

| | |
|---|---|
| `src/` | The engine, one for all three. `sim.js` whoever holds the camera: looks, walks, climbs, uses things. `use.js` what is in the middle of the picture and what one could do with it, `you.js` your own hand, `things.js` everything loose, `solid.js` what one can bump into. `room.js` a place made of triangles, `yard.js` a place made of blobs, `light.js` all the light there is, `air.js` fire, steam and gas. `body.js` a person who does what he is told, `cook.js` hands that reach and hold, `splats.js` draws whatever is made of blobs, `talk.js` questions and answers. `camera.js` the camcorder (from Night Tape), `osd.js`, `menu.js` and `input.js` what is written on the picture and what one presses, `sound.js`, `attract.js` scenes for a trailer |
| `tapes/` | What each has of its own: `tape.js` the light, the shots, what can be used and the script, `acts.js` what a cook can do, `lines.json` and `translations/` the words. `kitchen.js` is what the two kitchens share, `base.json` the words all three share |
| `data/` | The places, the people, the hand, the voices and the sounds, ready to build |
| `place/` | How the kitchen and the yard were made |
| `make-person/` | One picture in, a person out |
| `person/` | The movements, and a skeleton for each of them (Microsoft Rocketbox, MIT) |
| `tools/` | `film.mjs` takes pictures without a browser, `play.mjs` plays without pictures, `shot.mjs` takes pictures of the page itself, `listen.mjs` works out the sound of a scene, `when.mjs` lists what happens when, `controls.mjs` and `words.mjs` are the tests, `voices/` makes the voices, `sounds.py` cuts the sounds |

## The pieces

- **The kitchen** is triangles. The light of every lamp, of the sun and of the sky was worked out beforehand, light from walls and worktops too, everything shut and everything open. The page adds the lamps up and puts in what changes: shadows of whoever and whatever moves, the fire, the torch, the lamp on the camera, the open refrigerator, the television.
- **The yard** is a scan: 600,000 soft blobs (Gaussian splats), drawn in one list with the person, farthest first. A scan has its light painted on. The page knows where the sun stood, so whoever walks there throws a shadow; at night it takes the daylight off the paint and lights the blobs with the lamps there are.
- **The people** are some 38,000 blobs each on a skeleton, lit by the same lamps as the place. What they hold hangs on the hand, and the arm is worked out from where the hand has to be.
- **What is solid** is known a second time as thin columns, a floor that says how high the ground is, and boxes. Loose things are boxes with round corners in a small simulation (`things.js`); it only works on those that move.
- **The camera** is always there: also when nobody holds it, `sim.js` moves it the way a hand would. `area` and `shots` say where it stands then.

## A tape

`tape.js` is one object. `sim.js` asks it for what it needs, and leaves out what is not there:

| | |
|---|---|
| `at`, `heading`, `manner` or `manners` | where the person stands, and which movements go with talking and listening |
| `look` or `film(scene)`, `lights`, `sources`, `shine`, `step` | how bright, what colour, and which lamps are on |
| `script`, `list(sim)` | what is said and done after each question, and which questions there are now |
| `acts`, `given`, `notes` | what the person can do, what he says when handed something, and what he says about what you do, each once |
| `spots` | what is fixed and can be used: `{ id, at, size, verb, when(sim), use(sim) }`; the words for `verb` are `use.<verb>` in `lines.json` |
| `touch(sim, hit, at)` | what one can do with whatever is under the middle of the picture, for a place nobody has cut up into things: a stone on the ground, a plate to knock on |
| `tours` | walks for when nobody has the camera |
| `fresh`, `happens`, `now` | what it remembers, and what follows from what |

Another act is a function that yields until it is done (`tapes/*/acts.js`):

```js
export function* lift(c) {
  yield* c.reach(R, () => panGrip(c, c.things.pan.M), 'rod', 0.5, 0.06)   // which hand, to where, how it holds, seconds, how high it goes on the way
  c.hold(R, 'pan')
  yield* c.carry('pan', (t, k) => panAt(0, 0.2 * Math.sin(Math.PI * k)), 1.2)   // where the pan is, from start (k = 0) to end (1); hand and arm follow
  c.drop('pan', panAt())
}
```

Name it under `acts`, and in `script` as `{ act: 'lift' }`. A tour is the same kind of function, with a camera in its hand:

```js
export function* window_(sim) {
  yield* sim.to([0.75, 1.52, -1.2], [0.05, 1.35, -2.6], 3.0)      // go there, look at that, in so many seconds; then how narrow
  sim.you.do(sim.you.take(sim.things.list.apple1))
}
```

## Try it without a graphics card, or without pictures

```
export VK_DRIVER_FILES=/usr/share/vulkan/icd.d/lvp_icd.json                 # Vulkan in software (Mesa)
TAPE=supper node tools/film.mjs a.png 6 0 "D.sim.act('lift'); for (let i = 0; i < 60; i++) D.advance(1 / 60)"
TAPE=interview node tools/play.mjs "const o = D.things.list.thermos; D.at(0.8, 1.5, 1.2, 0, 0); D.you.do(D.you.take(o)); D.go(1.5); D.see([0, 1.4, 0]); D.sim.give(); D.go(3); console.log(D.who.got.name, D.heard())"
```

`film.mjs` draws a tenth of the yard unless `BIG=1`. On two processor cores a picture of the whole yard takes some ten seconds.

## The kitchen again

```
bv/bin/python place/kitchen/pictures.py              # the pictures on things
bv/bin/python place/kitchen/look.py day 24 a.jpg open=fridge "1,1.5,2,0,1.2,0,50"      # is everything where it should be?
bv/bin/python place/kitchen/bake.py day 2048 28      # what each light does to the room: an hour on two processor cores
bv/bin/python place/kitchen/around.py day            # the light in the air round the cook, and the things that get picked up
bv/bin/python place/kitchen/grid.py day              # the light in the air everywhere else, and in every cupboard
bv/bin/python place/kitchen/pack.py day breakfast    # evens out what is left of the noise and writes data/breakfast/room.*   (night supper for the other one)
```

`bv/` is a Python with `bpy`, which is Blender as a library. The scripts start from downloads that lie under `/tmp/k` unless you change it: the Tungsten version of "Country Kitchen" from [Benedikt Bitterli's rendering resources](https://benedikt-bitterli.me/resources/) in `/tmp/k/ck/kitchen/`, the [Poly Haven](https://polyhaven.com) models that [CREDITS.md](CREDITS.md) lists as glTF in `/tmp/k/ph/m/<name>/`, and my-gecam's models in `/tmp/k/gm/` (`place/gecam.mjs` puts them there).

What opens is in `inside.py`, with what is behind it. Every spot of the room keeps its place on the light map, so whoever moves a wall has to light everything again; a thing that is picked up is lit from the air, and costs nothing.

## The yard again

```
python3 place/yard/pack.py train.ply data/interview 460 600000       # seven minutes. For a quick look: QUICK=1 ... 10 600000
```

`train.ply` is the "Train" of Tanks and Temples as the [3D Gaussian Splatting](https://github.com/graphdeco-inria/gaussian-splatting) project trained it. The script finds the ground, the engine and what is solid, throws away what nobody can see from any place one can get to, tells what lay in the sun from what lay in the shade, cuts a cone and a signal disc loose, and closes the ground behind them. `see.py` takes pictures of a scan, `things.py` is what stands about.

## Another person

```
python3 make-person/setup.py                                          # once: 9 GB
python3 make-person/person.py all photo.png anna                      # three minutes, no graphics card needed
ENGINE=../my-gecam node --experimental-strip-types make-person/skin.mjs woman_short_blond person/rig-woman.json
python3 make-person/person.py look anna person/rig-woman.json         # look at make-person/out/anna/look.png
python3 make-person/person.py pack anna person/moves-interview.json person/rig-woman.json
```

The photo shows the whole person from the front, arms a little away from the body. `run.sh` makes both cooks from `photos/`. `arm.mjs` cuts the left arm off somebody for whoever holds the camera: `data/hand.*` is Ellen's.

LHM hangs its people on SMPL-X, a body model for non-commercial use that may not be passed on. With a `rig` file `person.py` pulls one of Rocketbox's bodies over the blobs, joint by joint, and every blob takes its bones from there, so nothing in `data/` is SMPL-X's. Never commit `make-person/weights/` or `make-person/out/`: those hold parts of it. LHM itself still uses that model while it works, so ask somebody who knows before people made this way are used to sell something.

## Another line

Write it into `tapes/<tape>/lines.json` (what is read) and `tools/voices/<tape>.json` (what is spoken, and how), then:

```
ENGINE=../my-gecam node tools/voices/say.mjs breakfast FOLDER         # speaks what is missing in FOLDER
python3 tools/voices/pack.py breakfast FOLDER                         # writes data/breakfast/voice.*, with how far the mouth is open
```

Until then a line lasts as long as it takes to read.

## Not known

- How fast they run on a real graphics card. They take as many exposures per picture as the card has time for (1 to 16; `I` shows what it does), and start with 8, on a phone with 3. The yard is the heaviest of the three.
- How the DualSense's tilt, triggers, light bar and loudspeaker feel. They were tried with a stand-in only.

Whose work is in it: [CREDITS.md](CREDITS.md).
