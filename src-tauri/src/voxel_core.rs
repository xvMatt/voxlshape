use rayon::prelude::*;
use serde::Deserialize;
use std::collections::HashMap;

#[derive(Debug, Clone, Deserialize)]
pub struct ShapeGenParams {
    #[serde(rename = "type")]
    pub shape_type: String,
    pub width: f64,
    pub height: f64,
    pub depth: f64,
    pub hollow: bool,
    pub thickness: f64,
    pub color: String,
    #[serde(rename = "gradientColor")]
    pub gradient_color: Option<String>,
    #[serde(rename = "useGradient")]
    pub use_gradient: bool,
    pub seed: i32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct VoxShapeInput {
    pub name: String,
    /// Packed [x, y, z, rgb24] tuples for each voxel
    pub voxels: Vec<[i32; 4]>,
}

/// Deterministic 3D hash matching `shapeGenerators.ts`
#[inline]
fn hash3(x: i32, y: i32, z: i32, seed: i32) -> f64 {
    let mut h = x
        .wrapping_mul(374_761_393)
        .wrapping_add(y.wrapping_mul(668_265_263))
        .wrapping_add(z.wrapping_mul(2_147_483_647))
        .wrapping_add(seed.wrapping_mul(1_597_334_677));
    h = (h ^ (h >> 13)).wrapping_mul(1_274_126_177);
    let u = (h ^ (h >> 16)) as u32;
    (u as f64) / 4_294_967_295.0
}

fn value_noise3(x: f64, y: f64, z: f64, seed: i32) -> f64 {
    let ix = x.floor() as i32;
    let iy = y.floor() as i32;
    let iz = z.floor() as i32;
    let fx = x - (ix as f64);
    let fy = y - (iy as f64);
    let fz = z - (iz as f64);
    let ux = fx * fx * (3.0 - 2.0 * fx);
    let uy = fy * fy * (3.0 - 2.0 * fy);
    let uz = fz * fz * (3.0 - 2.0 * fz);

    let lerp = |a: f64, b: f64, t: f64| a + (b - a) * t;

    let n000 = hash3(ix, iy, iz, seed);
    let n100 = hash3(ix + 1, iy, iz, seed);
    let n010 = hash3(ix, iy + 1, iz, seed);
    let n110 = hash3(ix + 1, iy + 1, iz, seed);
    let n001 = hash3(ix, iy, iz + 1, seed);
    let n101 = hash3(ix + 1, iy, iz + 1, seed);
    let n011 = hash3(ix, iy + 1, iz + 1, seed);
    let n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

    lerp(
        lerp(lerp(n000, n100, ux), lerp(n010, n110, ux), uy),
        lerp(lerp(n001, n101, ux), lerp(n011, n111, ux), uy),
        uz,
    )
}

pub fn parse_hex_rgb(hex: &str) -> [u8; 3] {
    let trimmed = hex.trim().trim_start_matches('#');
    if trimmed.len() == 6 {
        let r = u8::from_str_radix(&trimmed[0..2], 16).unwrap_or(128);
        let g = u8::from_str_radix(&trimmed[2..4], 16).unwrap_or(128);
        let b = u8::from_str_radix(&trimmed[4..6], 16).unwrap_or(128);
        [r, g, b]
    } else if trimmed.len() == 3 {
        let r = u8::from_str_radix(&trimmed[0..1], 16).unwrap_or(8) * 17;
        let g = u8::from_str_radix(&trimmed[1..2], 16).unwrap_or(8) * 17;
        let b = u8::from_str_radix(&trimmed[2..3], 16).unwrap_or(8) * 17;
        [r, g, b]
    } else {
        [79, 134, 247]
    }
}

#[inline]
fn srgb_to_linear(c: f64) -> f64 {
    if c <= 0.04045 {
        c / 12.92
    } else {
        ((c + 0.055) / 1.055).powf(2.4)
    }
}

#[inline]
fn linear_to_srgb(c: f64) -> f64 {
    if c <= 0.0031308 {
        c * 12.92
    } else {
        1.055 * c.powf(1.0 / 2.4) - 0.055
    }
}

fn lerp_srgb_like_three(c1: [u8; 3], c2: [u8; 3], t: f64) -> [u8; 3] {
    let t = t.clamp(0.0, 1.0);
    let mut out = [0u8; 3];
    for i in 0..3 {
        let l1 = srgb_to_linear(c1[i] as f64 / 255.0);
        let l2 = srgb_to_linear(c2[i] as f64 / 255.0);
        let l = l1 + (l2 - l1) * t;
        out[i] = (linear_to_srgb(l).clamp(0.0, 1.0) * 255.0).round() as u8;
    }
    out
}

/// Multi-threaded (`rayon`) generator for all 15 voxlshape parametric shapes.
///
/// Binary layout (all little-endian, 4-byte aligned):
/// - `[0..4]`: `u32` voxel_count
/// - `[4..8]`: `u32` palette_len
/// - `[8 .. 8 + palette_len * 4]`: RGBA bytes `[r, g, b, 255]` per palette entry
/// - remaining `voxel_count * 16` bytes: `[x: i32, y: i32, z: i32, color_idx: u32]`
pub fn generate_shape_packed(params: &ShapeGenParams) -> Vec<u8> {
    let base_rgb = parse_hex_rgb(&params.color);

    if params.shape_type == "empty" {
        let mut out = Vec::with_capacity(8 + 4 + 16);
        out.extend_from_slice(&1u32.to_le_bytes());
        out.extend_from_slice(&1u32.to_le_bytes());
        out.extend_from_slice(&[base_rgb[0], base_rgb[1], base_rgb[2], 255]);
        out.extend_from_slice(&0i32.to_le_bytes());
        out.extend_from_slice(&0i32.to_le_bytes());
        out.extend_from_slice(&0i32.to_le_bytes());
        out.extend_from_slice(&0u32.to_le_bytes());
        return out;
    }

    let w = params.width.round().max(1.0) as i32;
    let h = params.height.round().max(1.0) as i32;
    let d = params.depth.round().max(1.0) as i32;
    let t = params.thickness.round().max(1.0) as i32;
    let hollow = params.hollow;
    let seed = params.seed;
    let shape_type = params.shape_type.as_str();

    let cx = (w - 1) as f64 / 2.0;
    let cy = (h - 1) as f64 / 2.0;
    let cz = (d - 1) as f64 / 2.0;
    let rx = (w as f64 / 2.0).max(0.5);
    let ry = (h as f64 / 2.0).max(0.5);
    let rz = (d as f64 / 2.0).max(0.5);

    let use_grad = params.use_gradient && params.gradient_color.is_some();
    let palette: Vec<[u8; 3]> = if use_grad {
        let grad_rgb = parse_hex_rgb(params.gradient_color.as_deref().unwrap_or(&params.color));
        (0..h)
            .map(|y| {
                let ratio = if h > 1 {
                    y as f64 / (h - 1) as f64
                } else {
                    0.0
                };
                lerp_srgb_like_three(base_rgb, grad_rgb, ratio)
            })
            .collect()
    } else {
        vec![base_rgb]
    };

    // Parallelize across Y slices via rayon for maximum throughput on multi-million voxel shapes
    let slices: Vec<Vec<[i32; 4]>> = (0..h)
        .into_par_iter()
        .map(|y| {
            let mut local: Vec<[i32; 4]> = Vec::new();
            let ny = (y as f64 - cy) / ry;
            let color_idx = if use_grad { y } else { 0 };
            let wf = w as f64;
            let hf = h as f64;
            let tf = t as f64;

            for x in 0..w {
                let nx = (x as f64 - cx) / rx;
                for z in 0..d {
                    let nz = (z as f64 - cz) / rz;
                    let filled = match shape_type {
                        "box" => {
                            if !hollow {
                                true
                            } else {
                                x < t || x >= w - t || y < t || y >= h - t || z < t || z >= d - t
                            }
                        }
                        "sphere" => {
                            let dist = nx * nx + ny * ny + nz * nz;
                            if dist <= 1.0 {
                                if !hollow {
                                    true
                                } else {
                                    let in_rx = (rx - tf).max(0.1);
                                    let in_ry = (ry - tf).max(0.1);
                                    let in_rz = (rz - tf).max(0.1);
                                    let ix = (x as f64 - cx) / in_rx;
                                    let iy = (y as f64 - cy) / in_ry;
                                    let iz = (z as f64 - cz) / in_rz;
                                    ix * ix + iy * iy + iz * iz >= 1.0
                                }
                            } else {
                                false
                            }
                        }
                        "cylinder" => {
                            let dist = nx * nx + nz * nz;
                            if dist <= 1.0 {
                                if !hollow {
                                    true
                                } else {
                                    let in_rx = (rx - tf).max(0.1);
                                    let in_rz = (rz - tf).max(0.1);
                                    let ix = (x as f64 - cx) / in_rx;
                                    let iz = (z as f64 - cz) / in_rz;
                                    ix * ix + iz * iz >= 1.0
                                }
                            } else {
                                false
                            }
                        }
                        "cone" => {
                            let rad_t = if h > 1 {
                                (hf - 0.5 - y as f64) / (hf - 0.5)
                            } else {
                                1.0
                            };
                            let dist = (nx * nx + nz * nz).sqrt();
                            let is_apex = y == h - 1
                                && (x as f64 - cx).abs() <= 0.51
                                && (z as f64 - cz).abs() <= 0.51;
                            if dist <= rad_t || is_apex {
                                if !hollow {
                                    true
                                } else {
                                    let wall_norm = tf / rx.min(rz).max(1.0);
                                    dist >= rad_t - wall_norm || y == 0 || is_apex
                                }
                            } else {
                                false
                            }
                        }
                        "pyramid" => {
                            let rad_t = if h > 1 {
                                (hf - 0.5 - y as f64) / (hf - 0.5)
                            } else {
                                1.0
                            };
                            let dist = nx.abs().max(nz.abs());
                            let is_apex = y == h - 1
                                && (x as f64 - cx).abs() <= 0.51
                                && (z as f64 - cz).abs() <= 0.51;
                            if dist <= rad_t || is_apex {
                                if !hollow {
                                    true
                                } else {
                                    let wall_norm = tf / rx.min(rz).max(1.0);
                                    dist >= rad_t - wall_norm || y == 0 || is_apex
                                }
                            } else {
                                false
                            }
                        }
                        "dome" => {
                            let dome_y = y as f64 / hf.max(1.0);
                            let dist = nx * nx + dome_y * dome_y + nz * nz;
                            if dist <= 1.0 {
                                if !hollow {
                                    true
                                } else {
                                    let in_rx = (rx - tf).max(0.1);
                                    let in_h = (hf - tf).max(0.1);
                                    let in_rz = (rz - tf).max(0.1);
                                    let ix = (x as f64 - cx) / in_rx;
                                    let iy = y as f64 / in_h;
                                    let iz = (z as f64 - cz) / in_rz;
                                    ix * ix + iy * iy + iz * iz >= 1.0
                                }
                            } else {
                                false
                            }
                        }
                        "torus" => {
                            let r_xz = (nx * nx + nz * nz).sqrt();
                            let d_rad = (r_xz - 0.68) / 0.32;
                            d_rad * d_rad + ny * ny <= 1.0
                        }
                        "arch" => {
                            let pillar_w = ((wf * 0.24).round() as i32).max(1);
                            let arch_center_y = (hf * 0.45).floor() as i32;
                            let inner_rx = (wf / 2.0 - pillar_w as f64).max(0.5);
                            let inner_ry = ((h - arch_center_y) as f64 * 0.65).max(0.5);
                            if y < arch_center_y {
                                x < pillar_w || x >= w - pillar_w
                            } else {
                                let edx = (x as f64 - cx) / inner_rx;
                                let edy = (y - arch_center_y) as f64 / inner_ry;
                                edx * edx + edy * edy >= 1.0
                            }
                        }
                        "wedge" => {
                            let slope_h =
                                ((w - 1 - x) as f64 / ((w - 1).max(1) as f64)) * ((h - 1) as f64);
                            (y as f64) <= slope_h.round()
                        }
                        "stairs" => {
                            let steps = w.min(h).max(2);
                            let step_idx = ((x as f64 / wf) * steps as f64).floor() as i32;
                            let max_step_y =
                                (((step_idx + 1) as f64 / steps as f64) * hf).ceil() as i32;
                            y < max_step_y
                        }
                        "frame" => {
                            let on_x = x < t || x >= w - t;
                            let on_y = y < t || y >= h - t;
                            let on_z = z < t || z >= d - t;
                            (on_x as u8 + on_y as u8 + on_z as u8) >= 2
                        }
                        "octahedron" => {
                            let ox = if w <= 2 {
                                0.0
                            } else {
                                let pad = if w % 2 == 0 { 0.5 } else { 0.0 };
                                ((x as f64 - cx).abs() - pad).max(0.0) / (cx - pad).max(0.5)
                            };
                            let oy = if h <= 2 {
                                0.0
                            } else {
                                let pad = if h % 2 == 0 { 0.5 } else { 0.0 };
                                ((y as f64 - cy).abs() - pad).max(0.0) / (cy - pad).max(0.5)
                            };
                            let oz = if d <= 2 {
                                0.0
                            } else {
                                let pad = if d % 2 == 0 { 0.5 } else { 0.0 };
                                ((z as f64 - cz).abs() - pad).max(0.0) / (cz - pad).max(0.5)
                            };
                            ox + oy + oz <= 1.02
                        }
                        "capsule" => {
                            let cap_h = ry.min((rx + rz) * 0.5);
                            let body_half_h = (ry - cap_h).max(0.0);
                            let dy = ((y as f64 - cy).abs() - body_half_h).max(0.0);
                            let n_cap_y = if cap_h > 0.0 { dy / cap_h } else { 0.0 };
                            nx * nx + nz * nz + n_cap_y * n_cap_y <= 1.0
                        }
                        "star" => {
                            let angle = nz.atan2(nx);
                            let dist = (nx * nx + nz * nz).sqrt();
                            let star_r = 0.68 + 0.32 * (angle * 5.0).cos();
                            dist <= star_r
                        }
                        "rock" => {
                            let base_dist = (nx * nx + ny * ny + nz * nz).sqrt();
                            let n1 =
                                value_noise3(nx * 1.35 + 4.1, ny * 1.35 + 4.1, nz * 1.35 + 4.1, seed);
                            let n2 = value_noise3(
                                nx * 2.7 + 9.3,
                                ny * 2.7 + 9.3,
                                nz * 2.7 + 9.3,
                                seed.wrapping_add(17),
                            ) * 0.35;
                            let threshold = 0.88 + (n1 + n2 - 0.65) * 0.36;
                            let bottom_flat = if y == 0 { 0.1 } else { 0.0 };
                            base_dist <= threshold + bottom_flat
                        }
                        _ => false,
                    };

                    if filled {
                        local.push([x, y, z, color_idx]);
                    }
                }
            }
            local
        })
        .collect();

    let total_voxels: usize = slices.iter().map(|s| s.len()).sum();
    let palette_len = palette.len();
    let mut out = Vec::with_capacity(8 + palette_len * 4 + total_voxels * 16);
    out.extend_from_slice(&(total_voxels as u32).to_le_bytes());
    out.extend_from_slice(&(palette_len as u32).to_le_bytes());

    for rgb in &palette {
        out.extend_from_slice(&[rgb[0], rgb[1], rgb[2], 255]);
    }

    for slice in &slices {
        for v in slice {
            out.extend_from_slice(&v[0].to_le_bytes());
            out.extend_from_slice(&v[1].to_le_bytes());
            out.extend_from_slice(&v[2].to_le_bytes());
            out.extend_from_slice(&(v[3] as u32).to_le_bytes());
        }
    }

    out
}

/// Fast pure-Rust base64 decoder (zero extra crate dependencies)
pub fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    let mut table = [255u8; 256];
    for (i, b) in b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
        .iter()
        .enumerate()
    {
        table[*b as usize] = i as u8;
    }

    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity((bytes.len() / 4) * 3);
    let mut buf: u32 = 0;
    let mut bits: u32 = 0;

