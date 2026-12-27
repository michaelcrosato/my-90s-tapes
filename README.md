# my-90s-tapes

Three short demos that look like home videos from the early 1990s. You hold the camcorder, and you can go wherever you like with it: turn right round, walk through the place, open what opens, pick things up, hand them over, throw them. The people in front of it look real, and none of them exists.

![Six pictures from tape: Ray at the stove with brandy burning in the pan, Dot with a block of butter somebody has just handed her, the watchman in front of his locomotive with things standing about, an open refrigerator at night, the whole kitchen on Sunday morning, and the watchman again at midnight, by the light of a lantern](pictures/tapes.jpg)

| | | |
|---|---|---|
| **Supper Tape** | Saturday night, 1993. Ray cooks a steak and sets fire to the pan. Raid the refrigerator, turn the lamps off, watch yourself on television, and mind the smoke alarm. | [Play](https://52in1.com/lab#/g/supper-tape) |
| **Breakfast Tape** | Sunday morning in the same kitchen. His mother Dot flips pancakes under the soot he left on the ceiling. Somebody rings up. | [Play](https://52in1.com/lab#/g/breakfast-tape) |
| **Interview Tape** | A rail yard in 1991, by day and at midnight: its watchman, and a train driver's granddaughter. Walk all round the old engine, climb it, throw a stone at it, knock. | [Play](https://52in1.com/lab#/g/interview-tape) |

They need WebGPU, the browser's newer way of using the graphics card: an up-to-date Chrome or Edge on a computer with a graphics card, or a recent phone. Controller, mouse and keys, or two thumbs, in ten languages. Leave one alone for twenty seconds, and it films by itself.

## How it's done

- **The people** each began as one picture from an image generator. A second model turned that picture into some 38,000 soft blobs of colour in the shape of a person (Gaussian splats). Here they get a skeleton, a mouth that follows the voice, and hands that find their own way to the pan, or to what you hold out to them.
- **The places.** The rail yard is a 3D scan, made of 600,000 of the same kind of blobs. The kitchen is an ordinary 3D model whose light was worked out beforehand, one lamp at a time, so the page can switch the lamps and add the light of a fire, a torch or an open refrigerator.
- **What one can touch.** Everything solid is known to the page twice: once to look at, and once as shapes one can bump into. Loose things fall, roll and come to rest by a small simulation of boxes, and are lit by whatever light there is where they lie.
- **The camera.** All of it is then filmed: several exposures for every picture, what the lens does to them, the sensor, and the tape. The camcorder comes from [Night Tape](https://52in1.com/#/g/night-tape). Switch it off in the menu to see the difference.

## Build them

```
npm install
npm run build             # one HTML file for each tape, with everything in it
npm test                  # every line and every control; needs CHROME=/path/to/chrome-headless-shell
```

[NOTES.md](NOTES.md) says what is where, how to give somebody something else to do, how the places were made, and how to make another person from a picture.

## Whose work is in it

[CREDITS.md](CREDITS.md) names everything that came from somebody else, and its licence. One thing to know before using people made this way in anything that is sold: the model that makes them leans on SMPL-X, a body model for non-commercial use. None of SMPL-X is in this repository, and none of it may be added.

Made by Claude Opus 5.6 for [52in1](https://52in1.com).
