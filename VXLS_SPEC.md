# `.vxls` v1 — Hybrid Binary Voxel Scene Format & Godot 4 Guide

`.vxls` is **voxlshape**'s hybrid binary voxel scene format, inspired by MagicaVoxel's `.vox` and built for **hierarchical scenes**, **gzip payload compression**, **per-palette materials**, **custom metadata**, **unlimited palette/bounds**, and **code-driven manipulation & animation** in game engines like **Godot 4**.

---

## Why `.vxls` vs `.vox`?

| Feature | MagicaVoxel `.vox` | `.vxls` v1 |
|---------|-------------------|------------|
| Colors per file | 255 max | **Up to 65,535** RGBA entries (+ optional per-entry `finish`) |
| Shape bounds | 0–255 per axis (`uint8`) | **-32,768 to 32,767** per axis (`int16`, with overflow warnings) |
| Payload compression | None | **Optional gzip payload (`flags = 1`)**; manifest stays readable in `O(1)` |
| Up axis | Z-up | **Y-up**, right-handed (matches Godot & Three.js) |
| Scene hierarchy | Complex chunk graph | Simple flat arrays with `parentId` / `groupId` |
| Explicit group pivots | No | **Yes** (`pivot: [x, y, z]`) |
| Script tags & custom data | Limited dict strings | **Yes**: `tags: string[]` + typed `props` (`string \| number \| boolean`) |
| Linked instancing | `nSHP` references | **Yes**: shared `payloadId` on disk + Copy-on-Write sharing in Godot RAM |
| Editor import | Requires plugins | **Included native Godot 4 `EditorImportPlugin` addon (`addons/vxls/`)** |

---

## How the Hybrid Binary Format Works

1. **16-byte Little-Endian Header** — magic `"VXLS"`, version `1`, `flags` (`0` = raw binary payload, `1` = gzip-compressed binary payload), and manifest byte length `M`.
2. **UTF-8 JSON Manifest** (always uncompressed) — stores the scene graph, names, nested groups, pivots, transforms, finishes, tags, custom properties, palette (including alpha & optional per-color finish), warnings, and byte offsets into the decompressed binary payload.
3. **Packed Binary Voxel Payload** (raw or gzip-compressed) — stores every unique voxel grid back-to-back as fixed 8-byte records (`int16 x, int16 y, int16 z, uint16 paletteIndex`).

```text
[ 16-byte Header ][ M-byte UTF-8 JSON Manifest ][ Binary Payload (raw or gzip) ]
 ^                 ^                             ^
 offset 0          offset 16                     payload_base = 16 + M
```

Because the header and manifest are never compressed, any tool or loader can inspect tags, groups, palette, bounds, and warnings without decompressing a single voxel.

---

## File Layout (Byte-by-Byte)

All multi-byte integers are **little-endian**.

| Byte Offset | Size | Type | Description |
|-------------|------|------|-------------|
| `0` | 4 bytes | ASCII | Magic signature: `"VXLS"` (`0x56 0x58 0x4C 0x53`) |
| `4` | 4 bytes | `uint32` | Format version (currently `1`) |
| `8` | 4 bytes | `uint32` | Flags: `0` = raw packed records, `1` = gzip-compressed payload stream |
| `12` | 4 bytes | `uint32` | Manifest byte length `M` |
| `16` | `M` bytes | UTF-8 JSON | Scene manifest (`VxlsManifestV1`) |
| `16 + M` | `EOF` | Binary | Concatenated voxel payloads (optionally gzip-compressed) |

---

## Manifest Components

### Top-Level Object
```json
{
  "format": "vxls",
  "version": 1,
  "name": "Scout Rover",
  "units": "voxel",
  "coordinateSystem": { "up": "Y", "handedness": "right" },
  "palette": [ ... ],
  "groups": [ ... ],
  "payloads": [ ... ],
  "shapes": [ ... ],
  "warnings": [ ... ],
  "createdAt": 1766100000000,
  "updatedAt": 1766100000000
}
```

### Palette (`palette[]`)
```json
{ "index": 0, "hex": "#4a5568", "r": 74, "g": 85, "b": 104, "a": 255, "finish": "metal" }
```
- Up to **65,535** colors (`0..65534`).
- Preserves real alpha (`a: 0..255`, including `#rrggbbaa` hexes and `.vox` `RGBA`/`MATL` alpha).
- Optional per-color `finish` (`matte | satin | ceramic | metal | emissive | glass`) lets a **single shape** mix matte walls, metallic trim, glass windows, and glowing lights as separate mesh surfaces.

### Groups (`groups[]`)
```json
{
  "id": "grp_1",
  "name": "Turret",
  "parentId": "grp_body",
  "pivot": [0, 8, 2],
  "visible": true,
  "locked": false,
  "collapsed": false,
  "tags": ["turret", "aimable"],
  "props": { "turnSpeed": 2.5, "hp": 150, "canFire": true }
}
```

### Payloads (`payloads[]`) & Deduplication
```json
{
  "id": "pay_1",
  "voxelCount": 512,
  "bounds": { "min": [-4, 0, -4], "max": [3, 7, 3], "size": [8, 8, 8] },
  "byteOffset": 0,
  "byteLength": 4096,
  "encoding": "i16_xyz_u16_idx_v1"
}
```
- `byteOffset` is relative to the start of the **decompressed** binary payload stream.
- Linked instances (`instanceOfId`) share one `payloadId`.

