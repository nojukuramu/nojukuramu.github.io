/* vfx.js — stylized particle effect presets built on particles.js, aligned with The Magic Blades'
 * mana physics (MAGIC.md / substance.js).
 *
 * Magic circles are NEVER faked as particle sprites: every circle in the world is compiled from real
 * alchemical sigils and grammar signs and rendered by magic/magicfx.js (showCircle / drawPage).
 * This module provides pure physical & elemental particle effects — flames, volumetric lit smoke/dust,
 * ice/stone/lava 3D shards, lightning arcs, dark gravity wisps, liquid splashes, foliage/petals,
 * melee slash/parry impacts, and mana-gathering inflows that accompany real circles. */

import * as P from "./particles.js";
import { S } from "./state.js";

/* ---------------- shared sub-emitters ---------------- */
const SUB_MICRO_SPARK = {
  count: [2, 4], shape: "spark", mode: "stretched", life: [0.15, 0.28],
  size: [0.026, 0.052], speed: [1.6, 4.2], gravity: 11, drag: 1.8, stretch: 0.28,
  colorOverLife: [[0, 0xfff0b8], [0.45, 0xff8c24], [1, 0xc82806]],
  emissiveOverLife: [[0, 1.3], [1, 0.15]],
  alphaOverLife: [[0, 0.95], [0.6, 0.75], [1, 0]],
  blend: 1, coreBoost: 0.65
};

const SUB_SMOKE_PUFF = {
  count: [2, 3], shape: "smoke", mode: "billboard", life: [0.65, 1.15],
  size: [0.28, 0.52], speed: [0.35, 1.0], gravity: -0.85, drag: 2.1, wind: 0.5, curl: 0.9,
  sizeOverLife: [[0, 0.45], [0.35, 1.0], [1, 1.75]],
  colorOverLife: [[0, 0x524642], [0.5, 0x3c383e], [1, 0x34323a]],
  alphaOverLife: [[0, 0.65], [0.45, 0.48], [1, 0]],
  erosionOverLife: [[0, 0.05], [0.55, 0.3], [1, 0.92]],
  blend: 0, lit: 1.0, distort: 0.22, softRange: 0.3
};

const SUB_ICE_MIST = {
  count: [2, 3], shape: "smoke", mode: "billboard", life: [0.55, 0.95],
  size: [0.28, 0.55], speed: [0.5, 1.6], gravity: 0.25, drag: 2.5, curl: 1.0,
  sizeOverLife: [[0, 0.45], [0.3, 1.05], [1, 1.8]],
  colorOverLife: [[0, 0xc8f2ff], [0.55, 0x72c6f2], [1, 0x488cc8]],
  alphaOverLife: [[0, 0.62], [0.5, 0.4], [1, 0]],
  erosionOverLife: [[0, 0.06], [0.6, 0.35], [1, 0.92]],
  blendOverLife: [[0, 0.18], [1, 0]], lit: 0.9, distort: 0.22, softRange: 0.28
};

const SUB_WATER_RIPPLE = {
  count: 1, shape: "ring", mode: "oriented", life: [0.48, 0.78],
  size: [0.24, 0.38], speed: 0, gravity: 0, drag: 0, normal: [0, 1, 0],
  sizeOverLife: [[0, 0.25], [0.35, 1.2], [1, 2.4]],
  colorOverLife: [[0, 0xd8f8ff], [0.5, 0x5cc4f2], [1, 0x2474c2]],
  alphaOverLife: [[0, 0.8], [0.5, 0.45], [1, 0]],
  erosionOverLife: [[0, 0.05], [1, 0.72]],
  blend: 0.42, emissive: 0.22, lit: 0.35
};

const SUB_DUST_KICK = {
  count: [2, 4], shape: "plume", mode: "billboard", life: [0.6, 1.05],
  size: [0.34, 0.6], speed: [0.7, 1.8], gravity: -0.3, drag: 2.2, wind: 0.45,
  sizeOverLife: [[0, 0.5], [0.35, 1.15], [1, 1.8]],
  colorOverLife: [[0, 0xc4ae8a], [0.6, 0x9c8666], [1, 0x7e6d56]],
  alphaOverLife: [[0, 0.72], [0.45, 0.5], [1, 0]],
  erosionOverLife: [[0, 0.05], [1, 0.9]],
  blend: 0, lit: 1.0, softRange: 0.3
};

