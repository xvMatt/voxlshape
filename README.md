# voxlshape

A modern, shape-based **3D voxel editor**, **PBR material painter**, and **live GPU path tracer** built with React, Three.js, WebGL2, and an optional lightweight **Tauri v2 + Rust** Windows desktop wrapper.

## Highlights

- **Shape-based sculpting & groups** — Move, rotate, scale, and group independent voxel shapes with chunked greedy meshing and delta undo/redo built for large scenes.
- **Per-voxel PBR materials** — Paint individual voxels with roughness, metalness, opacity (glass), emission, clearcoat, IOR, and bump strength.
- **Live GPU path tracer (`Editor | Render`)** — Switch between real-time sculpting and a progressive WebGL2 Amanatides–Woo DDA path tracer with sun/sky lighting, soft shadows, glass refraction, depth of field, and PNG capture.
- **Two switchable UI layouts** — Toggle anytime in **Settings → General → Interface Style** between **Studio** (classic docked panels) and **Canvas** (floating translucent glass layout with a bottom tool dock).
- **Godot 4 & standard exports** — Export native `.vxls` v1 scenes (with included `vxls_loader.gd`), greedy `.glb`/`.gltf`, `.vox`, `.obj`, `.stl`, turntable PNGs, and sprite sheets.
- **Creative tools** — Procedural modifiers, 2D slice painter, mesh voxelizer, voxel shader/script console (`.xs`), collapsible animation timeline, palette-linked editing, reference blueprints, and compressed binary IndexedDB auto-save.

---

## Run & Build Yourself

### Web App (Node.js 20+)

```bash
npm install
npm run dev      # Start local dev server on http://localhost:3000
npm run lint     # Type-check with TypeScript
npm run build    # Create production bundle in dist/
```

### Windows Desktop App (`.exe`)

See **[DESKTOP_BUILD.md](./DESKTOP_BUILD.md)** for complete prerequisites and local build instructions (`npm run desktop:dev` / `npm run desktop:build`).

### Godot 4 Native Format (`.vxls`)

See **[VXLS_SPEC.md](./VXLS_SPEC.md)** for the binary format specification and shader/material mapping details.

---

## Project Structure

```text
├── src/
│   ├── components/     # Editor chrome, Canvas dock, Render view, modals & panels
│   ├── engine/         # Greedy mesher, PBR materials, path-tracer packer, exporters, scripts
│   ├── types/          # TypeScript interfaces for scenes, materials, themes & settings
│   └── App.tsx         # Main application workspace
├── src-tauri/          # Tauri v2 + Rust desktop wrapper & native rayon core
├── .github/workflows/  # Automated Windows .exe build & GitHub Release pipeline
├── DESKTOP_BUILD.md    # Step-by-step Windows build guide
└── VXLS_SPEC.md        # .vxls v1 format specification
```

## License

PolyForm Noncommercial License 1.0.0 (free to use, modify, and share for noncommercial purposes only; selling or commercial use is not permitted) — see [LICENSE](./LICENSE).
