# 👁 OMNIVIEWER <sub>by <picture><source media="(prefers-color-scheme: dark)" srcset="src/brand/bankasi-media-drum-v1.svg"><img src="src/brand/bankasi-media-drum-dark-v1.svg" alt="BANKASI MEDIA" height="22" align="absmiddle"></picture></sub>

**A free, open-source, all-in-one 3D toolkit in your browser:** view, convert, scale, measure, paint and edit almost any 3D file. No ads, no accounts, no uploads: your files never leave your device.

**Live site:** https://omniviewer3d.com/

> Completely free and ad-free, with no automatic telemetry. Product principles: [CONTRIBUTING.md](CONTRIBUTING.md#product-principles).

---

## Supported formats

| Import | |
| --- | --- |
| Mesh / scene | glTF, GLB, OBJ (+MTL), FBX, STL, PLY, 3MF, DAE (Collada), 3DS, USD/USDZ/USDA/USDC, OFF, AMF, VRML/WRL, VTK/VTP, LWO, KMZ, VOX, MD2 |
| CAD | STEP/STP, IGES/IGS, BREP (OpenCascade, in a background worker), 3DM (Rhino), DXF (3D faces, polyface meshes, lines) |
| BIM | IFC |
| Gaussian splats | .splat, .ksplat, .spz, 3DGS .ply (view, frame, screenshot; not measurable or convertible) |
| Web / science | X3D (XML), Draco .drc, PDB molecules, BVH motion capture |
| Point clouds & toolpaths | PCD, XYZ, PTS, LAS (uncompressed), PLY point clouds, G-code |
| Archives | ZIP of any of the above (with textures) |
| Recognised by content | Files with a missing or wrong extension (.bin, .dat, renamed downloads) are identified from their first bytes |
| Closed formats (guided) | Fusion 360 .f3d/.f3z, SolidWorks, Inventor, CATIA, Creo/NX, SketchUp, Blender, 3ds Max, Maya, Cinema 4D, DWG, Revit, Archicad and more: OMNIVIEWER shows the preview stored inside (when there is one) and the exact export steps, since only their own programs can read the geometry |

| Export |
| --- |
| Every format it opens except binary USDC (44 file types): GLB, glTF, STL (binary / ASCII), 3MF, AMF, OBJ, OBJ + MTL + textures (zip), FBX (binary 7.4), COLLADA, KMZ, 3DS, USD/USDA (text), USDZ, LightWave, MagicaVoxel (voxelised), MD2, STEP / IGES / BREP (faceted: one flat face per triangle), Rhino 3DM, IFC4, Draco, VTK / VTP, PLY (binary / ASCII), PCD, PTS, LAS, XYZ, Gaussian splats (.splat / .spz / .ksplat from points), X3D, VRML, DXF (3D faces), OFF, G-code (from toolpaths), BVH (from skeletons), PDB (from molecules); section outlines as SVG / DXF, PNG screenshots at any size, MP4 / WebM / GIF turntables, HTML reports, SVG drawings, `.omniproj` projects |

**Quick Convert** (`/convert/`, and every `/<from>-to-<to>/` page) converts without opening the viewer: drop files, pick a target per file or for all (or a destination preset such as 3D printing, Blender, Unity, iPhone AR, CAD), check the guessed units, and download each file or a ZIP. Converter pair pages download as soon as a file is dropped. Thumbnails, size estimates, options (upright, unit, scale, reduce, merge), a local history (names only) and Compare for two files are built in; on Android the installed app accepts files from the share sheet. In the viewer, the converter is searchable: type a format, a use ("print", "AR") or a program ("Blender", "Cura", "iPhone") and it suggests the best targets for the open model. Every export shows a preflight report first: what is included (visible parts or everything), the output unit and up axis, and what the format cannot keep. glTF, GLB and USDZ are written in metres with Y up; STL defaults to millimetres and can be turned Z-up for slicers; 3MF declares its unit.

Drop or paste a model together with its textures, `.mtl` or `.bin` files, a whole folder, or a `.zip`. Batch convert many files into one ZIP.

## Features

**Workspace**
- Workspaces for View, Inspect, Prepare and Present; the toolbar adapts to the window and folds extra tools into a labelled Tools menu
- Model bar with tabs for several models, file format, unit and an unsaved-changes marker
- Controls that cannot work for the current file stay visible and say why
- Units with provenance (declared by the file, remembered, format default, guessed or chosen), separate display units
- Problems panel, help centre, release notes and a bug report you can read before sending

**Viewing**
- Orbit / pan / zoom (default, CAD or Blender-style navigation, zoom to cursor), keyboard camera, 7 camera views, perspective or orthographic, clickable axis gizmo, saved camera views (also in share links)
- Shaded, flat, wireframe, X-ray, edges, grid, axes, auto-rotate, dimension arrows
- Inspect: surface normals, face orientation (flipped faces), clay matcap, UV checker, vertex colours
- Lighting: studio, soft, sunset, overcast, night, flat; gradient backdrops; ground shadow
- Section plane with solid cut faces; explode assemblies; compare two models (overlay, side by side, wipe slider, deviation heatmap)
- Point-cloud size and budget controls, IFC storeys and properties, animation player
- Scene tree, animations, light/dark theme, phone layout with a bottom toolbar

**Print & fix**
- Repair & printability check: open edges highlighted, non-manifold, flipped, inside-out, loose pieces; one-click repair
- Reduce polygons (meshoptimizer), hollow with a wall thickness, wall-thickness heatmap
- Cut / split into closed halves; place a face on the floor; Z-up export for slicers
- Print estimate: weight, filament length, resin volume and cost by material, infill, walls and copies
- Printer bed fit with presets, overhang map, clash and clearance check, G-code layer preview, drain holes for hollow prints
- Size details: dimensions, area, volume, watertight check; smart unit guess (remembered per file type), unit conversion, exact resize

**Measure, paint, edit**
- Measure distances, ΔX/ΔY/ΔZ, face angles, gaps, distance to a face plane, and circles/holes (diameter, radius)
- Paint with a brush (vertex colours, kept in GLB/PLY) or recolour whole parts
- Move / rotate / scale with handles or exact numbers, shapes, duplicate, mirror, materials
- 3D text (bundled Geist fonts), SVG logo extrusion, boolean combine / subtract / intersect
- Undo / redo for everything

**Share & document**
- Screenshot dialog with sizes, presets and transparent background; batch product shots
- Embed builder (interface level, spin, background, credit) and share links with the camera
- Printable model report and a dimensioned three-view drawing (first or third angle)
- Save a project (`.omniproj`) and continue later; watch a file and reload when you save it (Chrome / Edge); View in AR on iPhone

**Ease of use**
- Command palette (Ctrl+K or /) over every tool, right-click menu, paste to open, first-visit tips, recipes
- Interface in English, Spanish, German, French and Portuguese
- Keyboard reachable, screen-reader labels, reduced motion, density setting, single-key shortcuts can be limited or turned off
- Recent files (kept only in your browser), loading progress with cancel
- Installable app that works offline after the first visit

## Tool pages (SEO)

Every format, conversion and tool has its own landing page, generated at build time from [`scripts/seo-data.mjs`](scripts/seo-data.mjs), in English, Spanish, German, Portuguese and French ([`scripts/i18n.mjs`](scripts/i18n.mjs)): 82 pages per language, 410 in total, each with its own title, description, FAQ, structured data, hreflang links and a 1200×630 share image.

- Viewers: `/stl-viewer/`, `/step-viewer/`, `/splat-viewer/` … (27)
- Converters: `/step-to-stl/`, `/obj-to-glb/`, `/stl-to-3mf/` … (34). The export window opens with the target format ready (optionally downloads automatically).
- Tools: `/repair-stl/`, `/reduce-polygons/`, `/stl-cost-calculator/`, `/split-stl/`, `/3d-text-generator/`, `/svg-to-stl/`, `/3d-model-to-gif/`, `/batch-3d-converter/` … (20)
- Translations live under `/es/`, `/de/`, `/pt/`, `/fr/`.

Set the public address with `SITE_URL` in [`scripts/seo.mjs`](scripts/seo.mjs) or as an environment variable when building.

## Open a model from a link

```
https://omniviewer3d.com/#model=https://example.com/model.glb
```

Several files (e.g. OBJ + MTL + textures) are separated with commas. Add `&embed=1` for an embeddable view. Options: `ui=min` or `ui=none` (less interface), `spin=1`, `bg=203040` (hex background), `credit=0`. The Share dialog builds the snippet for you:

```html
<iframe src="https://omniviewer3d.com/#model=https://example.com/model.glb&embed=1" width="640" height="480" style="border:0" allowfullscreen></iframe>
```

The server hosting the file must allow cross-origin downloads (GitHub raw links, most CDNs and public cloud-storage links do).

## Keyboard shortcuts

| Action | Key |
| --- | --- |
| Open files | O |
| Fit to window | F |
| Camera views | 1 – 7 |
| Measure / Paint / Section | M / P / X |
| Move / Rotate / Scale | W / E / R |
| Hide / show selected | H |
| Delete / Duplicate | Del / Ctrl+D |
| Group / Ungroup | Ctrl+G / Ctrl+Shift+G |
| Undo / Redo | Ctrl+Z / Ctrl+Y |
| Export / Save project | Ctrl+E / Ctrl+S |
| Search every tool | Ctrl+K or / |
| Focus mode (hide panels) | `\` |
| Orbit, pan / zoom the camera | Arrows, Shift+arrows / + − (3D view focused) |
| Cancel tool, deselect | Esc |

Single-letter shortcuts can be limited to the 3D view or turned off in Settings.

## Run locally

```bash
git clone https://github.com/marwenclock/omniviewer3d.git
cd omniviewer3d
npm install
npm run dev
npm test        # export-contract tests
```

`npm run build` creates a static site in `dist/` that can be hosted anywhere (GitHub Pages, Cloudflare Pages, Netlify, any web server). Pushing to `main` deploys to omniviewer3d.com (Cloudflare) via `.github/workflows/deploy.yml`; `npm run deploy` deploys from your machine.

Before release, work through [`docs/device-test-matrix.md`](docs/device-test-matrix.md); the plan for what comes next is in [`docs/roadmap.md`](docs/roadmap.md).

## Built with

[three.js](https://threejs.org) · [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) · [three-bvh-csg](https://github.com/gkjohnson/three-bvh-csg) · [gaussian-splats-3d](https://github.com/mkkellogg/GaussianSplats3D) · [opentype.js](https://github.com/opentypejs/opentype.js) · [gifenc](https://github.com/mattdesl/gifenc) · [occt-import-js](https://github.com/kovacsv/occt-import-js) (OpenCascade, for STEP/IGES/BREP) · [web-ifc](https://github.com/ThatOpen/engine_web-ifc) · [rhino3dm](https://github.com/mcneel/rhino3dm) · [fflate](https://github.com/101arrowz/fflate) · [Vite](https://vite.dev)

Inspired by the excellent [Online 3D Viewer](https://3dviewer.net). OMNIVIEWER is an independent project with its own code.

## Licence

MIT © BANKASI MEDIA. See [LICENSE](LICENSE). The Geist fonts in `src/fonts/` are under the SIL Open Font License (see `src/fonts/OFL.txt`). Third-party libraries keep their own licences (occt-import-js and OpenCascade are LGPL-2.1, web-ifc is MPL-2.0, rhino3dm and three.js are MIT); they are loaded unmodified.