/* ---------------- preset effect library ---------------- */
export const PRESETS = {
  /* 1. Layered hearth bonfire: UV-eroding flame tongues, deep crimson tips, curling embers, volumetric lit smoke */
  campfire: {
    loop: true, prewarm: 2.0,
    emitters: [
      { // Soft warm hearth core glow
        shape: "soft", mode: "billboard", rate: 6, life: [0.45, 0.75],
        zone: { type: "disc", radius: 0.16 }, speed: [0.15, 0.45], gravity: -0.5, drag: 1.2,
        size: [0.65, 0.95], sizeOverLife: [[0, 0.65], [0.3, 1.0], [1, 0.7]],
        colorOverLife: [[0, 0xffb848], [0.5, 0xe84c0c], [1, 0x8a1604]],
        emissiveOverLife: [[0, 0.65], [0.5, 0.35], [1, 0.05]],
        alphaOverLife: [[0, 0], [0.22, 0.28], [0.75, 0.18], [1, 0]],
        blend: 0.8, softRange: 0.2
      },
      { // Volumetric directional-lit billowing woodsmoke rising off the flame tips
        shape: "smoke", mode: "billboard", rate: 9, life: [2.0, 3.3],
        zone: { type: "disc", radius: 0.24 }, vel: [0, 1.65, 0], speed: [0.25, 0.65], spread: 0.32,
        gravity: -0.45, drag: 0.65, wind: 1.05, curl: 1.65, curlFreq: 0.72, spin: [-0.65, 0.65],
        size: [0.38, 0.64], sizeOverLife: [[0, 0.36], [0.24, 0.94], [0.65, 1.48], [1, 2.2]],
        colorOverLife: [[0, 0x76645a], [0.28, 0x726e76], [0.72, 0x888692], [1, 0xa2a0ac]],
        alphaOverLife: [[0, 0], [0.18, 0.42], [0.64, 0.28], [1, 0]],
        erosionOverLife: [[0, 0.04], [0.55, 0.26], [1, 0.94]],
        blend: 0, lit: 1.0, distort: 0.28, coreBoost: 0.0, softRange: 0.32
      },
      { // Painterly anime flame tongues — rich crimson-orange exterior, golden heart, organic UV scroll & erosion
        shape: "flame", mode: "billboard", rate: 24, life: [0.5, 0.85],
        zone: { type: "disc", radius: 0.28 }, speed: [1.0, 2.1], spread: 0.3,
        gravity: -2.0, drag: 0.95, wind: 0.45, curl: 1.8, curlFreq: 1.35,
        rot: [-0.22, 0.22], spin: [-0.4, 0.4],
        size: [0.44, 0.76], sizeOverLife: [[0, 0.42], [0.18, 1.08], [0.65, 0.8], [1, 0.26]],
        colorOverLife: [[0, 0xffe48a], [0.22, 0xff8c20], [0.52, 0xd82e08], [0.82, 0x6e0e08], [1, 0x261012]],
        emissiveOverLife: [[0, 1.05], [0.35, 0.62], [0.72, 0.18], [1, 0]],
        blendOverLife: [[0, 0.68], [0.48, 0.38], [0.8, 0.0], [1, 0.0]],
        alphaOverLife: [[0, 0], [0.12, 0.92], [0.68, 0.78], [1, 0]],
        erosionOverLife: [[0, 0.03], [0.38, 0.16], [0.76, 0.56], [1, 0.96]],
        distort: 0.72, edgeGlow: 0.75, coreBoost: 0.65, softRange: 0.22
      },
      { // Rising swirling sparks & embers carried by 3D curl noise + wind
        shape: "spark", mode: "stretched", rate: 18, life: [1.0, 2.2],
        zone: { type: "disc", radius: 0.32 }, speed: [1.4, 3.2], spread: 0.85,
        gravity: -1.05, drag: 0.72, wind: 0.85, curl: 4.8, curlFreq: 1.35, stretch: 0.26,
        size: [0.03, 0.062], sizeOverLife: [[0, 0.5], [0.15, 1.1], [0.8, 0.78], [1, 0]],
        colorOverLife: [[0, 0xfff0b0], [0.35, 0xff8c22], [0.8, 0xd82806], [1, 0x6a1004]],
        emissiveOverLife: [[0, 1.45], [0.5, 0.9], [1, 0.15]],
        alphaOverLife: [[0, 0], [0.08, 0.98], [0.75, 0.88], [1, 0]],
        blend: 1, coreBoost: 0.75
      }
    ]
  },

  /* 2. Fire / Lava detonation (3-beat: flash & shockwave -> fire-to-smoke billow -> bouncing lava chunks & sparks) */
  fireball_burst: {
    emitters: [
      { // Beat 1: Crisp incandescent impact starburst
        shape: "flare", mode: "billboard", burst: 1, life: 0.2, speed: 0,
        size: 1.9, sizeOverLife: [[0, 0.25], [0.22, 1.2], [1, 0.3]],
        colorOverLife: [[0, 0xfff6d8], [0.4, 0xffaa38], [1, 0xd83208]],
        emissiveOverLife: [[0, 1.65], [0.4, 0.9], [1, 0.1]],
        alphaOverLife: [[0, 0.92], [0.45, 0.72], [1, 0]],
        spin: 2.2, blend: 1, coreBoost: 0.8, softRange: 0.18
      },
      { // Beat 1: Expanding ground-aligned fiery shockwave ring (saturated orange-crimson rim)
        shape: "ring", mode: "oriented", burst: 1, life: 0.44, speed: 0, normal: [0, 1, 0],
        size: 2.4, sizeOverLife: [[0, 0.18], [0.25, 0.92], [1, 1.55]],
        colorOverLife: [[0, 0xffd078], [0.35, 0xff5a12], [1, 0x8e1806]],
        emissiveOverLife: [[0, 1.05], [0.45, 0.45], [1, 0]],
        alphaOverLife: [[0, 0.82], [0.45, 0.56], [1, 0]],
        erosionOverLife: [[0, 0.04], [0.5, 0.26], [1, 0.94]],
        spin: 1.1, blend: 0.62, distort: 0.32, edgeGlow: 0.65, coreBoost: 0.55
      },
      { // Beat 2: Thick volumetric ground smoke crown (sunlit top, cool anime shade underside)
        shape: "plume", mode: "billboard", bursts: [{ at: 0.04, count: 22 }], life: [1.45, 2.35],
        zone: { type: "ring", radius: 0.65, radial: true }, speed: [2.2, 4.8], vel: [0, [0.5, 1.6], 0],
        gravity: -0.7, drag: 2.1, wind: 0.75, curl: 1.9, spin: [-0.9, 0.9],
        size: [0.82, 1.42], sizeOverLife: [[0, 0.42], [0.24, 1.15], [1, 2.05]],
        colorOverLife: [[0, 0x624638], [0.26, 0x3b353c], [1, 0x323038]],
        alphaOverLife: [[0, 0], [0.12, 0.78], [0.62, 0.58], [1, 0]],
        erosionOverLife: [[0, 0.04], [0.55, 0.26], [1, 0.94]],
        blend: 0, lit: 1.0, distort: 0.24, coreBoost: 0.0, softRange: 0.35
      },
      { // Beat 2: Billowing stylized fireballs cooling via blendOverLife from bright flame into dark charcoal smoke
        shape: "flame", mode: "billboard", bursts: [{ at: 0.01, count: 28 }], life: [0.95, 1.65],
        zone: { type: "hemisphere", radius: 0.42 }, speed: [2.4, 5.6], spread: 1.1,
        gravity: -2.2, drag: 2.5, wind: 0.55, curl: 3.2, curlFreq: 0.9, spin: [-1.3, 1.3],
        size: [0.76, 1.32], sizeOverLife: [[0, 0.35], [0.18, 1.15], [0.55, 1.38], [1, 1.95]],
        colorOverLife: [[0, 0xffe288], [0.18, 0xff6e18], [0.42, 0xb82208], [0.64, 0x382828], [1, 0x2e2c34]],
        emissiveOverLife: [[0, 1.25], [0.28, 0.58], [0.5, 0.08], [1, 0]],
        blendOverLife: [[0, 0.72], [0.34, 0.38], [0.56, 0.0], [1, 0.0]],
        alphaOverLife: [[0, 0.95], [0.35, 0.88], [0.7, 0.62], [1, 0]],
        erosionOverLife: [[0, 0.03], [0.4, 0.2], [0.78, 0.56], [1, 0.96]],
        lit: 0.95, distort: 0.58, edgeGlow: 0.65, coreBoost: 0.55, softRange: 0.32
      },
      { // Beat 3: High-velocity stretched sparks arcing & bouncing off terrain into micro-sparks
        shape: "spark", mode: "stretched", bursts: [{ at: 0.02, count: 44 }], life: [0.65, 1.35],
        zone: { type: "hemisphere", radius: 0.3 }, speed: [5.5, 13.0], vel: [0, [2.0, 5.2], 0],
        gravity: 16, drag: 0.85, curl: 2.2, stretch: 0.28,
        size: [0.04, 0.082], sizeOverLife: [[0, 1.15], [0.65, 0.82], [1, 0]],
        colorOverLife: [[0, 0xfff4c8], [0.25, 0xffaa38], [0.65, 0xe8380a], [1, 0x721204]],
        emissiveOverLife: [[0, 1.5], [0.5, 0.95], [1, 0.15]],
        alphaOverLife: [[0, 1], [0.75, 0.88], [1, 0]],
        blend: 1, coreBoost: 0.75,
        collide: { bounce: 0.52, friction: 0.74 }, onCollide: SUB_MICRO_SPARK
      },
      { // Beat 3: 3D cel-shaded volcanic basalt & glowing molten magma chunks tumbling & bouncing into smoke
        mesh: true, bursts: [{ at: 0.02, count: 16 }], life: [1.15, 1.95],
        zone: { type: "hemisphere", radius: 0.35 }, speed: [4.0, 9.0], vel: [0, [3.0, 6.2], 0],
        gravity: 17, drag: 0.25, spin: [5, 14], metallic: 0.25,
        size: [0.15, 0.28], aspect: [[0.7, 1.25], [0.6, 1.2], [0.7, 1.25]],
        sizeOverLife: [[0, 0.6], [0.12, 1.08], [0.82, 1.0], [1, 0]],
        colorOverLife: [[0, 0xd84612], [0.35, 0x782010], [0.75, 0x382826], [1, 0x261e1e]],
        emissiveOverLife: [[0, 0.85], [0.42, 0.3], [0.8, 0.04], [1, 0]],
        alphaOverLife: [[0, 1], [0.82, 1], [1, 0]],
        collide: { bounce: 0.4, friction: 0.65 }, onCollide: SUB_SMOKE_PUFF
      }
    ]
  },

  /* 3. Ice / Rime nova (Water + inverted Fire): glacial Voronoi ring, 3D cel-lit sapphire ice shards & cold mist */
  frost_nova: {
    emitters: [
      { // Crisp icy flash
        shape: "star", mode: "billboard", burst: 1, life: 0.24, speed: 0,
        size: 1.9, sizeOverLife: [[0, 0.2], [0.22, 1.15], [1, 0.2]],
        colorOverLife: [[0, 0xe8fbff], [0.4, 0x6cd2ff], [1, 0x2270cc]],
        emissiveOverLife: [[0, 1.4], [0.5, 0.65], [1, 0]],
        alphaOverLife: [[0, 0.9], [0.5, 0.72], [1, 0]],
        spin: 1.5, blend: 1, coreBoost: 0.7
      },
      { // Ground-projected glacial Voronoi frost rings (saturated ice-blue, crisp white inner edge)
        shape: "ring", mode: "oriented", bursts: [{ at: 0, count: 1 }, { at: 0.08, count: 1 }],
        life: [0.62, 0.82], speed: 0, normal: [0, 1, 0],
        size: [2.4, 3.1], sizeOverLife: [[0, 0.14], [0.24, 0.92], [1, 1.42]],
        colorOverLife: [[0, 0xc4f2ff], [0.4, 0x42acec], [1, 0x1856a8]],
        emissiveOverLife: [[0, 0.72], [0.5, 0.28], [1, 0]],
        alphaOverLife: [[0, 0.8], [0.58, 0.52], [1, 0]],
        erosionOverLife: [[0, 0.05], [0.55, 0.3], [1, 0.94]],
        spin: [-0.7, 0.7], blend: 0.48, distort: 0.22, edgeGlow: 0.55, coreBoost: 0.55
      },
      { // 3D faceted cel-shaded glacial ice crystals erupting outward & shattering into cold mist on bounce
        mesh: true, bursts: [{ at: 0.02, count: 26 }], life: [1.0, 1.8],
        zone: { type: "cone", angle: 58, radius: 0.45 }, speed: [4.4, 9.8],
        gravity: 15, drag: 0.35, spin: [5, 14], metallic: 0.92,
        size: [0.15, 0.34], aspect: [[0.42, 0.72], [1.25, 2.25], [0.42, 0.72]],
        sizeOverLife: [[0, 0.35], [0.12, 1.15], [0.78, 0.96], [1, 0]],
        colorOverLife: [[0, 0x90e0ff], [0.42, 0x3b9ae0], [1, 0x1d5ca8]],
        emissiveOverLife: [[0, 0.26], [0.45, 0.08], [1, 0]],
        alphaOverLife: [[0, 0.96], [0.8, 0.92], [1, 0]],
        collide: { bounce: 0.42, friction: 0.65 }, onCollide: SUB_ICE_MIST
      },
      { // Swirling low directional-lit freezing mist ring
        shape: "smoke", mode: "billboard", bursts: [{ at: 0.04, count: 24 }], life: [1.15, 1.95],
        zone: { type: "ring", radius: 0.68, radial: true }, speed: [2.2, 4.8], vel: [0, [0.18, 0.75], 0],
        gravity: 0.35, drag: 2.2, wind: 0.6, curl: 1.8, spin: [-0.9, 0.9],
        size: [0.76, 1.32], sizeOverLife: [[0, 0.42], [0.28, 1.12], [1, 1.95]],
        colorOverLife: [[0, 0xd4f6ff], [0.5, 0x7ac8f4], [1, 0x4888c4]],
        alphaOverLife: [[0, 0], [0.14, 0.66], [0.65, 0.44], [1, 0]],
        erosionOverLife: [[0, 0.05], [0.55, 0.3], [1, 0.94]],
        blendOverLife: [[0, 0.16], [0.55, 0.04], [1, 0]], lit: 0.92, distort: 0.26, coreBoost: 0.0, softRange: 0.32
      },
      { // Glittering floating diamond dust stars
        shape: "star", mode: "billboard", bursts: [{ at: 0.05, count: 36 }], life: [0.85, 1.75],
        zone: { type: "sphere", radius: 1.8 }, speed: [0.5, 2.1],
        gravity: 0.32, drag: 1.8, curl: 2.4, spin: [-2.4, 2.4],
        size: [0.08, 0.2], sizeOverLife: [[0, 0], [0.15, 1.2], [0.5, 0.5], [0.75, 1.05], [1, 0]],
        colorOverLife: [[0, 0xe8fbff], [0.5, 0x72d4ff], [1, 0x2a7ce0]],
        emissiveOverLife: [[0, 1.3], [0.5, 0.85], [1, 0.2]],
        alphaOverLife: [[0, 0], [0.12, 0.95], [0.8, 0.82], [1, 0]],
        blend: 1, coreBoost: 0.75
      }
    ]
  },

  /* 4. Lightning strike (Fire = Air balanced charge): towering forked bolts, violet shockwaves, bouncing sparks */
  storm_strike: {
    emitters: [
      { // Vertical branching lightning discharges (3 rapid staggered re-strikes with crisp forks)
        shape: "bolt", mode: "vertical", bursts: [{ at: 0, count: 2 }, { at: 0.07, count: 2 }, { at: 0.14, count: 2 }],
        life: [0.11, 0.19], zone: { type: "disc", radius: 0.72 }, vel: [0, 2.5, 0], speed: 0,
        size: [0.58, 0.96], stretch: 3.1,
        sizeOverLife: [[0, 0.9], [0.35, 1.12], [1, 0.68]],
        colorOverLife: [[0, 0xd8ceff], [0.35, 0x7a58ff], [1, 0x3618bc]],
        emissiveOverLife: [[0, 1.15], [0.5, 0.7], [1, 0.12]],
        alphaOverLife: [[0, 0.9], [0.45, 0.78], [1, 0]],
        erosionOverLife: [[0, 0.02], [0.6, 0.24], [1, 0.9]],
        blend: 0.92, distort: 0.35, edgeGlow: 0.6, coreBoost: 0.65, softRange: 0.2
      },
      { // Crisp cross-star discharge flash
        shape: "flare", mode: "billboard", bursts: [{ at: 0, count: 1 }, { at: 0.08, count: 1 }],
        life: 0.17, speed: 0, size: 2.0,
        sizeOverLife: [[0, 0.35], [0.2, 1.2], [1, 0.2]],
        colorOverLife: [[0, 0xeee8ff], [0.5, 0x8c70ff], [1, 0x4224cc]],
        emissiveOverLife: [[0, 1.7], [1, 0.2]],
        alphaOverLife: [[0, 0.92], [0.4, 0.72], [1, 0]],
        blend: 1, coreBoost: 0.85
      },
      { // Twin ground-aligned ionized shockwave rings (saturated royal violet outer ring)
        shape: "ring", mode: "oriented", bursts: [{ at: 0, count: 1 }, { at: 0.09, count: 1 }],
        life: 0.42, speed: 0, normal: [0, 1, 0],
        size: [2.2, 2.9], sizeOverLife: [[0, 0.15], [0.25, 0.9], [1, 1.6]],
        colorOverLife: [[0, 0xd8ceff], [0.38, 0x7654f8], [1, 0x2e149c]],
        emissiveOverLife: [[0, 1.1], [0.5, 0.48], [1, 0.05]],
        alphaOverLife: [[0, 0.85], [0.5, 0.56], [1, 0]],
        erosionOverLife: [[0, 0.04], [0.6, 0.35], [1, 0.94]],
        blend: 0.68, distort: 0.36, edgeGlow: 0.65, coreBoost: 0.6
      },
      { // Frantic crackling high-curl electric sparks bouncing wildly off the terrain
        shape: "spark", mode: "stretched", bursts: [{ at: 0.01, count: 48 }, { at: 0.1, count: 26 }],
        life: [0.38, 0.88], zone: { type: "cylinder", radius: 0.45, height: 3.3 },
        speed: [5.5, 13.8], spread: 3.0, gravity: 13, drag: 1.4, curl: 11.5, curlFreq: 2.2, stretch: 0.34,
        size: [0.036, 0.076], sizeOverLife: [[0, 1.15], [0.6, 0.78], [1, 0]],
        colorOverLife: [[0, 0xf2ecff], [0.3, 0x9882ff], [0.7, 0x5634e8], [1, 0x261088]],
        emissiveOverLife: [[0, 1.6], [0.5, 1.0], [1, 0.2]],
        alphaOverLife: [[0, 1], [0.75, 0.88], [1, 0]],
        blend: 1, coreBoost: 0.8,
        collide: { bounce: 0.62, friction: 0.75 }, onCollide: SUB_MICRO_SPARK
      },
      { // Scorched dark ozone smoke puff at impact base
        shape: "plume", mode: "billboard", bursts: [{ at: 0.04, count: 14 }], life: [1.0, 1.65],
        zone: { type: "disc", radius: 0.65 }, speed: [1.3, 3.0], vel: [0, 1.0, 0],
        gravity: -0.5, drag: 2.0, curl: 1.5, spin: [-1, 1],
        size: [0.72, 1.18], sizeOverLife: [[0, 0.45], [0.32, 1.12], [1, 1.88]],
        colorOverLife: [[0, 0x3b344e], [0.5, 0x2b2838], [1, 0x24222c]],
        alphaOverLife: [[0, 0], [0.14, 0.72], [0.65, 0.48], [1, 0]],
        erosionOverLife: [[0, 0.05], [1, 0.92]],
        blend: 0, lit: 0.9, coreBoost: 0.0, softRange: 0.32
      }
    ]
  },

  /* 5. Gravity / Dark singularity (Dark + Earth = "The Quiet", MAGIC.md — pure abyssal ink & vortex, NO fake circle!) */
  void_singularity: {
    loop: true, prewarm: 1.6,
    emitters: [
      { // Pitch-black abyssal ink core (pure alpha-blended darkness that truly swallows daylight!)
        shape: "smoke", mode: "billboard", rate: 22, life: [0.85, 1.35],
        zone: { type: "sphere", radius: 0.55 }, speed: [0.1, 0.35], drag: 1.4, curl: 2.0, spin: [-2.6, 2.6],
        vortex: { strength: 9.0, pull: 6.2, ax: 0, ay: 1, az: 0 },
        size: [0.78, 1.25], sizeOverLife: [[0, 0.5], [0.35, 1.08], [1, 0.38]],
        colorOverLife: [[0, 0x0c041a], [0.45, 0x05020c], [1, 0x16082c]],
        alphaOverLife: [[0, 0], [0.18, 0.96], [0.72, 0.86], [1, 0]],
        erosionOverLife: [[0, 0.04], [0.55, 0.22], [1, 0.92]],
        blend: 0, lit: 0.05, distort: 0.55, edgeGlow: 0.0, coreBoost: 0.0, softRange: 0.25
      },
      { // Orbiting deep-violet calligraphic wisps spiraling tightly around the dark core
        shape: "wisp", mode: "billboard", rate: 22, life: [0.75, 1.25],
        zone: { type: "ring", radius: 1.45, innerRadius: 0.82, thickness: true, tangent: true },
        speed: [2.2, 3.6], drag: 0.85, curl: 2.2, spin: [3.2, 6.0],
        vortex: { strength: 10.5, pull: 6.0, ax: 0, ay: 1, az: 0 },
        size: [0.5, 0.88], sizeOverLife: [[0, 0.28], [0.28, 1.12], [0.75, 0.85], [1, 0.18]],
        colorOverLife: [[0, 0xd892ff], [0.35, 0x8426e8], [0.75, 0x3b108c], [1, 0x140530]],
        emissiveOverLife: [[0, 1.05], [0.45, 0.65], [1, 0.1]],
        alphaOverLife: [[0, 0], [0.18, 0.84], [0.75, 0.68], [1, 0]],
        erosionOverLife: [[0, 0.04], [0.6, 0.28], [1, 0.94]],
        blend: 0.78, distort: 0.45, edgeGlow: 0.6, coreBoost: 0.45
      },
      { // Stretched starlight & dust needles violently drawn inward from the outer pull shell
        shape: "spark", mode: "stretched", rate: 36, life: [0.55, 0.95],
        zone: { type: "sphere", radius: 3.2, shell: true }, speed: 0.2, drag: 0.5, stretch: 0.34,
        vortex: { strength: 5.8, pull: 0, ax: 0, ay: 1, az: 0 },
        attract: { strength: 22, killRadius: 0.28 },
        size: [0.036, 0.072], sizeOverLife: [[0, 0.3], [0.25, 1.1], [0.85, 0.85], [1, 0]],
        colorOverLife: [[0, 0x6c42e8], [0.5, 0xc280ff], [1, 0xf2dcff]],
        emissiveOverLife: [[0, 0.75], [0.6, 1.25], [1, 1.65]],
        alphaOverLife: [[0, 0], [0.2, 0.92], [0.85, 0.95], [1, 0]],
        blend: 1, coreBoost: 0.7
      }
    ]
  },

  /* 6. Light / Mending & Growth bloom (Light + Growth, MAGIC.md — helical gold motes, sunlit petals & leaves, NO fake circle!) */
  sanctuary_bloom: {
    loop: true, prewarm: 1.4,
    emitters: [
      { // Rising golden helical spark stream (ring + upward buoyancy + vortex swirl)
        shape: "spark", mode: "stretched", rate: 30, life: [1.1, 1.9],
        zone: { type: "ring", radius: 1.5, innerRadius: 0.55, thickness: true },
        vel: [0, [1.5, 2.8], 0], speed: 0.3, drag: 0.55, curl: 1.6, stretch: 0.24,
        vortex: { strength: 6.0, pull: 1.3, ax: 0, ay: 1, az: 0 },
        size: [0.04, 0.078], sizeOverLife: [[0, 0.3], [0.2, 1.1], [0.8, 0.78], [1, 0]],
        colorOverLife: [[0, 0xfff4c2], [0.35, 0xffc848], [0.8, 0xe8921c], [1, 0xffd068]],
        emissiveOverLife: [[0, 1.2], [0.5, 0.75], [1, 0.15]],
        alphaOverLife: [[0, 0], [0.12, 0.92], [0.78, 0.78], [1, 0]],
        blend: 1, coreBoost: 0.7
      },
      { // Twinkling anime 4-point warm gold & mint-light stars
        shape: "star", mode: "billboard", rate: 16, life: [0.95, 1.7],
        zone: { type: "cylinder", radius: 1.85, height: 2.6 }, speed: [0.2, 0.6],
        gravity: -0.45, drag: 1.1, curl: 1.2, spin: [-1.8, 1.8],
        size: [0.13, 0.28], sizeOverLife: [[0, 0], [0.18, 1.2], [0.5, 0.5], [0.76, 1.05], [1, 0]],
        colorOverLife: [[0, 0xfff8d8], [0.4, 0xffd668], [1, 0x72e6a4]],
        emissiveOverLife: [[0, 1.25], [0.5, 0.75], [1, 0.15]],
        alphaOverLife: [[0, 0], [0.15, 0.95], [0.8, 0.85], [1, 0]],
        blend: 1, coreBoost: 0.75
      },
      { // Fluttering sunlit blossom petals spiraling gently upward in curl noise & wind
        shape: "petal", mode: "billboard", rate: 16, life: [2.0, 3.2],
        zone: { type: "cylinder", radius: 1.85, height: 0.9 },
        vel: [0, [0.9, 1.6], 0], speed: [0.2, 0.6], drag: 1.0, wind: 0.85, curl: 2.8, curlFreq: 0.9,
        vortex: { strength: 3.4, pull: -0.4, ax: 0, ay: 1, az: 0 },
        spin: [-3.5, 3.5], size: [0.13, 0.23],
        sizeOverLife: [[0, 0.35], [0.15, 1.05], [0.85, 0.95], [1, 0]],
        colorOverLife: [[0, 0xffd2e2], [0.5, 0xf896ba], [1, 0xffe0a8]],
        emissiveOverLife: [[0, 0.25], [0.5, 0.15], [1, 0.05]],
        alphaOverLife: [[0, 0], [0.12, 0.96], [0.82, 0.92], [1, 0]],
        blend: 0.1, lit: 0.85, coreBoost: 0.2
      },
      { // Sunlit emerald growth leaves riding the warm updraft
        shape: "leaf", mode: "billboard", rate: 10, life: [2.1, 3.3],
        zone: { type: "cylinder", radius: 1.95, height: 0.7 },
        vel: [0, [0.85, 1.45], 0], speed: [0.2, 0.55], drag: 1.05, wind: 0.95, curl: 2.6, curlFreq: 0.85,
        vortex: { strength: 3.0, pull: -0.35, ax: 0, ay: 1, az: 0 },
        spin: [-3.0, 3.0], size: [0.14, 0.24],
        sizeOverLife: [[0, 0.35], [0.15, 1.05], [0.85, 0.95], [1, 0]],
        colorOverLife: [[0, 0xa8e868], [0.5, 0x52b84a], [1, 0x2e8238]],
        emissiveOverLife: [[0, 0.15], [1, 0]],
        alphaOverLife: [[0, 0], [0.12, 0.96], [0.82, 0.92], [1, 0]],
        blend: 0.04, lit: 0.92, coreBoost: 0.15
      },
      { // Delicate golden mist shaft (kept subtle so the character standing inside remains crisp!)
        shape: "soft", mode: "vertical", rate: 4, life: [1.1, 1.6],
        zone: { type: "disc", radius: 0.75 }, vel: [0, 1.0, 0], speed: 0, stretch: 2.3,
        size: [0.75, 1.05], sizeOverLife: [[0, 0.6], [0.4, 1.0], [1, 1.2]],
        colorOverLife: [[0, 0xffd872], [0.6, 0xf2b038], [1, 0x72d89c]],
        emissiveOverLife: [[0, 0.45], [1, 0.08]],
        alphaOverLife: [[0, 0], [0.25, 0.14], [0.75, 0.1], [1, 0]],
        blend: 1, softRange: 0.35
      }
    ]
  },

  /* 7. Anime blade slash & steel impact */
  blade_slash: {
    emitters: [
      { // Oriented sweeping anime crescent arc with rapid noise erosion
        shape: "slash", mode: "oriented", burst: 1, life: 0.28, speed: 0, normal: [0.18, 0.95, 0.24],
        size: 1.65, sizeOverLife: [[0, 0.7], [0.22, 1.1], [1, 1.28]],
        colorOverLife: [[0, 0xeef8ff], [0.3, 0x6cc4ff], [0.72, 0x2472e0], [1, 0x10348c]],
        emissiveOverLife: [[0, 1.35], [0.4, 0.75], [1, 0.1]],
        alphaOverLife: [[0, 0.96], [0.48, 0.85], [1, 0]],
        erosionOverLife: [[0, 0.03], [0.38, 0.18], [0.78, 0.65], [1, 0.96]],
        rot: -0.9, spin: 7.2, blend: 0.78, distort: 0.38, edgeGlow: 0.9, coreBoost: 0.75
      },
      { // Crisp cross-glint at hit point
        shape: "star", mode: "billboard", burst: 1, life: 0.19, speed: 0,
        size: 1.25, sizeOverLife: [[0, 0.35], [0.22, 1.2], [1, 0.15]],
        colorOverLife: [[0, 0xfff8de], [0.45, 0xffca58], [1, 0xe86214]],
        emissiveOverLife: [[0, 1.55], [1, 0.15]],
        alphaOverLife: [[0, 0.95], [0.45, 0.8], [1, 0]],
        spin: 2.2, blend: 1, coreBoost: 0.8
      },
      { // Velocity-stretched steel sparks bouncing off ground
        shape: "spark", mode: "stretched", burst: 30, life: [0.35, 0.75],
        zone: { type: "cone", angle: 55, radius: 0.15 }, speed: [5.5, 12.2],
        gravity: 16, drag: 1.1, curl: 1.6, stretch: 0.3,
        size: [0.032, 0.068], sizeOverLife: [[0, 1.15], [0.65, 0.8], [1, 0]],
        colorOverLife: [[0, 0xfff4cc], [0.3, 0xffbc48], [0.75, 0xe8480c], [1, 0x821804]],
        emissiveOverLife: [[0, 1.5], [0.5, 0.9], [1, 0.15]],
        alphaOverLife: [[0, 1], [0.7, 0.85], [1, 0]],
        blend: 1, coreBoost: 0.75,
        collide: { bounce: 0.55, friction: 0.72 }, onCollide: SUB_MICRO_SPARK
      }
    ]
  },

  /* 8. Perfect parry shockwave & spark fountain (proportioned cleanly to human blade scale) */
  parry_clash: {
    emitters: [
      { // Tight golden starburst flash
        shape: "flare", mode: "billboard", burst: 1, life: 0.2, speed: 0,
        size: 1.4, sizeOverLife: [[0, 0.3], [0.22, 1.2], [1, 0.2]],
        colorOverLife: [[0, 0xfff6d4], [0.4, 0xffbe42], [1, 0xe05810]],
        emissiveOverLife: [[0, 1.6], [1, 0.15]],
        alphaOverLife: [[0, 0.95], [0.45, 0.78], [1, 0]],
        spin: 2.8, blend: 1, coreBoost: 0.85
      },
      { // Crisp twin shockwave rings perpendicular to strike axis
        shape: "ring", mode: "oriented", bursts: [{ at: 0, count: 1 }, { at: 0.05, count: 1 }],
        life: 0.34, speed: 0, size: [1.0, 1.35],
        sizeOverLife: [[0, 0.2], [0.25, 0.95], [1, 1.38]],
        colorOverLife: [[0, 0xffe8a0], [0.4, 0xff9424], [1, 0xb83608]],
        emissiveOverLife: [[0, 1.05], [1, 0.1]],
        alphaOverLife: [[0, 0.85], [0.5, 0.55], [1, 0]],
        erosionOverLife: [[0, 0.04], [1, 0.86]],
        blend: 0.72, edgeGlow: 0.65, coreBoost: 0.55
      },
      { // High-energy bouncing steel spark fountain
        shape: "spark", mode: "stretched", burst: 42, life: [0.48, 0.98],
        zone: { type: "sphere", radius: 0.14 }, speed: [5.5, 13.0], vel: [0, 2.2, 0],
        gravity: 16, drag: 1.0, curl: 1.8, stretch: 0.3,
        size: [0.036, 0.072], sizeOverLife: [[0, 1.18], [0.65, 0.82], [1, 0]],
        colorOverLife: [[0, 0xfff6cc], [0.25, 0xffc64c], [0.7, 0xe8500e], [1, 0x801804]],
        emissiveOverLife: [[0, 1.55], [0.5, 0.95], [1, 0.15]],
        alphaOverLife: [[0, 1], [0.75, 0.88], [1, 0]],
        blend: 1, coreBoost: 0.8,
        collide: { bounce: 0.56, friction: 0.72 }, onCollide: SUB_MICRO_SPARK
      }
    ]
  },

  /* 9. Earth / Stone shatter impact: billowing sunlit dust crown + 3D cel-lit tumbling stone boulders */
  earth_shatter: {
    emitters: [
      { // Radial ground dust shockwave ring
        shape: "ring", mode: "oriented", burst: 1, life: 0.48, speed: 0, normal: [0, 1, 0],
        size: 2.8, sizeOverLife: [[0, 0.2], [0.28, 0.95], [1, 1.5]],
        colorOverLife: [[0, 0xe6d0a4], [0.5, 0xb0946a], [1, 0x7c684c]],
        alphaOverLife: [[0, 0.82], [0.45, 0.52], [1, 0]],
        erosionOverLife: [[0, 0.06], [1, 0.9]],
        blend: 0.1, lit: 0.95, distort: 0.28, coreBoost: 0.0
      },
      { // Volumetric sunlit ground-impact dust crown
        shape: "plume", mode: "billboard", burst: 26, life: [1.15, 2.0],
        zone: { type: "ring", radius: 0.62, radial: true }, speed: [2.5, 5.4], vel: [0, [0.45, 1.5], 0],
        gravity: -0.32, drag: 2.3, wind: 0.65, curl: 1.6, spin: [-1.1, 1.1],
        size: [0.64, 1.1], sizeOverLife: [[0, 0.42], [0.22, 1.12], [1, 1.88]],
        colorOverLife: [[0, 0xd4be96], [0.45, 0xa8906c], [1, 0x806e56]],
        alphaOverLife: [[0, 0], [0.12, 0.72], [0.62, 0.5], [1, 0]],
        erosionOverLife: [[0, 0.04], [0.55, 0.28], [1, 0.94]],
        blend: 0, lit: 1.0, distort: 0.22, coreBoost: 0.0, softRange: 0.32
      },
      { // 3D faceted cel-lit stone boulders tumbling & bouncing into dust sub-emitters
        mesh: true, burst: 24, life: [1.25, 2.15],
        zone: { type: "hemisphere", radius: 0.5 }, speed: [3.6, 8.6], vel: [0, [3.0, 6.6], 0],
        gravity: 18, drag: 0.2, spin: [5, 14], metallic: 0.12,
        size: [0.14, 0.28], aspect: [[0.7, 1.3], [0.6, 1.2], [0.7, 1.3]],
        sizeOverLife: [[0, 0.8], [0.1, 1.08], [0.82, 1.0], [1, 0]],
        colorOverLife: [[0, 0xa89274], [0.5, 0x7c684e], [1, 0x5c4c3a]],
        alphaOverLife: [[0, 1], [0.82, 1], [1, 0]],
        collide: { bounce: 0.34, friction: 0.62 }, onCollide: SUB_DUST_KICK
      }
    ]
  },

  /* 10. Dynamic water splash: liquid droplets colliding to spawn concentric ripples + glistening mist */
  water_splash: {
    emitters: [
      { // Expanding concentric water surface rings
        shape: "ring", mode: "oriented", bursts: [{ at: 0, count: 1 }, { at: 0.14, count: 1 }],
        life: [0.72, 1.0], speed: 0, normal: [0, 1, 0],
        size: [2.0, 2.7], sizeOverLife: [[0, 0.2], [0.3, 0.92], [1, 1.6]],
        colorOverLife: [[0, 0xd8f8ff], [0.45, 0x56c2f4], [1, 0x1e6ec0]],
        emissiveOverLife: [[0, 0.35], [1, 0]],
        alphaOverLife: [[0, 0.84], [0.55, 0.5], [1, 0]],
        erosionOverLife: [[0, 0.04], [1, 0.88]],
        blend: 0.42, lit: 0.45, coreBoost: 0.35
      },
      { // Upward fountain of glossy liquid droplets spawning ripples on impact
        shape: "drop", mode: "stretched", burst: 46, life: [0.75, 1.35],
        zone: { type: "cone", angle: 46, radius: 0.48 }, speed: [4.2, 8.6],
        gravity: 14.5, drag: 0.42, stretch: 0.12,
        size: [0.068, 0.132], sizeOverLife: [[0, 0.85], [0.25, 1.1], [0.85, 0.84], [1, 0]],
        colorOverLife: [[0, 0xd4f6ff], [0.45, 0x42aaf0], [1, 0x1a64b8]],
        emissiveOverLife: [[0, 0.08], [1, 0]],
        alphaOverLife: [[0, 0.94], [0.8, 0.86], [1, 0]],
        blend: 0.0, lit: 0.88, coreBoost: 0.34,
        collide: { bounce: 0.15, die: true }, onCollide: SUB_WATER_RIPPLE
      },
      { // Delicate spray & foam bubbles
        shape: "orb", mode: "billboard", bursts: [{ at: 0.03, count: 18 }], life: [0.65, 1.25],
        zone: { type: "hemisphere", radius: 0.7 }, speed: [1.4, 3.2], vel: [0, 1.2, 0],
        gravity: 2.2, drag: 2.0, curl: 1.5,
        size: [0.075, 0.16], sizeOverLife: [[0, 0.4], [0.3, 1.05], [1, 1.25]],
        colorOverLife: [[0, 0xe4faff], [0.5, 0x76d0f8], [1, 0x2e82ce]],
        alphaOverLife: [[0, 0], [0.18, 0.46], [0.7, 0.3], [1, 0]],
        blend: 0.12, lit: 0.78, coreBoost: 0.32, softRange: 0.25
      }
    ]
  },

  /* 11. Mana gathering inflow — pure swirling particle streams meant to accompany magicfx.js's real showCircle() */
  mana_gather: {
    loop: true, prewarm: 0.8, axis: [0, 0, 1],
    emitters: [
      { // Inward-spiraling mana threads pulled toward the real circle's focal center
        shape: "spark", mode: "stretched", rate: 34, life: [0.45, 0.78],
        zone: { type: "sphere", radius: 2.2, shell: true }, speed: 0.3, drag: 0.6, stretch: 0.3,
        vortex: { strength: 7.2, pull: 0, ax: 0, ay: 0, az: 1 },
        attract: { strength: 20, killRadius: 0.18 },
        size: [0.034, 0.068], sizeOverLife: [[0, 0.3], [0.25, 1.1], [0.85, 0.85], [1, 0]],
        colorOverLife: [[0, 0x70a4ff], [0.5, 0xb8e2ff], [1, 0xffffff]],
        emissiveOverLife: [[0, 0.8], [0.6, 1.2], [1, 1.6]],
        alphaOverLife: [[0, 0], [0.2, 0.92], [0.85, 0.95], [1, 0]],
        blend: 1, coreBoost: 0.75
      },
      { // Subtle orbiting calligraphic wisps around the circle rim
        shape: "wisp", mode: "billboard", rate: 16, life: [0.65, 1.05],
        zone: { type: "ring", radius: 1.2, innerRadius: 0.85, thickness: true, tangent: true },
        speed: [1.6, 2.6], drag: 0.9, curl: 1.5, spin: [2.4, 4.8],
        vortex: { strength: 7.5, pull: 2.5, ax: 0, ay: 0, az: 1 },
        size: [0.34, 0.62], sizeOverLife: [[0, 0.25], [0.25, 1.05], [0.75, 0.85], [1, 0.15]],
        colorOverLife: [[0, 0xd8f4ff], [0.45, 0x5cb4ff], [1, 0x2654c8]],
        emissiveOverLife: [[0, 0.95], [0.5, 0.55], [1, 0.1]],
        alphaOverLife: [[0, 0], [0.18, 0.72], [0.75, 0.55], [1, 0]],
        erosionOverLife: [[0, 0.05], [0.55, 0.3], [1, 0.95]],
        blend: 0.78, distort: 0.38, edgeGlow: 0.55, coreBoost: 0.5
      }
    ]
  },

  /* 12. Growth / Wind flurry (Light + Water = Growth, MAGIC.md): emerald leaves, sunlit blossoms & golden pollen */
  growth_bloom: {
    loop: true, prewarm: 1.4,
    emitters: [
      { // Swirling sunlit emerald leaves carried by vortex + world wind
        shape: "leaf", mode: "billboard", rate: 22, life: [1.8, 3.0],
        zone: { type: "ring", radius: 1.6, innerRadius: 0.4, thickness: true, tangent: true },
        vel: [0, [0.9, 1.8], 0], speed: [0.6, 1.4], drag: 1.0, wind: 1.1, curl: 2.8, curlFreq: 0.85,
        vortex: { strength: 4.5, pull: -0.2, ax: 0, ay: 1, az: 0 },
        spin: [-3.8, 3.8], size: [0.14, 0.26],
        sizeOverLife: [[0, 0.35], [0.15, 1.1], [0.85, 0.95], [1, 0]],
        colorOverLife: [[0, 0xb8f070], [0.45, 0x4ec24c], [1, 0x267a34]],
        emissiveOverLife: [[0, 0.18], [1, 0]],
        alphaOverLife: [[0, 0], [0.12, 0.96], [0.84, 0.92], [1, 0]],
        blend: 0.04, lit: 0.92, coreBoost: 0.18
      },
      { // Pink & cream sunlit blossom petals
        shape: "petal", mode: "billboard", rate: 16, life: [1.9, 3.1],
        zone: { type: "cylinder", radius: 1.65, height: 1.0 },
        vel: [0, [0.7, 1.5], 0], speed: [0.3, 0.8], drag: 1.05, wind: 1.0, curl: 3.0, curlFreq: 0.9,
        vortex: { strength: 3.6, pull: -0.3, ax: 0, ay: 1, az: 0 },
        spin: [-4.0, 4.0], size: [0.12, 0.22],
        sizeOverLife: [[0, 0.35], [0.15, 1.05], [0.85, 0.95], [1, 0]],
        colorOverLife: [[0, 0xffd8e8], [0.5, 0xf894bc], [1, 0xfff0c0]],
        emissiveOverLife: [[0, 0.22], [1, 0.04]],
        alphaOverLife: [[0, 0], [0.12, 0.96], [0.84, 0.9], [1, 0]],
        blend: 0.08, lit: 0.88, coreBoost: 0.18
      },
      { // Warm golden pollen glints
        shape: "star", mode: "billboard", rate: 14, life: [1.0, 1.9],
        zone: { type: "cylinder", radius: 1.8, height: 2.2 }, speed: [0.2, 0.6],
        gravity: -0.35, drag: 1.2, wind: 0.6, curl: 2.2, spin: [-2.0, 2.0],
        size: [0.08, 0.18], sizeOverLife: [[0, 0], [0.2, 1.15], [0.6, 0.6], [0.8, 1.0], [1, 0]],
        colorOverLife: [[0, 0xfff6c4], [0.5, 0xd8f884], [1, 0x62dc8a]],
        emissiveOverLife: [[0, 1.15], [0.5, 0.7], [1, 0.1]],
        alphaOverLife: [[0, 0], [0.15, 0.95], [0.8, 0.85], [1, 0]],
        blend: 1, coreBoost: 0.7
      }
    ]
  }
};

