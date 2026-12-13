# Dustlight

An astrophotography editor that runs entirely on the device: open a night-sky
photo (JPEG, or the preview inside a Fujifilm RAF), lift the Milky Way, take out
light pollution and green airglow, and export. The star field is plate-solved
against a bundled catalogue to name constellations and drive a sky map.

## Layout

| File | What it holds |
|------|---------------|
| `index.html` | Markup only: stage, panel, sheets, update bar |
| `css/dustlight.css` | Lightroom-style neutral layout; panel accordion on desktop, tool strip on phones |
| `js/util.js` | `DL.el`, `DL.store`, `DL.toast` |
| `js/icons.js` | Inline SVG icons, painted into `data-icon` (shape from `campor/js/icons.js`) |
| `js/info.js` | The (i) sheet and every long explanation (lifted from `campor/js/info.js`) |
| `js/update.js` | Update bar and periodic checks (lifted from `campor/js/update.js`) |
| `js/pwa.js` | Install to home screen, iOS card (lifted from RouteCast) |
| `js/engine.js` | The pipeline: background fit, foreground mask, dust, stars, tone. Loads in Node too |
| `js/sky.js` | Catalogue, plate solve, sky map, overlay drawing |
| `js/app.js` | The editor UI |
| `sw.js` | Shell cache; waits for `"skip-waiting"` |

## Foreground protection

`Eng.fgMask` marks cells that are darker than the sky background and bare of
stars, flood-filled up from the bottom edge, and merges the sky map's horizon
where that agrees. *Protect foreground* keeps the sky-only work (gradient,
dust, star and airglow edits) off those pixels; Light, Tone and Color still
apply to the ground.

## Releasing

Bump `DL_VERSION` / `DL_ASSET_V` in `index.html`, `VERSION` / `ASSET_V` in
`sw.js`, and every `?v=` together, then run:

```
node tools/validate.js
```

Icons are rasterised from `icons/icon.svg` by `node tools/render-icons.js`.
