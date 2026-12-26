# my-90s-tapes

Three short demos that look like home videos from the early 1990s. You hold the camcorder. The people in front of it look real, and none of them exists.

![Three pictures from tape: Ray at the stove with brandy burning in the pan, Dot holding out a pancake, and Ellen in front of a green locomotive](pictures/tapes.jpg)

| | | |
|---|---|---|
| **Supper Tape** | Saturday night, 1993. Ray cooks a steak and sets fire to the pan. Have the lamps turned off, and mind the smoke alarm. | [Play](https://52in1.com/lab#/g/supper-tape) · [source](kitchen-tapes) |
| **Breakfast Tape** | Sunday morning in the same kitchen. His mother Dot flips pancakes under the soot he left on the ceiling. | [Play](https://52in1.com/lab#/g/breakfast-tape) · [source](kitchen-tapes) |
| **Interview Tape** | A rail yard in 1991, by day and at midnight: its watchman, and a train driver's granddaughter. | [Play](https://52in1.com/lab#/g/interview-tape) · [source](interview-tape) |

They need WebGPU, the browser's newer way of using the graphics card: an up-to-date Chrome or Edge on a computer with a graphics card, or a recent phone. Controller, mouse and keys, or two thumbs, in ten languages. Leave one alone for ten seconds, and it films by itself.

## How it's done

- **The people** each began as one picture from an image generator. A second model turned that picture into some 38,000 soft blobs of colour in the shape of a person (Gaussian splats). Here they get a skeleton, a mouth that follows the voice, and hands that find their own way to the pan.
- **The places.** The rail yard is a 3D scan, made of the same kind of blobs. The kitchen is an ordinary 3D model whose light was worked out beforehand, one lamp at a time, so the page can switch the lamps and add the light of a fire.
- **The camera.** All of it is then filmed: several exposures for every picture, what the lens does to them, the sensor, and the tape. The camcorder comes from [Night Tape](https://github.com/michaelcrosato/my-90s-tokyo-racer). Switch it off in the menu to see the difference.

## Build one

```
cd kitchen-tapes          # or interview-tape
npm install
npm run build             # one HTML file for each tape, with everything in it
npm test                  # every control and every line; needs CHROME=/path/to/chrome-headless-shell
```

The README in each folder says what is where, how to give somebody something else to do, and how to make another person from a picture.

## Whose work is in it

[CREDITS.md](CREDITS.md) names everything that came from somebody else, and its licence. One thing to know before using people made this way in anything that is sold: the model that makes them leans on SMPL-X, a body model for non-commercial use. None of SMPL-X is in this repository, and none of it may be added.

Made by Claude Opus 5.6 for [52in1](https://52in1.com).