export const PRESET_NAMES = Object.keys(PRESETS);

/** Play a named preset from PRESETS at (x, y, z) with optional overrides { scale, tint, ax, ay, az, loop, prewarm, anchor }. */
export function play(name, x, y, z, opts) {
  const spec = typeof name === "string" ? PRESETS[name] : name;
  if (!spec) return null;
  return P.play(spec, Object.assign({ x, y, z }, opts));
}

/** Play an elemental burst tuned directly to any computed substance from magic/substance.js. */
export function substanceBurst(s, x, y, z, r, q) {
  if (!s) return null;
  const sc = Math.max(0.55, Math.min(2.4, (r || 1.2) * 0.58 + (q || 10) * 0.012));
  if (s.charge > 0.35) return play("storm_strike", x, y, z, { scale: sc });
  if (s.frozen || s.cold > 0.35) return play("frost_nova", x, y, z, { scale: sc });
  if (s.pull > 0.35 || s.blackfire > 0.3) return play("void_singularity", x, y, z, { scale: sc, loop: false, prewarm: 0 });
  if (s.heat > 0.18 || s.molten) return play("fireball_burst", x, y, z, { scale: sc });
  if (s.rigid > 0.32) return play("earth_shatter", x, y, z, { scale: sc });
  if (s.wet > 0.35 && !s.boiled) return play("water_splash", x, y, z, { scale: sc });
  if (s.growth > 0.35) return play("growth_bloom", x, y, z, { scale: sc * 0.9, loop: false, prewarm: 0 });
  if (s.mend > 0.3 || s.crystal > 0.3) return play("sanctuary_bloom", x, y, z, { scale: sc * 0.85, loop: false, prewarm: 0 });
  return play("blade_slash", x, y, z, { scale: sc, tint: s.a });
}

/** Play a sharp directional impact (clash, spell hit, weapon strike) tinted to a substance or colour. */
export function impact(x, y, z, col, scale, ax, ay, az) {
  return play("blade_slash", x, y, z, { scale: scale || 0.75, tint: col || 0xffe098, ax: ax || 0, ay: ay != null ? ay : 1, az: az || 0 });
}

/* ---------------- live campfire emitter syncing ---------------- */
const campFx = new Map();
export function syncCamps() {
  const list = S.camps || [], cam = S.cam, keep = new Set();
  for (let i = 0; i < list.length; i++) {
    const t = list[i], d = Math.hypot(t.x - cam.x, t.z - cam.z);
    if (d > 75) continue;
    const key = t.x.toFixed(1) + "," + t.z.toFixed(1);
    keep.add(key);
    if (!campFx.has(key)) campFx.set(key, play("campfire", t.x, t.y + 0.14, t.z, { scale: 0.78, prewarm: 0 }));
  }
  for (const [k, fx] of campFx) if (!keep.has(k)) { fx.stop(); campFx.delete(k); }
}

export function clear() {
  for (const fx of campFx.values()) fx.kill();
  campFx.clear();
  P.clear();
}

export { P as engine };
