import { MaterialFinish, VoxelMaterial, VoxelMaterialOverrides } from '../types/voxel';

export const BUILTIN_MATERIAL_IDS: Record<Exclude<MaterialFinish, 'custom'>, string> = {
  matte: 'mat_matte',
  satin: 'mat_satin',
  ceramic: 'mat_ceramic',
  metal: 'mat_metal',
  emissive: 'mat_emissive',
  glass: 'mat_glass',
};

export const BUILTIN_VOXEL_MATERIALS: VoxelMaterial[] = [
  {
    id: 'mat_matte',
    name: 'Matte',
    finish: 'matte',
    roughness: 0.82,
    metalness: 0.03,
    opacity: 1.0,
    emissionStrength: 0.0,
    clearcoat: 0.0,
    ior: 1.45,
    bumpStrength: 0.85,
  },
  {
    id: 'mat_satin',
    name: 'Satin',
    finish: 'satin',
    roughness: 0.45,
    metalness: 0.12,
    opacity: 1.0,
    emissionStrength: 0.0,
    clearcoat: 0.0,
    ior: 1.48,
    bumpStrength: 0.8,
  },
  {
    id: 'mat_ceramic',
    name: 'Ceramic',
    finish: 'ceramic',
    roughness: 0.2,
    metalness: 0.06,
    opacity: 1.0,
    emissionStrength: 0.0,
    clearcoat: 0.85,
    ior: 1.52,
    bumpStrength: 0.65,
  },
  {
    id: 'mat_metal',
    name: 'Metal',
    finish: 'metal',
    roughness: 0.26,
    metalness: 0.88,
    opacity: 1.0,
    emissionStrength: 0.0,
    clearcoat: 0.0,
    ior: 1.5,
    bumpStrength: 0.55,
  },
  {
    id: 'mat_emissive',
    name: 'Emissive',
    finish: 'emissive',
    roughness: 0.38,
    metalness: 0.0,
    opacity: 1.0,
    emissionStrength: 1.4,
    clearcoat: 0.0,
    ior: 1.5,
    bumpStrength: 0.35,
  },
  {
    id: 'mat_glass',
    name: 'Glass',
    finish: 'glass',
    roughness: 0.08,
    metalness: 0.05,
    opacity: 0.42,
    emissionStrength: 0.0,
    clearcoat: 0.9,
    ior: 1.5,
    bumpStrength: 0.2,
  },
  {
    id: 'mat_chrome',
    name: 'Chrome',
    finish: 'custom',
    roughness: 0.06,
    metalness: 1.0,
    opacity: 1.0,
    emissionStrength: 0.0,
    clearcoat: 0.0,
    ior: 1.5,
    bumpStrength: 0.15,
  },
  {
    id: 'mat_rubber',
    name: 'Rubber',
    finish: 'custom',
    roughness: 0.96,
    metalness: 0.0,
    opacity: 1.0,
    emissionStrength: 0.0,
    clearcoat: 0.0,
    ior: 1.45,
    bumpStrength: 1.0,
  },
  {
    id: 'mat_frosted_glass',
    name: 'Frosted Glass',
    finish: 'glass',
    roughness: 0.42,
    metalness: 0.02,
    opacity: 0.58,
    emissionStrength: 0.0,
    clearcoat: 0.25,
    ior: 1.46,
    bumpStrength: 0.7,
  },
  {
    id: 'mat_neon',
    name: 'Neon Glow',
    finish: 'emissive',
    roughness: 0.25,
    metalness: 0.0,
    opacity: 1.0,
    emissionStrength: 2.6,
    clearcoat: 0.0,
    ior: 1.5,
    bumpStrength: 0.15,
  },
];

const BUILTIN_MAP = new Map<string, VoxelMaterial>(
  BUILTIN_VOXEL_MATERIALS.map((m) => [m.id, m])
);

export function clamp01(v: number, fallback = 0): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

