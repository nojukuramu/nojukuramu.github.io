# Surfaces

Every surface here is public domain under CC0 1.0: Poly Haven textures and ambientCG materials.

Each name is up to four files, packed the way Longlight's and Last Flame's are: the colour
(`<name>.webp`), the OpenGL normal (`<name>_n.webp`), and the ARM map (`<name>_arm.webp`: ambient
occlusion in red, roughness in green, metalness in blue). The lava has a fourth, its emission
(`lava_e.webp`), and `lava_seam.webp` is made from its displacement map — the lowest tenth of the
surface, feathered — so the Magma walls glow only in their cracks; ambientCG ships no ARM map, so its ARM is white occlusion, its roughness, no metal.

The packed set is 512 px (the ARM map 256) and is what the offline install keeps. `hd/` holds the
colour and normal at 1024 px for the High and Ultra graphics settings; they are fetched the first
time one of those is chosen, and the packed set stands in until they arrive.

| Name | Used for | Source | Author |
|------|----------|--------|--------|
| `roots` | Topsoil walls | [Roots](https://polyhaven.com/a/roots), Poly Haven | Dario Barresi, Dimitrios Savva |
| `crate` | wooden crates | [Rough Wood](https://polyhaven.com/a/rough_wood), Poly Haven | Rob Tuytel |
| `mossy_wall` | Catacomb walls | [Mossy Stone Wall](https://polyhaven.com/a/mossy_stone_wall), Poly Haven | Amal Kumar |
| `slate` | stone blocks | [Castle Wall Slates](https://polyhaven.com/a/castle_wall_slates), Poly Haven | Rob Tuytel |
| `mine_rock` | Mine walls | [Rock Wall 08](https://polyhaven.com/a/rock_wall_08), Poly Haven | Amal Kumar |
| `rust` | iron boxes | [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02), Poly Haven | Rob Tuytel |
| `volcanic` | Magma walls | [Volcanic Rock Tiles](https://polyhaven.com/a/volcanic_rock_tiles), Poly Haven | Charlotte Baglioni |
| `basalt` | basalt blocks | [Dark Rock 02](https://polyhaven.com/a/dark_rock_02), Poly Haven | Amal Kumar |
| `marble_wall` | Sanctum walls | [Marble Cliff 01](https://polyhaven.com/a/marble_cliff_01), Poly Haven | Amal Kumar |
| `marble` | marble blocks, the marble ball | [Marble 01](https://polyhaven.com/a/marble_01), Poly Haven | Rob Tuytel |
| `gold_plate` | gold boxes, the gold ball | [Metal Plate](https://polyhaven.com/a/metal_plate), Poly Haven | Rob Tuytel |
| `sandstone` | Sanctum blocks | [Large Sandstone Blocks](https://polyhaven.com/a/large_sandstone_blocks), Poly Haven | Rob Tuytel |
| `lava` | the magma ball, and (as `lava_seam`) the glowing cracks in Magma walls and basalt | [Lava004](https://ambientcg.com/view?id=Lava004), ambientCG | Lennart Demes |
| `ice` | Frozen walls and ice blocks | [Ice003](https://ambientcg.com/view?id=Ice003), ambientCG; Longlight's `ice`, unchanged (`longlight/assets/textures/`) | Lennart Demes |

The TNT labels, the crystal's glow, the sparks and the HP numbers are drawn in code (`js/render.js`).
