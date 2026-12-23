# The performances

`moves.bin` is baked by `tools/bake-moves.py` from two animation libraries, both released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). No credit is required; it is given gladly.

| Library | By | From |
|---|---|---|
| Universal Animation Library (Standard) | Quaternius | https://opengameart.org/content/universal-animation-library |
| Universal Animation Library 2 (Standard) | Quaternius | https://opengameart.org/content/universal-animation-library-2 |

What was changed: forty-six clips picked out, resampled at 20 a second, moved from their skeleton onto our twenty-two
bones, the hips set so our legs stand where theirs did, and the travelling taken out of the sword cuts, since the game
does that itself. Walking feet are still worked out in `js/pose.js`, so that they do not slide.
