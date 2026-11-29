# ONNX Runtime Web, vendored for /campor/

Runs the depth model in a worker, on WebGPU where the browser has it and on
WebAssembly (SIMD, threaded when the page is cross-origin isolated) where it
does not.

| File | Source |
|------|--------|
| `ort.webgpu.min.mjs` | npm `onnxruntime-web@1.22.0`, `dist/` (source map line removed) |
| `ort-wasm-simd-threaded.jsep.{mjs,wasm}` | same package, `dist/` — the one build that serves both WebGPU and WebAssembly |

MIT License, see `LICENSE-onnxruntime.txt`. To update: replace the three files
from a newer package and keep the names; bump `LIB` in `sw.js` and
`js/depth-worker.js` so phones fetch the new copy.
