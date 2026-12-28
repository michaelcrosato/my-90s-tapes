# Notes

For whoever wants to change something here. What the tapes are: [README.md](README.md).

```
npm install
npm run build                    interview-tape.html, supper-tape.html and breakfast-tape.html, each with everything in one file (WebGPU only),
                                 and out/my-90s-tapes/, all three behind one menu
npm test                         the words in all ten languages, whether every shot on the labels can be got, then every control with a stand-in controller,
                                 keys, a mouse and fingers, and the menu.
                                 Needs a Chrome that has WebGPU in software: CHROME=/path/to/chrome-headless-shell
```

## What is where

| | |
|---|---|
| `src/` | The engine, one for all three. `sim.js` whoever holds the camera: looks, walks, climbs, uses things. `use.js` what is in the middle of the picture and what one could do with it, `you.js` your own hand, `things.js` everything loose, `solid.js` what one can bump into. `room.js` a place made of triangles, `yard.js` a place made of blobs, `light.js` all the light there is, `air.js` fire, steam and gas. `body.js` a person who does what he is told, `face.js` what a face does, `gait.js` feet that stay where they are put, `cook.js` hands that reach and hold, `hold.js` how a hand closes round things of every size, `limb.js` how the arm behind it is held, `splats.js` draws whatever is made of blobs, `talk.js` questions and answers. `camera.js` the camcorder (from Night Tape), `reel.js` what it records, `wanted.js` the shots on the label, `osd.js`, `menu.js` and `input.js` what is written on the picture and what one presses, `sound.js`, `attract.js` scenes for a trailer |
| `menu/` | The menu of the set: three cassettes, and the footage of whichever is chosen. `film/` and `pics/` were filmed from the tapes with `tools/film.mjs` |
| `tapes/` | What each has of its own: `tape.js` the light, the shots, what can be used and the script, `acts.js` what a cook can do, `lines.json` and `translations/` the words. `kitchen.js` is what the two kitchens share, `base.json` the words all three share |
| `data/` | The places, the people, the hand, the voices and the sounds, ready to build |
| `place/` | How the kitchen and the yard were made |
| `make-person/` | One picture in, a person out; `arms.mjs` gives somebody better arms and hands, `head/` a head that can talk |
| `person/` | The movements, and a skeleton for each of them (Microsoft Rocketbox, MIT) |
| `tools/` | `film.mjs` takes pictures without a browser, `play.mjs` plays without pictures, `shots.mjs` films every shot on the labels that way, `shot.mjs` takes pictures of the page itself, `listen.mjs` works out the sound of a scene, `when.mjs` lists what happens when, `grips.mjs` works out how a hand closes, `controls.mjs`, `menu.mjs` and `words.mjs` are the tests, `voices/` makes the voices, `sounds.py` cuts the sounds |

## The pieces