export function clampRange(v: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

export function getAllAvailableMaterials(modelMaterials?: VoxelMaterial[]): VoxelMaterial[] {
  if (!modelMaterials || modelMaterials.length === 0) {
    return BUILTIN_VOXEL_MATERIALS;
  }
  const byId = new Map<string, VoxelMaterial>();
  for (const m of BUILTIN_VOXEL_MATERIALS) {
    byId.set(m.id, m);
  }
  for (const m of modelMaterials) {
    if (m && m.id) byId.set(m.id, m);
  }
  return Array.from(byId.values());
}

export function getBaseMaterialForFinish(
  finish: MaterialFinish,
  overrides?: VoxelMaterialOverrides
): VoxelMaterial {
  const key = finish === 'custom' ? 'matte' : finish;
  const preset = BUILTIN_MAP.get(BUILTIN_MATERIAL_IDS[key]) || BUILTIN_VOXEL_MATERIALS[0];
  if (!overrides) return preset;
  return {
    ...preset,
    id: `${preset.id}_ov`,
    finish,
    roughness: overrides.roughness !== undefined ? clamp01(overrides.roughness, preset.roughness) : preset.roughness,
    metalness: overrides.metalness !== undefined ? clamp01(overrides.metalness, preset.metalness) : preset.metalness,
    opacity: overrides.opacity !== undefined ? clamp01(overrides.opacity, preset.opacity) : preset.opacity,
    emissionStrength:
      overrides.emissionStrength !== undefined
        ? clampRange(overrides.emissionStrength, 0, 4, preset.emissionStrength)
        : preset.emissionStrength,
    clearcoat:
      overrides.clearcoat !== undefined ? clamp01(overrides.clearcoat, preset.clearcoat ?? 0) : preset.clearcoat,
    ior: overrides.ior !== undefined ? clampRange(overrides.ior, 1.0, 2.5, preset.ior ?? 1.5) : preset.ior,
    bumpStrength:
      overrides.bumpStrength !== undefined
        ? clamp01(overrides.bumpStrength, preset.bumpStrength ?? 0.7)
        : preset.bumpStrength,
  };
}

export function resolveVoxelMaterial(
  materialId: string | undefined | null,
  modelMaterials: VoxelMaterial[] | undefined,
  fallbackFinish: MaterialFinish,
  fallbackOverrides?: VoxelMaterialOverrides
): VoxelMaterial {
  if (!materialId) {
    return getBaseMaterialForFinish(fallbackFinish, fallbackOverrides);
  }
  if (modelMaterials && modelMaterials.length > 0) {
    const custom = modelMaterials.find((m) => m.id === materialId);
    if (custom) return custom;
  }
  const builtIn = BUILTIN_MAP.get(materialId);
  if (builtIn) return builtIn;
  return getBaseMaterialForFinish(fallbackFinish, fallbackOverrides);
}

export function isTransparentMaterial(mat: VoxelMaterial): boolean {
  return mat.opacity < 0.99 || mat.finish === 'glass';
}

export function isEmissiveMaterial(mat: VoxelMaterial): boolean {
  return mat.emissionStrength > 0.01 || mat.finish === 'emissive';
}

export function materialKey(mat: VoxelMaterial): string {
  return `${mat.finish}|${mat.roughness.toFixed(3)}|${mat.metalness.toFixed(3)}|${mat.opacity.toFixed(3)}|${mat.emissionStrength.toFixed(3)}|${(mat.clearcoat ?? 0).toFixed(3)}|${(mat.ior ?? 1.5).toFixed(2)}|${(mat.bumpStrength ?? 0.7).toFixed(2)}`;
}

export function createCustomVoxelMaterial(
  name: string,
  base?: Partial<VoxelMaterial>
): VoxelMaterial {
  const id = `mat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    name: name.trim() || 'Custom Material',
    finish: base?.finish ?? 'custom',
    roughness: clamp01(base?.roughness ?? 0.45, 0.45),
    metalness: clamp01(base?.metalness ?? 0.0, 0.0),
    opacity: clamp01(base?.opacity ?? 1.0, 1.0),
    emissionStrength: clampRange(base?.emissionStrength ?? 0.0, 0.0, 4.0, 0.0),
    clearcoat: clamp01(base?.clearcoat ?? 0.0, 0.0),
    ior: clampRange(base?.ior ?? 1.5, 1.0, 2.5, 1.5),
    bumpStrength: clamp01(base?.bumpStrength ?? 0.7, 0.7),
  };
}

export function sanitizeVoxelMaterial(raw: unknown): VoxelMaterial | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' && o.id.trim() ? o.id.trim() : '';
  if (!id) return null;
  const finishRaw = o.finish;
  const finish: MaterialFinish =
    finishRaw === 'matte' ||
    finishRaw === 'satin' ||
    finishRaw === 'ceramic' ||
    finishRaw === 'metal' ||
    finishRaw === 'emissive' ||
    finishRaw === 'glass' ||
    finishRaw === 'custom'
      ? finishRaw
      : 'custom';
  return {
    id,
    name: typeof o.name === 'string' && o.name.trim() ? o.name.trim() : 'Material',
    finish,
    roughness: clamp01(Number(o.roughness), 0.78),
    metalness: clamp01(Number(o.metalness), 0.0),
    opacity: clamp01(Number(o.opacity ?? 1), 1.0),
    emissionStrength: clampRange(Number(o.emissionStrength ?? 0), 0, 4, 0),
    clearcoat: clamp01(Number(o.clearcoat ?? 0), 0),
    ior: clampRange(Number(o.ior ?? 1.5), 1.0, 2.5, 1.5),
    bumpStrength: clamp01(Number(o.bumpStrength ?? 0.7), 0.7),
  };
}
