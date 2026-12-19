import { ShapeGroup, VoxelShape } from '../types/voxel';

/**
 * Collect groupId and all of its nested descendant group IDs (cycle-safe).
 */
export function getDescendantGroupIds(groups: ShapeGroup[], rootGroupId: string): Set<string> {
  const result = new Set<string>([rootGroupId]);
  const childrenByParent = new Map<string, string[]>();
  for (const g of groups) {
    if (!g.parentId) continue;
    const list = childrenByParent.get(g.parentId);
    if (list) list.push(g.id);
    else childrenByParent.set(g.parentId, [g.id]);
  }
  const stack: string[] = [rootGroupId];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    const kids = childrenByParent.get(curr);
    if (!kids) continue;
    for (const kid of kids) {
      if (!result.has(kid)) {
        result.add(kid);
        stack.push(kid);
      }
    }
  }
  return result;
}

/**
 * Return true if candidateGroupId is ancestorGroupId itself or nested inside it.
 */
export function isGroupInsideAncestor(
  groups: ShapeGroup[],
  candidateGroupId: string,
  ancestorGroupId: string
): boolean {
  return getDescendantGroupIds(groups, ancestorGroupId).has(candidateGroupId);
}

/**
 * Collect all shape IDs belonging directly to groupId or any nested child group.
 */
export function getGroupMemberShapeIds(
  shapes: VoxelShape[],
  groups: ShapeGroup[],
  groupId: string
): string[] {
  const groupIds = getDescendantGroupIds(groups, groupId);
  return shapes.filter((s) => s.groupId && groupIds.has(s.groupId)).map((s) => s.id);
}

/**
 * Compute nesting depth (0 = root) with cycle protection.
 */
export function getGroupDepth(groups: ShapeGroup[], groupId: string): number {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const visited = new Set<string>();
  let depth = 0;
  let curr = byId.get(groupId);
  while (curr?.parentId && !visited.has(curr.parentId)) {
    visited.add(curr.parentId);
    const parent = byId.get(curr.parentId);
    if (!parent) break;
    depth++;
    curr = parent;
  }
  return depth;
}

/**
 * Build a readable breadcrumb path such as "Character / Head / Eyes".
 */
export function getGroupPathLabel(groups: ShapeGroup[], groupId: string): string {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const visited = new Set<string>();
  const parts: string[] = [];
  let curr = byId.get(groupId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    parts.unshift(curr.name);
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  return parts.join(' / ');
}

/**
 * Return groups in depth-first hierarchical order for clean dropdown menus.
 */
export function getGroupsInTreeOrder(groups: ShapeGroup[]): Array<{ group: ShapeGroup; depth: number }> {
  const byId = new Set(groups.map((g) => g.id));
  const childrenByParent = new Map<string, ShapeGroup[]>();
  const roots: ShapeGroup[] = [];
  for (const g of groups) {
    if (!g.parentId || !byId.has(g.parentId) || g.parentId === g.id) {
      roots.push(g);
    } else {
      const list = childrenByParent.get(g.parentId);
      if (list) list.push(g);
      else childrenByParent.set(g.parentId, [g]);
    }
  }
  const visited = new Set<string>();
  const out: Array<{ group: ShapeGroup; depth: number }> = [];
  const walk = (g: ShapeGroup, depth: number) => {
    if (visited.has(g.id)) return;
    visited.add(g.id);
    out.push({ group: g, depth });
    const kids = childrenByParent.get(g.id) || [];
    for (const k of kids) walk(k, depth + 1);
  };
  for (const r of roots) walk(r, 0);
  // Safety fallback for any orphaned cycles
  for (const g of groups) {
    if (!visited.has(g.id)) walk(g, 0);
  }
  return out;
}