- **The kitchen** is triangles. The light of every lamp, of the sun and of the sky was worked out beforehand, light from walls and worktops too, everything shut and everything open. The page adds the lamps up and puts in what changes: shadows of whoever and whatever moves, the fire, the torch, the lamp on the camera, the open refrigerator, the television.
- **The yard** is a scan: 600,000 soft blobs (Gaussian splats), drawn in one list with the person, farthest first. A scan has its light painted on. The page knows where the sun stood, so whoever walks there throws a shadow; at night it takes the daylight off the paint and lights the blobs with the lamps there are.
- **The people** are some 58,000 blobs each on a skeleton, lit by the same lamps as the place. What they hold hangs on the hand, and the arm is worked out from where the hand has to be.
- **Hands and arms.** For bars, balls, bowls, tongs and flat things of every size it was worked out beforehand how the fingers close until their skin touches (`tools/grips.mjs`, `src/grips.json`). To take something, a person looks at all the ways there are to hold it, here and wherever it is going to be taken, and picks the one that is easiest on wrist, forearm and elbow (`Cook.best`, `Limb.cost`): people hardly ever bend a wrist by more than 20 degrees if they need not. A forearm turns along its whole length, which takes ten more bones than the skeleton has joints (`twisted` in `splats.js`, `bones` in `body.js`).
- **Faces.** 17,000 to 18,000 blobs of a head move with the face, in 28 movements (`face` in the `.json` names them). `face.js` adds them up for every picture: the lips from `voice.json`, fourteen letters a frame for how far each movement goes, and over them blinks, glances and a mood. `feels` in `tape.js` says which line goes with which mood; `temper` and `lively` in `manner` how the person is in general.
- **Feet** stand where they are put (`gait.js`). When the body has turned or moved too far from one, it takes a step, and the leg is worked out from hip and foot. Whoever has `walk` in his `manner` can go somewhere (`goes`, `steps` and `turns` in `tapes/kitchen.js`), round what stands in the way (`Floor.path` in `solid.js`).
- **Recording.** `reel.js` draws the last picture once more, without anything written over it, on a canvas of its own, and gives that and the sound to the browser's own recorder: MP4 where it can, WebM elsewhere, three minutes at the most. The film stays in the browser until somebody saves it.
- **How much a picture costs.** `LEVELS` in `app.js` are the steps, from half a picture with one exposure to sixteen exposures. A short test picks one before the tape starts (`trial`), and from then on it goes up or down with the time a picture takes (`pace`). What can be turned down: exposures, the size of the picture and of the window's canvas, how much of the light is worked out anew for every picture (`Place.freshen`), and half of the yard's blobs. *Settings, How fast it runs* says all of it in numbers, to be copied.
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
| `feels` | which mood goes with which line: `{ sly: 'a_who a_ceiling2', ... }` |
| `wanted` | the shots on the label: `{ name: [seconds, (look, sim) => is it in the picture?] }`; their words are `want.<name>`, and `tools/shots.mjs` has a way to film each |
| `tours` | walks for when nobody has the camera |
| `fresh`, `happens`, `now` | what it remembers, and what follows from what |

Another act is a function that yields until it is done (`tapes/*/acts.js`):

```js
export function* lift(c) {
  // all the ways to hold it: a slanting grip on a bar 11 mm thick, turned about that bar; the hand picks one that suits it on the hob and up in the air
  const { M } = c.things.pan, up = panAt(0, 0.2)
  const ways = c.round(R, hold('slant', 0.011), V(0, 0.061, 0.262).applyMatrix4(M), V(0, 0, -1).transformDirection(M), V(0, -1, 0), 5.2, 27)
  yield* c.take(R, 'pan', ways, 0.65, 0.05, [up])                       // which hand, what, how, seconds, how high the hand goes on the way, where it will be taken
  yield* c.carry('pan', (t, k) => panAt(0, 0.2 * Math.sin(Math.PI * k)), 1.2)   // where the pan is, from start (k = 0) to end (1); hand and arm follow
  c.drop('pan', panAt())
  yield* c.rest(R)
}
```

`tools/play.mjs` says what a way costs: `D.who.strain(1, way)` is 0.1 for one that nobody would notice, and more than 2 for one that hurts to look at. If every way does, move the thing: the handle of a pan that points straight at the cook can't be held.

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

The photo shows the whole person from the front, arms a little away from the body. `run.sh` makes both cooks from `photos/`.

A picture of a whole person shows hands a few dots wide, and that is what they look like up close. So everybody here has the forearms and hands of one of my-gecam's people, whose hands were pictures of their own; and so does whoever holds the camera, sleeve and all (`data/*/hand.*`). Each of these starts from what `person.py` has made, not from a file that has been through it already:

```
export GECAM=../my-gecam; N="node --experimental-strip-types --no-warnings make-person/arms.mjs"
$N data/supper/cook pilot_white_shirt hem=-0.17 dark=1 tone=210,153,128
$N data/breakfast/cook nurse hand=woman_wool_coat cut=1.16 hem=-0.17 dark=1 tone=222,166,140
$N data/interview/man guard_red_beret wide=0.95 tone=200,142,124
$N data/interview/woman woman_pink_blouse from=wrist tone=205,152,134
$N new data/supper/hand woman_cardigan sleeve=1        # breakfast: lumberjack, interview: man_denim_jacket
node tools/grips.mjs                                   # and how such a hand closes
```

