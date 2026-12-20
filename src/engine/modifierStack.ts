import {
  AppliedModifierEntry,
  ArrayModifierOptions,
  AutoShadeModifierOptions,
  BrickModifierOptions,
  CleanupModifierOptions,
  DeformModifierOptions,
  DitherModifierOptions,
  FacadeModifierOptions,
  HollowModifierOptions,
  OutlineModifierOptions,
  PatternModifierOptions,
  SculptModifierOptions,
  ShatterModifierOptions,
  SymmetryModifierOptions,
  VoxelShape,
  WeatheringModifierOptions,
} from '../types/voxel';
import {
  applyAutoShadeModifier,
  applyBrickModifier,
  applyFacadeModifier,
  applyHollowModifier,
  applySculptModifier,
  applyWeatheringModifier,
  computeArrayModifier,
} from './proceduralModifiers';
import {
  FloraScatterModifierOptions,
  IslandTaperModifierOptions,
  IvyOvergrowModifierOptions,
  TerracesModifierOptions,
} from '../types/voxel';
import {
  applyFloraScatterModifier,
  applyIslandTaperModifier,
  applyIvyOvergrowModifier,
  applyTerracesModifier,
} from './v11Modifiers';
import {
  applyCleanupModifier,
  applyDeformModifier,
  applyDitherModifier,
  applyOutlineModifier,
  applyPatternModifier,
  applyShatterModifier,
  applySymmetryModifier,
} from './extraModifiers';

export function evaluateModifierEntry(
  voxels: Record<string, string>,
  entry: AppliedModifierEntry
): Record<string, string> {
  if (!entry.enabled) return voxels;
  const opts = entry.options;
  switch (entry.type) {
    case 'bricks':
      return applyBrickModifier(voxels, opts as unknown as BrickModifierOptions);
    case 'weathering':
      return applyWeatheringModifier(voxels, opts as unknown as WeatheringModifierOptions);
    case 'facade':
      return applyFacadeModifier(voxels, opts as unknown as FacadeModifierOptions);
    case 'sculpt':
      return applySculptModifier(voxels, opts as unknown as SculptModifierOptions);
    case 'autoshade':
      return applyAutoShadeModifier(voxels, opts as unknown as AutoShadeModifierOptions);
    case 'array':
      return computeArrayModifier(voxels, opts as unknown as ArrayModifierOptions).mergedVoxels;
    case 'hollow':
      return applyHollowModifier(voxels, opts as unknown as HollowModifierOptions);
    case 'deform':
      return applyDeformModifier(voxels, opts as unknown as DeformModifierOptions);
    case 'outline':
      return applyOutlineModifier(voxels, opts as unknown as OutlineModifierOptions);
    case 'pattern':
      return applyPatternModifier(voxels, opts as unknown as PatternModifierOptions);
    case 'shatter':
      return applyShatterModifier(voxels, opts as unknown as ShatterModifierOptions);
    case 'dither':
      return applyDitherModifier(voxels, opts as unknown as DitherModifierOptions);
    case 'cleanup':
      return applyCleanupModifier(voxels, opts as unknown as CleanupModifierOptions);
    case 'symmetry':
      return applySymmetryModifier(voxels, opts as unknown as SymmetryModifierOptions);
    case 'island_taper':
      return applyIslandTaperModifier(voxels, opts as unknown as IslandTaperModifierOptions);
    case 'flora_scatter':
      return applyFloraScatterModifier(voxels, opts as unknown as FloraScatterModifierOptions);
    case 'terraces':
      return applyTerracesModifier(voxels, opts as unknown as TerracesModifierOptions);
    case 'ivy_overgrow':
      return applyIvyOvergrowModifier(voxels, opts as unknown as IvyOvergrowModifierOptions);
    case 'boolean':
    default:
      return voxels;
  }
}

export function evaluateModifierStack(
  baseVoxels: Record<string, string>,
  stack: AppliedModifierEntry[]
): Record<string, string> {
  let current = baseVoxels;
  for (const entry of stack) {
    if (!entry.enabled) continue;
    current = evaluateModifierEntry(current, entry);
  }
  return current;
}

export function rebuildShapeFromStack(shape: VoxelShape, nextStack: AppliedModifierEntry[]): VoxelShape {
  const base = shape.baseVoxels ?? shape.voxels;
  const nextVoxels = evaluateModifierStack(base, nextStack);
  return {
    ...shape,
    baseVoxels: base,
    modifierStack: nextStack,
    voxels: nextVoxels,
  };
}