    for &b in bytes {
        if b == b'=' || b == b'\n' || b == b'\r' || b == b' ' {
            continue;
        }
        let val = table[b as usize];
        if val == 255 {
            return Err(format!("Invalid base64 byte: {}", b));
        }
        buf = (buf << 6) | (val as u32);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xff) as u8);
        }
    }

    Ok(out)
}

// =====================================================================
// Native Rust MagicaVoxel (.vox v150) & Pure-Rust PKZIP Archive Builder
// =====================================================================

fn write_vox_chunk(id: &[u8; 4], content: &[u8], children: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(12 + content.len() + children.len());
    out.extend_from_slice(id);
    out.extend_from_slice(&(content.len() as u32).to_le_bytes());
    out.extend_from_slice(&(children.len() as u32).to_le_bytes());
    out.extend_from_slice(content);
    out.extend_from_slice(children);
    out
}

fn write_vox_dict(entries: &[(&str, &str)]) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend_from_slice(&(entries.len() as u32).to_le_bytes());
    for (k, v) in entries {
        out.extend_from_slice(&(k.len() as u32).to_le_bytes());
        out.extend_from_slice(k.as_bytes());
        out.extend_from_slice(&(v.len() as u32).to_le_bytes());
        out.extend_from_slice(v.as_bytes());
    }
    out
}