The skin of such an arm is marked (`part` 4 in the file), so that light treats it with more care than cloth: the limb beside it throws its shadow on it from close by, as in the crook of an elbow, and where it goes into a sleeve it gets dark and no sun reaches it (`reach` in `src/light.js`).

### A head that can talk

Up close such a head falls apart, because the picture of a whole person shows a face eighty dots wide. `make-person/head/` makes it again from a close picture, and gives it eyeballs, teeth and the movements of a face. It starts from the people as they were before (`PEOPLE`), takes some 15 GB of downloads (`HEADS`), and needs no graphics card, only an hour or so for each picture.

```
export HEADS=/somewhere/big PEOPLE=/people/with/their/old/faces; cd make-person/head
python get.py                                          # LAM, ICT-FaceKit and the rest; FLAME you have to ask its makers for
python picture.py cut; python picture.py text; python picture.py unet; python picture.py vae ray dot man woman      # faces.json says what to draw
python head.py shape ray; python place.py ray          # these two with torch 2.7
python head.py make ray; python label.py ray; python ict.py ray
python pack.py ray                                     # writes HEADS/out/people/supper/cook.*
```

[LAM](https://github.com/aigc3d/LAM) turns the close picture into a head of blobs. [ICT-FaceKit](https://github.com/ICT-VGL/ICT-FaceKit)'s face is fitted to it, and lends it its movements, teeth, gums and tongue. `build.py` lays a closed skin of small round plates under the soft blobs, close together at the eyes and the mouth, and keeps the old hair, ears and neck; `HOW` has what is different for everyone. `picture.py` wants RealVisXL V5.0 Lightning in `HEADS/realvisxl`, in the form diffusers reads.

LHM hangs its people on SMPL-X, a body model for non-commercial use that may not be passed on. With a `rig` file `person.py` pulls one of Rocketbox's bodies over the blobs, joint by joint, and every blob takes its bones from there, so nothing in `data/` is SMPL-X's. LAM does the same with a head called FLAME. Never commit `make-person/weights/`, `make-person/out/` or what lies in `HEADS`: those hold parts of them. Both still use those models while they work, so ask somebody who knows before people made this way are used to sell something.

## Another line

Write it into `tapes/<tape>/lines.json` (what is read) and `tools/voices/<tape>.json` (what is spoken, and how), then:

```
ENGINE=../my-gecam node tools/voices/say.mjs breakfast FOLDER         # speaks what is missing in FOLDER
python3 tools/voices/pack.py breakfast FOLDER                         # writes data/breakfast/voice.*, with how far the mouth is open
AUDIO2EXP=FOLDER python3 tools/voices/lips.py breakfast               # and the lips for every line (LAM_Audio2Expression; the script says what it needs)
```

Until then a line lasts as long as it takes to read, and without `lips.py` the mouth only opens and closes.

## The menu again

`menu/` is the page all three hang on: `page.html`, `page.css`, `page.js`, its words in ten languages, the letters on the cassettes, and nine seconds of each tape. `npm run build` puts it together in `out/my-90s-tapes/`, where each tape has a row more in its own menu, back to the others. `node tools/menu.mjs` tries it with keys, a mouse, fingers and a controller, in both directions, and takes pictures of it at the sizes that matter.

## Not known

- How fast they run on a real graphics card: they were made on a computer without one. If one is slow, or fast, *Settings, How fast it runs, Copy* gives the numbers that would help. The yard is the heaviest of the three.
- How the DualSense's tilt, triggers, light bar and loudspeaker feel. They were tried with a stand-in only.

Whose work is in it: [CREDITS.md](CREDITS.md).
