# Depth Anything V2 Small, vendored for /campor/

The depth generator. A 25M-parameter monocular depth model; it returns relative
inverse depth (bigger is nearer), which is exactly the quantity a lens's blur
is linear in.

| File | Source | Used on |
|------|--------|---------|
| `depth-anything-v2-small-q4.onnx` | huggingface.co/onnx-community/depth-anything-v2-small, `onnx/model_q4.onnx` | WebGPU |
| `depth-anything-v2-small-int8.onnx` | same repository, `onnx/model_quantized.onnx` | WebAssembly |

A device downloads one of the two, once; it is kept in Cache Storage under the
`campor-lib-*` cache, which app updates do not clear.

Model: Depth Anything V2 (Yang et al., 2024), Small variant, Apache License 2.0
(https://huggingface.co/depth-anything/Depth-Anything-V2-Small). Input is
normalised with ImageNet mean and std, sides a multiple of 14.

Not `q4f16` or `fp16`: on WebGPU both run without an error and return all
zeros (or noise, depending on the GPU), because the backbone's activations
overflow half precision. `q4` keeps 4-bit weights and float32 arithmetic,
and matches the CPU model's output (correlation 0.998).
