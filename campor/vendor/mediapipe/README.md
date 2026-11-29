# MediaPipe Tasks Vision, vendored for /campor/

Lifted from `cpr/vendor/mediapipe/` (same package, same files), plus the
selfie segmenter. Used to choose the subject: which person, and where their
face is. Neither model shapes the blur; that is the depth map's alone.

| File | Source |
|------|--------|
| `vision_bundle.mjs` | npm `@mediapipe/tasks-vision`, as in `cpr/vendor/mediapipe/` |
| `wasm/vision_wasm_internal.{js,wasm}` | same package, `wasm/` |
| `blaze_face_short_range.tflite` | as in `cpr/vendor/mediapipe/` |
| `selfie_segmenter.tflite` | storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/ |

Apache License 2.0, see `LICENSE-mediapipe.txt`.