### Shapes (`shapes[]`)
```json
{
  "id": "shape_wheel_fl",
  "name": "Wheel_FL",
  "groupId": "grp_body",
  "payloadId": "pay_2",
  "position": [-6, 0, 7],
  "rotation": [0, 0, 0],
  "scale": [1, 1, 1],
  "pivot": [0, 2, 0],
  "finish": "matte",
  "visible": true,
  "locked": false,
  "instanceOfId": "shape_wheel_master",
  "tags": ["wheel", "destructible"],
  "props": { "radius": 2.5, "steer": true }
}
```
- `rotation` is local Euler angles in radians; `scale` is local multiplier — both preserved end-to-end and applied in Godot.

### Binary Voxel Records (`i16_xyz_u16_idx_v1`)
8 bytes per voxel (little-endian):
- `+0` `int16 x` (`-32,768 .. 32,767`)
- `+2` `int16 y` (`-32,768 .. 32,767`, up)
- `+4` `int16 z` (`-32,768 .. 32,767`)
- `+6` `uint16 paletteIndex` (`0 .. 65,534`)

### Warnings (`warnings[]`, optional)
Automatically recorded when:
- Any voxel coordinate exceeds `int16` (`±32,767`) and is clamped.
- Unique color references exceed `65,535`.
- Duplicate shape names exist (reminding you to use unique path lookups, tags, or IDs in code).

---

## Converting `.vox` → `.vxls`

Open **Voxelize → `.vxls Format (Godot)` → Convert `.vox` → `.vxls`**. The upgraded converter supports single or batch `.vox` files and preserves:
- Full nested **`nGRP`** group hierarchy & `_hidden` visibility
- **`nTRN` `_r`** 3×3 signed permutation rotation matrices applied cleanly during Z-up → Y-up conversion
- **`RGBA`** alpha channel & **`MATL`** PBR material chunks (`_diffuse`, `_metal`, `_glass`, `_emit`, `_rough`, `_alpha`, `_trans`) mapped to voxlshape finishes on both palette entries and shapes
- Up to 256 palette colors (no 32-color truncation)
- Optional gzip compression, root group wrapping, starter tags, and batch `.zip` download

---

## Using `.vxls` in Godot 4

### Option A: Native Editor Import Plugin (Recommended)
1. Click **Download Godot Plugin (`.zip`)** in **Voxelize → `.vxls Format (Godot)`**.
2. Unzip `addons/vxls/` into your Godot 4 project root.
3. Enable **VXLS Voxel Scene Importer** in **Project → Project Settings → Plugins**.
4. Drop `.vxls` files anywhere in your project — Godot imports them natively as pre-built `.scn` `PackedScene` resources (no manual `*.vxls` export filter needed!).

### Option B: Runtime Script Only
Drop **`vxls_loader.gd`** anywhere in your Godot 4 project and add `*.vxls` to **Project → Export → Resources → Filters to export non-resource files/folders**.

### What `VxlsModel` Does Automatically
- **Gzip decompression (`flags = 1`)** via `FileAccess.COMPRESSION_GZIP`.
- **Fast packed 64-bit integer voxel keys** (`_pack_coord`) instead of heavy `Vector3i` dictionary keys.
- **Copy-on-Write shared instances** (`share_instance_voxels = true`): static linked instances share one voxel dictionary in RAM until you carve or edit one.
- **Greedy meshing** (`use_greedy_meshing = true`) with **multi-surface per-palette finishes** (one shape can mix matte, metal, glass, and glow).
- **GPU palette shader** (`use_palette_shader = true`): uses a 256-wide `ImageTexture` so `set_palette_color(index, color)` updates **1 pixel in O(1)** with **zero mesh rebuilds**.
- **Full transform support**: applies `group.pivot`, `shape.position`, `shape.rotation`, and `shape.scale`.
- **Unique hierarchical paths**: `groups_by_path` and `shapes_by_path` prevent duplicate name collisions (`get_group_by_path("Body/Turret")`, `get_shape_by_path("Body/Hull")`, `find_groups(name)`, `find_shapes(name)`).
- **Auto-rebuilding collision**: `build_trimesh_collision("Hull", true)` automatically refreshes the `CollisionShape3D` trimesh after `carve_sphere()`, `set_voxel()`, or `erase_voxel()`.
- **Spinning & bouncing debris**: configurable `debris_floor_y` and `debris_bounce` restitution.

### Practical GDScript Example
```gdscript
extends Node3D

var model: VxlsModel
var turret: Node3D

func _ready() -> void:
    model = VxlsModel.load_from_file("res://models/rover.vxls", 0.1)
    add_child(model)

    # Unique path lookup prevents collisions if two groups share a name
    turret = model.get_group_by_path("Body/Turret")

    # Auto-updating physics collision
    model.build_trimesh_collision("Body/Hull", true)

    # Instant O(1) GPU palette swap (zero mesh rebuild!)
    model.set_palette_color(0, Color.CYAN)

func take_hit(local_vox: Vector3i) -> void:
    model.carve_sphere("Body/Hull", local_vox, 2.5, true)

func destroy_antenna() -> void:
    model.explode_shape("Antenna", Vector3.ZERO, 6.5, 2.4)
```
