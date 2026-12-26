# Credits

What in this repository, and in the pages built from it, is somebody else's work.

| What | Whose | Licence | What was done to it |
|---|---|---|---|
| The kitchen (`kitchen-tapes/data/*/room.bin`) | ["Country Kitchen"](http://www.blendswap.com/blends/view/42851) by Jay-Artist, in the version from [Benedikt Bitterli's rendering resources](https://benedikt-bitterli.me/resources/) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | Some furniture taken out and other put in, new materials and pictures, new light |
| Things in the kitchen (same files) | [Poly Haven](https://polyhaven.com): `bananas`, `boombox`, `fancy_picture_frame_01`, `food_apple_01`, `hanging_picture_frame_02`, `jug_01`, `lemon`, `long_life_food`, `painted_wooden_cabinet`, `potted_plant_04`, `standing_picture_frame_02`, `vintage_cabinet_01`, `wall_clock`, `wicker_basket_01`, `wooden_cutting_board`, `yellow_onion` | [CC0](https://polyhaven.com/license) | Fewer triangles, smaller pictures |
| The rail yard (`interview-tape/data/yard.bin`) | "Train" from [Tanks and Temples](https://www.tanksandtemples.org): Arno Knapitsch, Jaesik Park, Qian-Yi Zhou and Vladlen Koltun, *Tanks and Temples: Benchmarking Large-Scale Scene Reconstruction*, 2017; in the 3D version made with 3D Gaussian Splatting (Bernhard Kerbl, Georgios Kopanas, Thomas Leimkühler and George Drettakis, 2023) | [CC BY 4.0](https://tanksandtemples.org/license) (the photographs) | Trimmed, turned, cleaned up and packed smaller |
| Skeletons, bodies and movements (`*/person/`, and in `*/data/`) | [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) | MIT, below | Fitted to the people here, cut and packed smaller |

Made with, and not in here:

- The pictures of the people and of the food: RealVisXL V5.0 Lightning, an image model.
- The people in 3D: [LHM](https://github.com/aigc3d/LHM) (Alibaba, Apache 2.0), which works with the [SMPL-X](https://smpl-x.is.tue.mpg.de) body model (Max Planck Institute for Intelligent Systems, for non-commercial use). `make-person/setup.py` downloads what it needs of both to your computer. Nothing of SMPL-X is in this repository: every blob is hung on a Rocketbox skeleton instead. Never commit `make-person/weights/` or `make-person/out/`, which do hold parts of it.
- The voices: [Chatterbox](https://github.com/resemble-ai/chatterbox) Turbo by Resemble AI (MIT), run by [my-gecam](https://github.com/michaelcrosato/my-gecam)'s tools.
- The light in the kitchen: [Blender](https://www.blender.org) Cycles.
- Drawing: [three.js](https://threejs.org) (MIT), which `npm install` fetches and the built pages contain.

## Microsoft Rocketbox Avatar Library

MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
