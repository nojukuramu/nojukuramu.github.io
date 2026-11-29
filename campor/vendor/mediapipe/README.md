# MediaPipe Tasks Vision, vendored for /campor/

Lifted from `cpr/vendor/mediapipe/` (same package, same files), plus the
selfie segmenter. Used to find the person in the frame, so the subject's edge
comes from a 256-pixel mask rather than from the coarser depth map.

| File | Source |
|------|--------|
| `vision_bundle.mjs` | npm `@mediapipe/tasks-vision`, as in `cpr/vendor/mediapipe/` |
| `wasm/vision_wasm_internal.{js,wasm}` | same package, `wasm/` |
| `selfie_segmenter.tflite` | storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/ |

Apache License 2.0, see `LICENSE-mediapipe.txt`.
