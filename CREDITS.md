# Credits

What in this repository, and in the pages built from it, is somebody else's work.

| What | Whose | Licence | What was done to it |
|---|---|---|---|
| The kitchen (`data/breakfast/room.bin`, `data/supper/room.bin`) | ["Country Kitchen"](http://www.blendswap.com/blends/view/42851) by Jay-Artist, in the version from [Benedikt Bitterli's rendering resources](https://benedikt-bitterli.me/resources/) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | Taken apart so that its doors and drawers open, some furniture taken out and other put in, new materials and pictures, new light |
| Things in the kitchen (same files) | [Poly Haven](https://polyhaven.com): `bananas`, `boombox`, `fancy_picture_frame_01`, `food_apple_01`, `hanging_picture_frame_02`, `jug_01`, `lemon`, `long_life_food`, `painted_wooden_cabinet`, `painted_wooden_stool`, `potted_plant_04`, `standing_picture_frame_02`, `vintage_cabinet_01`, `wall_clock`, `wicker_basket_01`, `wooden_cutting_board`, `yellow_onion` | [CC0](https://polyhaven.com/license) | Fewer triangles, smaller pictures |
| Telephone | [Alice Solo](https://sketchfab.com/3d-models/863608d05c8447559a4ebabae007c8c1) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Smaller pictures; by way of my-gecam, like everything down to the sounds |
| Broom | [Sunbox Games](https://sketchfab.com/3d-models/a5f8e45f2984474dac5764370dfd7dac) | CC BY 4.0 | As above |
| Bin | [Farkas Interactive](https://sketchfab.com/3d-models/706d4b79f41f48df95f99e5f4e4a1558) | CC BY 4.0 | As above |
| Television | [MIKE VFX27](https://sketchfab.com/3d-models/4e80021c1304414a8c03250e359c87e9) | CC BY 4.0 | As above, and it shows what the camera films |
| The rail yard (`data/interview/yard.bin`) | "Train" from [Tanks and Temples](https://www.tanksandtemples.org): Arno Knapitsch, Jaesik Park, Qian-Yi Zhou and Vladlen Koltun, *Tanks and Temples: Benchmarking Large-Scale Scene Reconstruction*, 2017; in the 3D version made with 3D Gaussian Splatting (Bernhard Kerbl, Georgios Kopanas, Thomas Leimkühler and George Drettakis, 2023) | [CC BY 4.0](https://tanksandtemples.org/license) (the photographs) | Trimmed, turned, cleaned up and packed smaller; a cone and a signal disc cut loose |
| Lantern (same file) | [CKModels](https://sketchfab.com/3d-models/de640c71b7034669b723c167b0189c9a) | CC BY 4.0 | Smaller pictures |
| Flask (same file) | [Konstsntin](https://sketchfab.com/3d-models/58913c76400144b7a72beb38502dc410) | CC BY 4.0 | Smaller pictures |
| Newspaper (same file) | [kruchu](https://sketchfab.com/3d-models/c9417cf7f9ac48c1bc597ed705ef09ba) | CC BY 4.0 | Smaller pictures |
| Drum (same file) | [Sunbox Games](https://sketchfab.com/3d-models/c879b42696634752892c7f5e747c4ae4) | CC BY 4.0 | Smaller pictures |
| Crate, toolbox, canister (same file) | [Poly Haven](https://polyhaven.com): `wooden_crate_01` (James Ray Cock), `metal_toolbox` (Mateusz Sadek), `metal_jerrycan` (Sean Buckley) | [CC0](https://polyhaven.com/license) | Smaller pictures |
| Chairs (`data/kitchen/sounds.mp3`) | [MaxDemianAGL](https://freesound.org/s/120178/) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | Cut |
| Telephone receiver (same file) | [CGEffex](https://freesound.org/s/94175/) | CC BY 3.0 | Cut |
| Crow (`data/yard/sounds.mp3`) | [InspectorJ](https://freesound.org/s/418262/) | CC BY 3.0 | Cut |
| Creaking iron (same file) | [qubodup](https://freesound.org/s/219587/) | CC BY 3.0 | Cut |
| Lighter (same file) | [harrybates01](https://freesound.org/s/241290/) | CC BY 3.0 | Cut |
| All other recorded sounds (both files) | [freesound.org](https://freesound.org), as my-gecam's `library/index/sounds.json` lists them | CC0 | Cut |
| Arms and hands of everybody, and of whoever holds the camera (`cook`, `man`, `woman` and `hand` in `data/`) | [my-gecam](https://github.com/michaelcrosato/my-gecam)'s people `pilot_white_shirt`, `nurse`, `woman_wool_coat`, `guard_red_beret`, `woman_pink_blouse`, `woman_cardigan`, `lumberjack` and `man_denim_jacket`, made on Rocketbox bodies | MIT | Cut off, fitted to the people here, in the colour of their skin |
| How the fingers close (`src/grips.json`) | Worked out with my-gecam's `grip.ts` | [Apache 2.0](https://github.com/michaelcrosato/my-gecam/blob/main/LICENSE) | The results only; the program is not in here |
| The writing on the cassettes (`menu/fonts/pen.woff2`) | "Covered By Your Grace", copyright (c) 2010 [Kimberly Geswein](https://www.kimberlygeswein.com) | [SIL Open Font License 1.1](https://openfontlicense.org) | Only the letters needed, under another name |
| Teeth, gums and tongue, and how a face moves (`cook`, `man` and `woman` in `data/`) | [ICT-FaceKit](https://github.com/ICT-VGL/ICT-FaceKit), USC Institute for Creative Technologies | MIT, below | Fitted to the four faces, turned into blobs, 28 movements out of 53 |
| Skeletons, bodies and movements (`person/`, and in `data/`) | [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) | MIT, below | Fitted to the people here, cut and packed smaller |

Made with, and not in here:

- The pictures of the people, of their faces and of the food: RealVisXL V5.0 Lightning, an image model.
- The people in 3D: [LHM](https://github.com/aigc3d/LHM) (Alibaba, Apache 2.0), which works with the [SMPL-X](https://smpl-x.is.tue.mpg.de) body model (Max Planck Institute for Intelligent Systems, for non-commercial use). `make-person/setup.py` downloads what it needs of both to your computer. Nothing of SMPL-X is in this repository: every blob is hung on a Rocketbox skeleton instead. Never commit `make-person/weights/` or `make-person/out/`, which do hold parts of it.
- Their heads: [LAM](https://github.com/aigc3d/LAM) (Alibaba, the program Apache 2.0, [its weights](https://huggingface.co/3DAIGC/LAM-20K) CC BY 4.0), which works with the [FLAME](https://flame.is.tue.mpg.de) head (Max Planck Institute for Intelligent Systems, for non-commercial use). Nothing of FLAME is in this repository either. Which part of a face is which: [face-parsing](https://huggingface.co/jonathandinu/face-parsing) by Jonathan Dinu, on NVIDIA's SegFormer. Where the head is: [VGGHeads](https://github.com/KupynOrest/head_detector).
- The shapes of the lips for every line: [LAM_Audio2Expression](https://github.com/aigc3d/LAM_Audio2Expression) (Alibaba, Apache 2.0).
- The voices: [Chatterbox](https://github.com/resemble-ai/chatterbox) Turbo by Resemble AI (MIT), run by [my-gecam](https://github.com/michaelcrosato/my-gecam)'s tools.
- The light in the kitchen: [Blender](https://www.blender.org) Cycles.
- The two songs on the boombox: [ACE-Step](https://github.com/ace-step/ACE-Step-1.5) 1.5, a model that makes music, by way of my-gecam.
- Drawing: [three.js](https://threejs.org) (MIT), which `npm install` fetches and the built pages contain.

## Microsoft Rocketbox Avatar Library, and ICT-FaceKit

MIT License

Copyright (c) 2020 Microsoft

Copyright (c) 2020 USC Institute for Creative Technologies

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