/// Encodes a single voxel list `[x, y, z, rgb24]` to MagicaVoxel v150 `.vox`.
/// Supports arbitrary sizes by automatically tiling into 256^3 sub-models when needed.
pub fn encode_vox_v150(voxels: &[[i32; 4]]) -> Vec<u8> {
    if voxels.is_empty() {
        let mut size_content = Vec::with_capacity(12);
        size_content.extend_from_slice(&1u32.to_le_bytes());
        size_content.extend_from_slice(&1u32.to_le_bytes());
        size_content.extend_from_slice(&1u32.to_le_bytes());
        let xyzi_content = 0u32.to_le_bytes();
        let mut children = Vec::new();
        children.extend_from_slice(&write_vox_chunk(b"SIZE", &size_content, &[]));
        children.extend_from_slice(&write_vox_chunk(b"XYZI", &xyzi_content, &[]));
        let main = write_vox_chunk(b"MAIN", &[], &children);
        let mut out = Vec::with_capacity(8 + main.len());
        out.extend_from_slice(b"VOX ");
        out.extend_from_slice(&150u32.to_le_bytes());
        out.extend_from_slice(&main);
        return out;
    }

    let mut min_x = i32::MAX;
    let mut min_y = i32::MAX;
    let mut min_z = i32::MAX;
    let mut max_x = i32::MIN;
    let mut max_y = i32::MIN;
    let mut max_z = i32::MIN;

    let mut palette: Vec<[u8; 3]> = Vec::new();
    let mut color_map: HashMap<u32, u8> = HashMap::new();

    for v in voxels {
        min_x = min_x.min(v[0]);
        min_y = min_y.min(v[1]);
        min_z = min_z.min(v[2]);
        max_x = max_x.max(v[0]);
        max_y = max_y.max(v[1]);
        max_z = max_z.max(v[2]);

        let rgb = (v[3] as u32) & 0x00ff_ffff;
        if !color_map.contains_key(&rgb) && palette.len() < 255 {
            let idx = (palette.len() + 1) as u8;
            palette.push([
                ((rgb >> 16) & 0xff) as u8,
                ((rgb >> 8) & 0xff) as u8,
                (rgb & 0xff) as u8,
            ]);
            color_map.insert(rgb, idx);
        }
    }

    let resolve_color = |rgb24: u32| -> u8 {
        if let Some(&idx) = color_map.get(&rgb24) {
            return idx;
        }
        let r = ((rgb24 >> 16) & 0xff) as i32;
        let g = ((rgb24 >> 8) & 0xff) as i32;
        let b = (rgb24 & 0xff) as i32;
        let mut best_idx = 1u8;
        let mut best_dist = i32::MAX;
        for (i, c) in palette.iter().enumerate() {
            let dr = r - c[0] as i32;
            let dg = g - c[1] as i32;
            let db = b - c[2] as i32;
            let dist = dr * dr + dg * dg + db * db;
            if dist < best_dist {
                best_dist = dist;
                best_idx = (i + 1) as u8;
            }
        }
        best_idx
    };

    // Coordinate conversion: voxlshape Y-up -> MagicaVoxel Z-up (vx = x, vy = -z, vz = y)
    let sx = (max_x - min_x + 1).max(1);
    let sy = (max_z - min_z + 1).max(1);
    let sz = (max_y - min_y + 1).max(1);

    let mut children: Vec<u8> = Vec::new();

    if sx <= 256 && sy <= 256 && sz <= 256 {
        let mut size_content = Vec::with_capacity(12);
        size_content.extend_from_slice(&(sx as u32).to_le_bytes());
        size_content.extend_from_slice(&(sy as u32).to_le_bytes());
        size_content.extend_from_slice(&(sz as u32).to_le_bytes());

        let mut xyzi_content = Vec::with_capacity(4 + voxels.len() * 4);
        xyzi_content.extend_from_slice(&(voxels.len() as u32).to_le_bytes());
        for v in voxels {
            let vx = (v[0] - min_x).clamp(0, 255) as u8;
            let vy = (max_z - v[2]).clamp(0, 255) as u8;
            let vz = (v[1] - min_y).clamp(0, 255) as u8;
            let ci = resolve_color((v[3] as u32) & 0x00ff_ffff);
            xyzi_content.push(vx);
            xyzi_content.push(vy);
            xyzi_content.push(vz);
            xyzi_content.push(ci);
        }

        children.extend_from_slice(&write_vox_chunk(b"SIZE", &size_content, &[]));
        children.extend_from_slice(&write_vox_chunk(b"XYZI", &xyzi_content, &[]));
    } else {
        // Large shape (> 256): tile into 256^3 sub-models with nTRN/nGRP/nSHP scene graph
        let mut tiles: HashMap<(i32, i32, i32), Vec<[u8; 4]>> = HashMap::new();
        for v in voxels {
            let gx = v[0] - min_x;
            let gy = max_z - v[2];
            let gz = v[1] - min_y;
            let tx = gx.div_euclid(256);
            let ty = gy.div_euclid(256);
            let tz = gz.div_euclid(256);
            let lx = gx.rem_euclid(256) as u8;
            let ly = gy.rem_euclid(256) as u8;
            let lz = gz.rem_euclid(256) as u8;
            let ci = resolve_color((v[3] as u32) & 0x00ff_ffff);
            tiles.entry((tx, ty, tz)).or_default().push([lx, ly, lz, ci]);
        }

        let mut tile_list: Vec<((i32, i32, i32), Vec<[u8; 4]>)> = tiles.into_iter().collect();
        tile_list.sort_by_key(|(k, _)| *k);

        let mut model_chunks: Vec<u8> = Vec::new();
        let mut node_chunks: Vec<u8> = Vec::new();
        let mut child_trn_ids: Vec<u32> = Vec::new();
        let mut next_node_id: u32 = 2; // 0 = root nTRN, 1 = root nGRP

        for (model_id, ((tx, ty, tz), list)) in tile_list.iter().enumerate() {
            let mut max_lx = 0u8;
            let mut max_ly = 0u8;
            let mut max_lz = 0u8;
            for item in list {
                max_lx = max_lx.max(item[0]);
                max_ly = max_ly.max(item[1]);
                max_lz = max_lz.max(item[2]);
            }
            let tile_sx = (max_lx as u32) + 1;
            let tile_sy = (max_ly as u32) + 1;
            let tile_sz = (max_lz as u32) + 1;

            let mut size_c = Vec::with_capacity(12);
            size_c.extend_from_slice(&tile_sx.to_le_bytes());
            size_c.extend_from_slice(&tile_sy.to_le_bytes());
            size_c.extend_from_slice(&tile_sz.to_le_bytes());

            let mut xyzi_c = Vec::with_capacity(4 + list.len() * 4);
            xyzi_c.extend_from_slice(&(list.len() as u32).to_le_bytes());
            for item in list {
                xyzi_c.extend_from_slice(item);
            }

            model_chunks.extend_from_slice(&write_vox_chunk(b"SIZE", &size_c, &[]));
            model_chunks.extend_from_slice(&write_vox_chunk(b"XYZI", &xyzi_c, &[]));

            let trn_id = next_node_id;
            let shp_id = next_node_id + 1;
            next_node_id += 2;
            child_trn_ids.push(trn_id);

            let cx_off = tx * 256 + (tile_sx as i32) / 2 - sx / 2;
            let cy_off = ty * 256 + (tile_sy as i32) / 2 - sy / 2;
            let cz_off = tz * 256 + (tile_sz as i32) / 2 - sz / 2;
            let t_str = format!("{} {} {}", cx_off, cy_off, cz_off);

            let mut trn_c = Vec::new();
            trn_c.extend_from_slice(&trn_id.to_le_bytes());
            trn_c.extend_from_slice(&write_vox_dict(&[]));
            trn_c.extend_from_slice(&shp_id.to_le_bytes());
            trn_c.extend_from_slice(&(-1i32).to_le_bytes());
            trn_c.extend_from_slice(&0u32.to_le_bytes());
            trn_c.extend_from_slice(&1u32.to_le_bytes());
            trn_c.extend_from_slice(&write_vox_dict(&[("_t", &t_str)]));
            node_chunks.extend_from_slice(&write_vox_chunk(b"nTRN", &trn_c, &[]));

            let mut shp_c = Vec::new();
            shp_c.extend_from_slice(&shp_id.to_le_bytes());
            shp_c.extend_from_slice(&write_vox_dict(&[]));
            shp_c.extend_from_slice(&1u32.to_le_bytes());
            shp_c.extend_from_slice(&(model_id as u32).to_le_bytes());
            shp_c.extend_from_slice(&write_vox_dict(&[]));
            node_chunks.extend_from_slice(&write_vox_chunk(b"nSHP", &shp_c, &[]));
        }

        // Root nTRN (0) -> Root nGRP (1)
        let mut root_trn = Vec::new();
        root_trn.extend_from_slice(&0u32.to_le_bytes());
        root_trn.extend_from_slice(&write_vox_dict(&[]));
        root_trn.extend_from_slice(&1u32.to_le_bytes());
        root_trn.extend_from_slice(&(-1i32).to_le_bytes());
        root_trn.extend_from_slice(&(-1i32).to_le_bytes());
        root_trn.extend_from_slice(&1u32.to_le_bytes());
        root_trn.extend_from_slice(&write_vox_dict(&[]));

        let mut root_grp = Vec::new();
        root_grp.extend_from_slice(&1u32.to_le_bytes());
        root_grp.extend_from_slice(&write_vox_dict(&[]));
        root_grp.extend_from_slice(&(child_trn_ids.len() as u32).to_le_bytes());
        for id in &child_trn_ids {
            root_grp.extend_from_slice(&id.to_le_bytes());
        }

        children.extend_from_slice(&model_chunks);
        children.extend_from_slice(&write_vox_chunk(b"nTRN", &root_trn, &[]));
        children.extend_from_slice(&write_vox_chunk(b"nGRP", &root_grp, &[]));
        children.extend_from_slice(&node_chunks);
    }

    // RGBA Palette chunk (256 * 4 bytes)
    let mut rgba_content = vec![0u8; 256 * 4];
    for i in 0..255 {
        let base = i * 4;
        if let Some(c) = palette.get(i) {
            rgba_content[base] = c[0];
            rgba_content[base + 1] = c[1];
            rgba_content[base + 2] = c[2];
            rgba_content[base + 3] = 255;
        } else {
            rgba_content[base] = 128;
            rgba_content[base + 1] = 128;
            rgba_content[base + 2] = 128;
            rgba_content[base + 3] = 255;
        }
    }
    children.extend_from_slice(&write_vox_chunk(b"RGBA", &rgba_content, &[]));

    let main_chunk = write_vox_chunk(b"MAIN", &[], &children);
    let mut file = Vec::with_capacity(8 + main_chunk.len());
    file.extend_from_slice(b"VOX ");
    file.extend_from_slice(&150u32.to_le_bytes());
    file.extend_from_slice(&main_chunk);
    file
}

