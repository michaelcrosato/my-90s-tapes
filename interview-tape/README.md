# Interview Tape

You hold a camcorder from 1991 and interview two people who look real and don't exist. [Play it](https://52in1.com/lab#/g/interview-tape).

```
npm install
npm run build        writes interview-tape.html, everything in one file (WebGPU only)
npm test             the words in all ten languages, then every control with a stand-in controller, keys, a mouse and fingers.
                     Needs a Chrome that has WebGPU in software: CHROME=/path/to/chrome-headless-shell
```

| | |
|---|---|
| `src/` | The page. `sim.js` whoever holds the camera, `talk.js` the interview, `body.js` a person who does what he is told, `splats.js` draws the blobs, `camera.js` the camcorder (from Night Tape), `input.js` controls, `menu.js` and `osd.js` what is written on the picture, `sound.js`, `attract.js` scenes for a trailer, `lines.json` and `translations/` the words |
| `data/` | The yard, the two people, the voices, ready to build |
| `make-person/` | One picture in, a person out. `setup.py` once (9 GB), then as below |
| `person/` | What `make-person/` took from my-gecam: the movements, and a skeleton for each of them (Microsoft Rocketbox, MIT) |
| `tools/` | `film.mjs` takes pictures without a browser, `controls.mjs` and `words.mjs` are the tests, `voices/` makes the voices |

## Another person

```
export ENGINE=../my-gecam                       # github.com/michaelcrosato/my-gecam, for the skeletons and movements
python make-person/person.py all photo.png anna                                    # 2.5 minutes, no graphics card needed
node --experimental-strip-types make-person/skin.mjs woman_short_blond person/rig-anna.json
python make-person/person.py look anna person/rig-anna.json                        # look at make-person/out/anna/look.png
python make-person/person.py pack anna person/moves.json person/rig-anna.json      # man.bin and man.json, the two files the page needs
```

LHM hangs its people on SMPL-X, a body model for non-commercial use that may not be passed on. With a `rig` file `person.py` pulls one of the engine's own bodies over the blobs, joint by
joint, and every blob takes its bones from there: joints and weights in `data/` are Rocketbox's, none are SMPL-X's. Never commit `make-person/weights/` or `make-person/out/`: those hold parts of it.
LHM itself still uses that model while it works, so ask somebody who knows before people made this way are used to sell something.

## Not known

- How fast it runs on a real graphics card. It takes as many exposures per picture as the card has time for (1 to 16; `I` shows what it does), and starts with 8, on a phone with 3.
- How the DualSense's tilt, triggers, light bar and loudspeaker feel. They were tried with a stand-in only.

Whose work is in it: [CREDITS.md](../CREDITS.md).