fn crc32_ieee(data: &[u8]) -> u32 {
    let mut crc: u32 = 0xffff_ffff;
    for &byte in data {
        crc ^= byte as u32;
        for _ in 0..8 {
            if (crc & 1) != 0 {
                crc = (crc >> 1) ^ 0xedb8_8320;
            } else {
                crc >>= 1;
            }
        }
    }
    !crc
}

pub fn build_zip_archive(entries: &[(String, Vec<u8>)]) -> Vec<u8> {
    let mut local_parts: Vec<u8> = Vec::new();
    let mut central_parts: Vec<u8> = Vec::new();

    for (name, data) in entries {
        let name_bytes = name.as_bytes();
        let crc = crc32_ieee(data);
        let size = data.len() as u32;
        let offset = local_parts.len() as u32;

        // Local file header (STORE method = 0)
        local_parts.extend_from_slice(&0x0403_4b50u32.to_le_bytes());
        local_parts.extend_from_slice(&20u16.to_le_bytes());
        local_parts.extend_from_slice(&0u16.to_le_bytes());
        local_parts.extend_from_slice(&0u16.to_le_bytes());
        local_parts.extend_from_slice(&0u16.to_le_bytes());
        local_parts.extend_from_slice(&0u16.to_le_bytes());
        local_parts.extend_from_slice(&crc.to_le_bytes());
        local_parts.extend_from_slice(&size.to_le_bytes());
        local_parts.extend_from_slice(&size.to_le_bytes());
        local_parts.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
        local_parts.extend_from_slice(&0u16.to_le_bytes());
        local_parts.extend_from_slice(name_bytes);
        local_parts.extend_from_slice(data);

        // Central directory header
        central_parts.extend_from_slice(&0x0201_4b50u32.to_le_bytes());
        central_parts.extend_from_slice(&20u16.to_le_bytes());
        central_parts.extend_from_slice(&20u16.to_le_bytes());
        central_parts.extend_from_slice(&0u16.to_le_bytes());
        central_parts.extend_from_slice(&0u16.to_le_bytes());
        central_parts.extend_from_slice(&0u16.to_le_bytes());
        central_parts.extend_from_slice(&0u16.to_le_bytes());
        central_parts.extend_from_slice(&crc.to_le_bytes());
        central_parts.extend_from_slice(&size.to_le_bytes());
        central_parts.extend_from_slice(&size.to_le_bytes());
        central_parts.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
        central_parts.extend_from_slice(&0u16.to_le_bytes());
        central_parts.extend_from_slice(&0u16.to_le_bytes());
        central_parts.extend_from_slice(&0u16.to_le_bytes());
        central_parts.extend_from_slice(&0u16.to_le_bytes());
        central_parts.extend_from_slice(&0u32.to_le_bytes());
        central_parts.extend_from_slice(&offset.to_le_bytes());
        central_parts.extend_from_slice(name_bytes);
    }

    let central_offset = local_parts.len() as u32;
    let central_size = central_parts.len() as u32;
    let count = entries.len() as u16;

    let mut out = Vec::with_capacity(local_parts.len() + central_parts.len() + 22);
    out.extend_from_slice(&local_parts);
    out.extend_from_slice(&central_parts);
    out.extend_from_slice(&0x0605_4b50u32.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&count.to_le_bytes());
    out.extend_from_slice(&count.to_le_bytes());
    out.extend_from_slice(&central_size.to_le_bytes());
    out.extend_from_slice(&central_offset.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out
}

pub fn export_separate_vox_zip_parallel(shapes: &[VoxShapeInput]) -> Vec<u8> {
    let encoded: Vec<(String, Vec<u8>)> = shapes
        .par_iter()
        .filter(|s| !s.voxels.is_empty())
        .map(|s| {
            let vox = encode_vox_v150(&s.voxels);
            (s.name.clone(), vox)
        })
        .collect();

    let mut used: HashMap<String, usize> = HashMap::new();
    let mut entries: Vec<(String, Vec<u8>)> = Vec::with_capacity(encoded.len());
    for (raw_name, vox_bytes) in encoded {
        let clean: String = raw_name
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                    c
                } else {
                    '_'
                }
            })
            .collect();
        let base = if clean.is_empty() {
            "shape".to_string()
        } else {
            clean
        };
        let key = base.to_lowercase();
        let n = used.entry(key).or_insert(0);
        *n += 1;
        let filename = if *n == 1 {
            format!("{}.vox", base)
        } else {
            format!("{}_{}.vox", base, *n)
        };
        entries.push((filename, vox_bytes));
    }

    build_zip_archive(&entries)
}
