import React, { useState } from 'react';
import { CustomColorInput } from './CustomColorInput';
import {
  Plus,
  Copy,
  ClipboardPaste,
  Trash2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Combine,
  Split,
  RotateCcw,
  FlipHorizontal2,
  FlipVertical2,
  Crosshair,
  Box,
  Paintbrush,
  Dices,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Wand2,
  Folder,
  FolderOpen,
  FolderPlus,
  ArrowDownToLine,
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  AlignHorizontalSpaceAround,
  Code2,
} from 'lucide-react';
import {
  BrushSettings,
  MaterialFinish,
  ShapeGroup,
  Vec3,
  VoxelMaterialOverrides,
  VoxelShape,
  WholeShapePaintConfig,
  WholeShapePaintMode,
} from '../types/voxel';
import { getShapeBounds, getVoxelCount, integerPivotForBounds } from '../engine/voxelMath';
import {
  getDescendantGroupIds,
  getGroupMemberShapeIds,
  getGroupsInTreeOrder,
  isGroupInsideAncestor,
} from '../engine/groupUtils';
import { VoxelScaleMode } from '../engine/voxelScale';
import { ShapePreview3D } from './ShapePreview3D';

export type AlignMode =
  | 'left'
  | 'centerX'
  | 'right'
  | 'bottom'
  | 'centerY'
  | 'top'
  | 'back'
  | 'centerZ'
  | 'front'
  | 'distributeX'
  | 'distributeZ';

interface ShapesPanelProps {
  shapes: VoxelShape[];
  groups: ShapeGroup[];
  selectedShapeIds: string[];
  selectedGroupId: string | null;
  clipboardCount: number;
  onSelectShape: (id: string, additive: boolean) => void;
  onSelectGroup: (groupId: string, additive: boolean) => void;
  onOpenShapeCreator: () => void;
  onCopyShapes: () => void;
  onPasteShapes: () => void;
  onDuplicateShapes: () => void;
  onDeleteShapes: () => void;
  onMergeSelected: () => void;
  onSplitSelected: () => void;
  onBooleanSelected?: (op: 'union' | 'subtract' | 'intersect') => void;
  onRenameShape: (id: string, name: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLocked: (id: string) => void;
  onCreateGroup: (parentId?: string) => void;
  onRenameGroup: (id: string, name: string) => void;
  onToggleGroupCollapsed: (id: string) => void;
  onToggleGroupVisible: (id: string) => void;
  onToggleGroupLocked: (id: string) => void;
  onDeleteGroup: (id: string) => void;
  onAssignShapeGroup: (shapeId: string, groupId: string | undefined) => void;
  onMoveGroupParent: (groupId: string, parentId: string | undefined) => void;
  onUpdateGroupMeta?: (
    id: string,
    patch: { pivot?: Vec3; tags?: string[]; props?: Record<string, string | number | boolean> }
  ) => void;
  onUpdateShapeMeta?: (
    id: string,
    patch: { tags?: string[]; props?: Record<string, string | number | boolean> }
  ) => void;
  showBulkActions?: boolean;
  showModifiersButton?: boolean;
  showAdvancedTransform?: boolean;
  showPaintEntireShape?: boolean;
  onDropToFloor: () => void;
  onAlignShapes: (mode: AlignMode) => void;
  onUpdateTransform: (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => void;
  onRotateShape90: (id: string, axis: 'x' | 'y' | 'z', dir: 1 | -1 | 2) => void;
  onRotateShapeEuler: (id: string, degX: number, degY: number, degZ: number) => void;
  scaleMode: VoxelScaleMode;
  onChangeScaleMode: (mode: VoxelScaleMode) => void;
  onScaleShapeUniform: (id: string, factor: number) => void;
  onResizeShapeVoxels: (id: string, w: number, h: number, d: number) => void;
  onUpdatePivot: (id: string, pivot: Vec3) => void;
  onUpdateFinish: (id: string, finish: MaterialFinish) => void;
  onUpdateMaterialOverrides?: (id: string, overrides: VoxelMaterialOverrides | undefined) => void;
  onFlipShape: (id: string, axis: 'x' | 'y' | 'z') => void;
  activeColor: string;
  brush: BrushSettings;
  onUpdateBrush: (updater: (prev: BrushSettings) => BrushSettings) => void;
  onPaintEntireShape: (config: WholeShapePaintConfig) => void;
  onOpenPaletteTab: () => void;
  onOpenModifiers: () => void;
}

const FINISH_OPTIONS: Array<{ id: MaterialFinish; label: string }> = [
  { id: 'matte', label: 'Matte' },
  { id: 'satin', label: 'Satin' },
  { id: 'ceramic', label: 'Ceramic' },
  { id: 'metal', label: 'Metal' },
  { id: 'emissive', label: 'Glow' },
  { id: 'glass', label: 'Glass' },
];

const WHOLE_PAINT_MODES: Array<{ id: WholeShapePaintMode; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'noise', label: 'Noise' },
  { id: 'spray', label: 'Spray' },
  { id: 'shade', label: 'Shade' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'sunlit_ao', label: 'Sunlit' },
  { id: 'palette_scatter', label: 'Scatter' },
];

type ScriptPropValue = string | number | boolean;

function parseScriptPropValue(raw: string): ScriptPropValue {
  const trimmed = raw.trim();
  if (trimmed.toLowerCase() === 'true') return true;
  if (trimmed.toLowerCase() === 'false') return false;
  if (trimmed !== '' && /^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return trimmed;
}

interface VxlsMetadataEditorProps {
  tags?: string[];
  props?: Record<string, ScriptPropValue>;
  pivot?: Vec3;
  showPivot?: boolean;
  onChangeTags: (tags: string[] | undefined) => void;
  onChangeProps: (props: Record<string, ScriptPropValue> | undefined) => void;
  onChangePivot?: (pivot: Vec3 | undefined) => void;
}

const VxlsMetadataEditor: React.FC<VxlsMetadataEditorProps> = ({
  tags,
  props: customProps,
  pivot,
  showPivot = false,
  onChangeTags,
  onChangeProps,
  onChangePivot,
}) => {
  const [open, setOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [propKey, setPropKey] = useState('');
  const [propVal, setPropVal] = useState('');

  const tagList = tags || [];
  const entries = Object.entries(customProps || {});
  const metaCount = tagList.length + entries.length + (showPivot && pivot ? 1 : 0);

  const commitTags = (raw: string) => {
    const parts = raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const next = Array.from(new Set([...tagList, ...parts]));
    onChangeTags(next);
    setTagInput('');
  };

  const removeTag = (tag: string) => {
    const next = tagList.filter((t) => t !== tag);
    onChangeTags(next.length > 0 ? next : undefined);
  };

  const addProp = () => {
    const k = propKey.trim();
    if (!k) return;
    const next: Record<string, ScriptPropValue> = {
      ...(customProps || {}),
      [k]: parseScriptPropValue(propVal),
    };
    onChangeProps(next);
    setPropKey('');
    setPropVal('');
  };

  const removeProp = (k: string) => {
    const next: Record<string, ScriptPropValue> = { ...(customProps || {}) };
    delete next[k];
    onChangeProps(Object.keys(next).length > 0 ? next : undefined);
  };

  return (
    <div className="pt-2 border-t border-[var(--vxl-border-subtle)] space-y-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between text-left cursor-pointer group"
      >
        <span className="text-[11px] font-semibold text-[var(--vxl-text-primary)] flex items-center gap-1.5">
          <Code2 className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
          .vxls Script Metadata
          {metaCount > 0 && (
            <span className="text-[10px] font-mono font-normal text-[var(--vxl-accent-soft)]">
              ({metaCount})
            </span>
          )}
        </span>
        {open ? (
          <ChevronUp className="w-3.5 h-3.5 text-[var(--vxl-text-muted)] group-hover:text-[var(--vxl-text-primary)]" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-[var(--vxl-text-muted)] group-hover:text-[var(--vxl-text-primary)]" />
        )}
      </button>

      {open && (
        <div className="p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2.5">
          {showPivot && onChangePivot && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium text-[var(--vxl-text-muted)]">
                  Group Pivot (voxels)
                </span>
                {pivot ? (
                  <button
                    type="button"
                    onClick={() => onChangePivot(undefined)}
                    className="text-[10px] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] cursor-pointer"
                    title="Clear custom pivot and auto-compute bottom center on export"
                  >
                    Auto
                  </button>
                ) : (
                  <span className="text-[10px] font-mono text-[var(--vxl-text-muted)]">Auto</span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                  <label
                    key={axis}
                    className="flex items-center bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] rounded px-1.5 h-6 focus-within:border-[var(--vxl-accent)]"
                  >
                    <span
                      className={`text-[10px] font-mono font-semibold mr-1 ${
                        idx === 0 ? 'text-[#f87171]' : idx === 1 ? 'text-[#4ade80]' : 'text-[#60a5fa]'
                      }`}
                    >
                      {axis}
                    </span>
                    <input
                      type="number"
                      step={0.5}
                      value={pivot ? pivot[idx] : ''}
                      placeholder="auto"
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '' && !pivot) return;
                        const num = parseFloat(raw);
                        const next: Vec3 = pivot ? [...pivot] : [0, 0, 0];
                        next[idx] = Number.isFinite(num) ? num : 0;
                        onChangePivot(next);
                      }}
                      className="w-full bg-transparent text-[11px] font-mono text-[var(--vxl-text-primary)] placeholder:text-[var(--vxl-text-muted)] focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Tags */}
          <div className="space-y-1">
            <span className="text-[10px] font-medium text-[var(--vxl-text-muted)]">Tags</span>
            {tagList.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {tagList.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--vxl-accent-tint)] border border-[var(--vxl-accent-border)] text-[10px] font-mono text-[var(--vxl-text-primary)]"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      title={`Remove tag "${tag}"`}
                      className="text-[var(--vxl-text-muted)] hover:text-[var(--vxl-danger)] leading-none cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitTags(tagInput);
                  }
                }}
                placeholder="turret, destructible"
                className="flex-1 min-w-0 h-6 px-1.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] text-[11px] font-mono text-[var(--vxl-text-primary)] placeholder:text-[var(--vxl-text-muted)] focus:outline-none focus:border-[var(--vxl-accent)]"
              />
              <button
                type="button"
                disabled={!tagInput.trim()}
                onClick={() => commitTags(tagInput)}
                className="h-6 px-2 rounded bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-accent)] hover:text-[var(--vxl-text-on-accent)] disabled:opacity-35 border border-[var(--vxl-border-subtle)] text-[10px] font-medium text-[var(--vxl-text-secondary)] cursor-pointer shrink-0"
              >
                Add
              </button>
            </div>
          </div>

          {/* Custom Key/Value Properties */}
          <div className="space-y-1">
            <span className="text-[10px] font-medium text-[var(--vxl-text-muted)]">
              Custom Props (string / number / bool)
            </span>
            {entries.length > 0 && (
              <div className="space-y-1">
                {entries.map(([k, v]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono"
                  >
                    <span className="text-[var(--vxl-text-secondary)] truncate">{k}</span>
                    <span className="text-[var(--vxl-text-muted)] shrink-0">=</span>
                    <span className="text-[var(--vxl-accent-soft)] truncate flex-1 text-right">
                      {typeof v === 'boolean' ? String(v) : String(v)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeProp(k)}
                      title={`Delete "${k}"`}
                      className="text-[var(--vxl-text-muted)] hover:text-[var(--vxl-danger)] pl-0.5 cursor-pointer shrink-0"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={propKey}
                onChange={(e) => setPropKey(e.target.value)}
                placeholder="hp"
                className="w-20 min-w-0 h-6 px-1.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] text-[11px] font-mono text-[var(--vxl-text-primary)] placeholder:text-[var(--vxl-text-muted)] focus:outline-none focus:border-[var(--vxl-accent)]"
              />
              <input
                type="text"
                value={propVal}
                onChange={(e) => setPropVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addProp();
                  }
                }}
                placeholder="100"
                className="flex-1 min-w-0 h-6 px-1.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] text-[11px] font-mono text-[var(--vxl-text-primary)] placeholder:text-[var(--vxl-text-muted)] focus:outline-none focus:border-[var(--vxl-accent)]"
              />
              <button
                type="button"
                disabled={!propKey.trim()}
                onClick={addProp}
                className="h-6 px-2 rounded bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-accent)] hover:text-[var(--vxl-text-on-accent)] disabled:opacity-35 border border-[var(--vxl-border-subtle)] text-[10px] font-medium text-[var(--vxl-text-secondary)] cursor-pointer shrink-0"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const ShapesPanel: React.FC<ShapesPanelProps> = ({
  shapes,
  groups,
  selectedShapeIds,
  selectedGroupId,
  clipboardCount,
  onSelectShape,
  onSelectGroup,
  onOpenShapeCreator,
  onCopyShapes,
  onPasteShapes,
  onDuplicateShapes,
  onDeleteShapes,
  onMergeSelected,
  onSplitSelected,
  onBooleanSelected,
  onRenameShape,
  onToggleVisible,
  onToggleLocked,
  onCreateGroup,
  onRenameGroup,
  onToggleGroupCollapsed,
  onToggleGroupVisible,
  onToggleGroupLocked,
  onDeleteGroup,
  onAssignShapeGroup,
  onMoveGroupParent,
  onUpdateGroupMeta,
  onUpdateShapeMeta,
  onDropToFloor,
  onAlignShapes,
  onUpdateTransform,
  onRotateShape90,
  onRotateShapeEuler,
  scaleMode,
  onChangeScaleMode,
  onScaleShapeUniform,
  onResizeShapeVoxels,
  onUpdatePivot,
  onUpdateFinish,
  onUpdateMaterialOverrides,
  onFlipShape,
  activeColor,
  brush,
  onUpdateBrush,
  onPaintEntireShape,
  onOpenPaletteTab,
  onOpenModifiers,
  showBulkActions = true,
  showModifiersButton = true,
  showAdvancedTransform = true,
  showPaintEntireShape = true,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [dragItem, setDragItem] = useState<{ kind: 'shape' | 'group'; id: string } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | 'root' | null>(null);
  const [paintOpen, setPaintOpen] = useState(false);
  const [paintConfig, setPaintConfig] = useState<WholeShapePaintConfig>({
    mode: 'noise',
    surfaceOnly: true,
    noiseKeepExisting: false,
    gradientAxis: 'y',
    gradientEndColor: '#3b82f6',
    scatterScale: 2,
    seed: 101,
  });

  const selShapeSet = React.useMemo(() => new Set(selectedShapeIds), [selectedShapeIds]);
  const shapeById = React.useMemo(() => {
    const map = new Map<string, VoxelShape>();
    for (const s of shapes) map.set(s.id, s);
    return map;
  }, [shapes]);

  const selectedGroup = selectedGroupId
    ? groups.find((g) => g.id === selectedGroupId) || null
    : null;
  const groupsInTree = React.useMemo(() => getGroupsInTreeOrder(groups), [groups]);

  const memberIdsByGroup = React.useMemo(() => {
    const map = new Map<string, string[]>();
    for (const g of groups) {
      map.set(g.id, getGroupMemberShapeIds(shapes, groups, g.id));
    }
    return map;
  }, [shapes, groups]);

  const primaryShape = React.useMemo(() => {
    for (const id of selectedShapeIds) {
      const found = shapeById.get(id);
      if (found) return found;
    }
    return null;
  }, [selectedShapeIds, shapeById]);

  const primaryBounds = React.useMemo(
    () => (primaryShape ? getShapeBounds(primaryShape.voxels) : null),
    [primaryShape]
  );

  const [resizeDraft, setResizeDraft] = useState<[number, number, number]>([1, 1, 1]);
  const [rotDraft, setRotDraft] = useState<[number, number, number]>([0, 0, 0]);

  React.useEffect(() => {
    if (primaryBounds) {
      setResizeDraft([primaryBounds.size[0], primaryBounds.size[1], primaryBounds.size[2]]);
    }
    setRotDraft([0, 0, 0]);
  }, [primaryShape?.id, primaryBounds?.size[0], primaryBounds?.size[1], primaryBounds?.size[2]]);

  const handlePositionChange = (axisIdx: 0 | 1 | 2, raw: string) => {
    if (!primaryShape) return;
    const val = parseInt(raw, 10);
    if (Number.isNaN(val)) return;
    const pos: Vec3 = [
      Math.round(primaryShape.position[0]),
      Math.round(primaryShape.position[1]),
      Math.round(primaryShape.position[2]),
    ];
    pos[axisIdx] = val;
    onUpdateTransform(primaryShape.id, pos, [0, 0, 0], [1, 1, 1]);
  };

  const alignPivot = (mode: 'bottom' | 'center') => {
    if (!primaryShape || !primaryBounds) return;
    onUpdatePivot(primaryShape.id, integerPivotForBounds(primaryBounds, mode));
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Outliner Action Toolbar */}
      <div className="px-3.5 pt-3 pb-2.5 border-b border-[var(--vxl-border-subtle)] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenShapeCreator}
            className="flex-1 h-8 px-2.5 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[var(--vxl-text-on-accent)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Shape
          </button>
          {showBulkActions && (
            <>
              <button
                type="button"
                onClick={onCopyShapes}
                disabled={selectedShapeIds.length === 0}
                title="Copy Selected Shapes (Ctrl+C)"
                className="h-8 w-8 rounded-md bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] disabled:opacity-35 border border-[var(--vxl-border-subtle)] flex items-center justify-center text-[var(--vxl-text-secondary)] transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onPasteShapes}
                disabled={clipboardCount === 0}
                title={`Paste ${clipboardCount > 0 ? `${clipboardCount} Shape(s)` : 'Shapes'} (Ctrl+V)`}
                className="h-8 w-8 rounded-md bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] disabled:opacity-35 border border-[var(--vxl-border-subtle)] flex items-center justify-center text-[var(--vxl-text-secondary)] transition-colors cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onDeleteShapes}
            disabled={selectedShapeIds.length === 0 && !selectedGroupId}
            title="Delete Selected Shapes or Group (Delete)"
            className="h-8 w-8 rounded-md bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-danger-bg)] disabled:opacity-35 border border-[var(--vxl-border-subtle)] flex items-center justify-center text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-danger)] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Cluster Operations Row */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onDuplicateShapes}
            disabled={selectedShapeIds.length === 0}
            className="flex-1 h-7 px-2 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] disabled:opacity-35 border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-secondary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Duplicate
          </button>
          {showBulkActions && (
            <>
              <button
                type="button"
                onClick={onMergeSelected}
                disabled={selectedShapeIds.length < 2}
                title="Select 2+ shapes (Shift-click) to bake and merge into one voxel cluster"
                className="flex-1 h-7 px-2 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] disabled:opacity-35 border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-secondary)] flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Combine className="w-3 h-3" />
                Merge
              </button>
              <button
                type="button"
                onClick={onSplitSelected}
                disabled={selectedShapeIds.length !== 1}
                title="Split disconnected voxel islands in selected shape into separate movable shapes"
                className="flex-1 h-7 px-2 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] disabled:opacity-35 border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-secondary)] flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Split className="w-3 h-3" />
                Split
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onCreateGroup(undefined)}
            title="New Group / Folder (wraps selected shapes into a group)"
            className={`${
              !showBulkActions ? 'flex-1 px-2 gap-1' : 'w-7'
            } h-7 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-secondary)] flex items-center justify-center transition-colors cursor-pointer shrink-0 whitespace-nowrap`}
          >
            <FolderPlus className="w-3.5 h-3.5" />
            {!showBulkActions && <span>Group</span>}
          </button>
        </div>

        {/* Multi-Shape Boolean CSG Row */}
        {showBulkActions && onBooleanSelected && selectedShapeIds.length >= 2 && (
          <div className="flex items-center gap-1">
            <span className="text-[9px] uppercase tracking-wider text-[var(--vxl-text-muted)] mr-0.5 shrink-0">
              CSG
            </span>
            {(['union', 'subtract', 'intersect'] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => onBooleanSelected(op)}
                title={
                  op === 'union'
                    ? 'Boolean Union selected shapes'
                    : op === 'subtract'
                    ? 'Boolean Subtract remaining selected shapes from the first'
                    : 'Boolean Intersect selected shapes'
                }
                className="flex-1 h-6 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-medium text-[var(--vxl-text-secondary)] capitalize cursor-pointer transition-colors whitespace-nowrap"
              >
                {op}
              </button>
            ))}
          </div>
        )}

        {/* Snap / Drop-to-Floor & Multi-Select Align Row */}
        {selectedShapeIds.length > 0 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onDropToFloor}
              title="Drop selected shape(s) flush onto ground (Y=0) or surface beneath"
              className="flex-1 h-6 px-2 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-medium text-[var(--vxl-text-secondary)] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <ArrowDownToLine className="w-3 h-3 text-[var(--vxl-accent-soft)]" />
              Drop
            </button>
            {showBulkActions && selectedShapeIds.length >= 2 && (
              <>
                <button
                  type="button"
                  onClick={() => onAlignShapes('centerX')}
                  title="Align Centers on X"
                  className="h-6 px-1.5 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-secondary)] flex items-center gap-0.5 cursor-pointer"
                >
                  <AlignHorizontalJustifyCenter className="w-3 h-3" />X
                </button>
                <button
                  type="button"
                  onClick={() => onAlignShapes('bottom')}
                  title="Align Bottoms (Y)"
                  className="h-6 px-1.5 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-secondary)] flex items-center gap-0.5 cursor-pointer"
                >
                  <AlignVerticalJustifyCenter className="w-3 h-3" />Y
                </button>
                <button
                  type="button"
                  onClick={() => onAlignShapes('centerZ')}
                  title="Align Centers on Z"
                  className="h-6 px-1.5 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-secondary)] flex items-center gap-0.5 cursor-pointer"
                >
                  <AlignHorizontalJustifyCenter className="w-3 h-3" />Z
                </button>
                {selectedShapeIds.length >= 3 && (
                  <button
                    type="button"
                    onClick={() => onAlignShapes('distributeX')}
                    title="Distribute Evenly on X"
                    className="h-6 px-1.5 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] text-[var(--vxl-text-secondary)] flex items-center cursor-pointer"
                  >
                    <AlignHorizontalSpaceAround className="w-3 h-3" />
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Shapes Outliner List (with Nested Folders/Groups + Selection + DnD) */}
      <div className="flex-1 min-h-[140px] overflow-y-auto px-2 py-2 space-y-0.5">
        {shapes.length === 0 && groups.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-[var(--vxl-text-muted)]">
            No shapes in model. Create a shape or insert one from the Model Library.
          </div>
        ) : (
          (() => {
            // O(G+S) pre-indexed lookup maps instead of recursive O(G*S) .filter() scans
            const validGroupIds = new Set(groups.map((g) => g.id));
            const childGroupsByParent = new Map<string, ShapeGroup[]>();
            const rootGroups: ShapeGroup[] = [];
            for (const g of groups) {
              if (!g.parentId || !validGroupIds.has(g.parentId) || g.parentId === g.id) {
                rootGroups.push(g);
              } else {
                let list = childGroupsByParent.get(g.parentId);
                if (!list) {
                  list = [];
                  childGroupsByParent.set(g.parentId, list);
                }
                list.push(g);
              }
            }
            const shapesByGroup = new Map<string, VoxelShape[]>();
            const ungrouped: VoxelShape[] = [];
            for (const s of shapes) {
              if (!s.groupId || !validGroupIds.has(s.groupId)) {
                ungrouped.push(s);
              } else {
                let list = shapesByGroup.get(s.groupId);
                if (!list) {
                  list = [];
                  shapesByGroup.set(s.groupId, list);
                }
                list.push(s);
              }
            }

            const handleDropIntoGroup = (targetGroupId: string | undefined) => {
              if (!dragItem) return;
              if (dragItem.kind === 'shape') {
                onAssignShapeGroup(dragItem.id, targetGroupId);
              } else if (dragItem.kind === 'group') {
                if (targetGroupId && isGroupInsideAncestor(groups, targetGroupId, dragItem.id)) {
                  // Prevent nesting a folder inside itself or one of its descendants
                  return;
                }
                if (dragItem.id !== targetGroupId) {
                  onMoveGroupParent(dragItem.id, targetGroupId);
                }
              }
              setDragItem(null);
              setDropTarget(null);
            };

            const renderShapeRow = (shape: VoxelShape, depth: number) => {
              const isSelected = selShapeSet.has(shape.id);
              const count = getVoxelCount(shape.voxels);

              return (
                <div
                  key={shape.id}
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    setDragItem({ kind: 'shape', id: shape.id });
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', `shape:${shape.id}`);
                  }}
                  onDragEnd={() => {
                    setDragItem(null);
                    setDropTarget(null);
                  }}
                  onClick={(e) => onSelectShape(shape.id, e.shiftKey || e.metaKey || e.ctrlKey || e.altKey)}
                  onDoubleClick={() => {
                    setEditingId(shape.id);
                    setNameDraft(shape.name);
                  }}
                  style={{ paddingLeft: `${8 + depth * 14}px` }}
                  className={`group flex items-center gap-2 pr-2 py-1.5 rounded-md cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[var(--vxl-accent-tint)] text-[var(--vxl-text-primary)]'
                      : 'text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-hover-overlay)]'
                  }`}
                >
                  <ShapePreview3D voxels={shape.voxels} size={depth > 0 ? 30 : 34} selected={isSelected} />

                  {editingId === shape.id ? (
                    <input
                      type="text"
                      value={nameDraft}
                      autoFocus
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onBlur={() => {
                        if (nameDraft.trim()) onRenameShape(shape.id, nameDraft.trim());
                        setEditingId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (nameDraft.trim()) onRenameShape(shape.id, nameDraft.trim());
                          setEditingId(null);
                        } else if (e.key === 'Escape') {
                          setEditingId(null);
                        }
                      }}
                      className="flex-1 min-w-0 bg-[var(--vxl-bg-base)] px-1.5 py-0.5 text-xs rounded border border-[var(--vxl-accent)] text-[var(--vxl-text-primary)] focus:outline-none"
                    />
                  ) : (
                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                      <span
                        className={`text-xs truncate leading-tight ${
                          isSelected ? 'font-semibold' : 'font-medium'
                        }`}
                      >
                        {shape.name}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--vxl-text-muted)] mt-0.5">
                        {count.toLocaleString()} vox
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLocked(shape.id);
                      }}
                      title={shape.locked ? 'Unlock shape' : 'Lock shape'}
                      className={`p-1 rounded hover:bg-[var(--vxl-hover-overlay-strong)] transition-colors cursor-pointer ${
                        shape.locked
                          ? 'text-[#f08b49]'
                          : 'text-[var(--vxl-text-muted)] opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {shape.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleVisible(shape.id);
                      }}
                      title={shape.visible ? 'Hide shape' : 'Show shape'}
                      className={`p-1 rounded hover:bg-[var(--vxl-hover-overlay-strong)] transition-colors cursor-pointer ${
                        !shape.visible
                          ? 'text-[var(--vxl-text-muted)]'
                          : 'text-[var(--vxl-text-muted)] opacity-60 group-hover:opacity-100'
                      }`}
                    >
                      {shape.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            };

            const visitedGroups = new Set<string>();
            const renderGroupNode = (grp: ShapeGroup, depth: number): React.ReactNode => {
              if (visitedGroups.has(grp.id)) return null;
              visitedGroups.add(grp.id);

              const childGroups = childGroupsByParent.get(grp.id) || [];
              const directShapes = shapesByGroup.get(grp.id) || [];
              const memberShapeIds = memberIdsByGroup.get(grp.id) || [];
              const isSelectedGroup =
                selectedGroupId === grp.id ||
                (memberShapeIds.length > 0 && memberShapeIds.every((id) => selShapeSet.has(id)));
              const isDropHere = dropTarget === grp.id;

              return (
                <div key={grp.id} className="space-y-0.5">
                  <div
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDragItem({ kind: 'group', id: grp.id });
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', `group:${grp.id}`);
                    }}
                    onDragEnd={() => {
                      setDragItem(null);
                      setDropTarget(null);
                    }}
                    onDragOver={(e) => {
                      if (!dragItem) return;
                      if (dragItem.kind === 'group' && isGroupInsideAncestor(groups, grp.id, dragItem.id)) {
                        return;
                      }
                      e.preventDefault();
                      e.stopPropagation();
                      if (dropTarget !== grp.id) setDropTarget(grp.id);
                    }}
                    onDragLeave={(e) => {
                      e.stopPropagation();
                      if (dropTarget === grp.id) setDropTarget(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleDropIntoGroup(grp.id);
                    }}
                    onClick={(e) => onSelectGroup(grp.id, e.shiftKey || e.metaKey || e.ctrlKey || e.altKey)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingGroupId(grp.id);
                      setGroupNameDraft(grp.name);
                    }}
                    style={{ paddingLeft: `${4 + depth * 14}px` }}
                    className={`group flex items-center gap-1 pr-1.5 py-1.5 rounded-md border cursor-pointer transition-colors ${
                      isDropHere
                        ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent)] text-[var(--vxl-text-primary)]'
                        : isSelectedGroup
                        ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                        : 'bg-[var(--vxl-bg-base)]/60 hover:bg-[var(--vxl-hover-overlay)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-primary)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleGroupCollapsed(grp.id);
                      }}
                      title={grp.collapsed ? 'Expand group' : 'Collapse group'}
                      className="p-0.5 rounded hover:bg-[var(--vxl-hover-overlay-strong)] text-[var(--vxl-text-muted)] shrink-0 cursor-pointer"
                    >
                      {grp.collapsed ? (
                        <ChevronRight className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                    {grp.collapsed ? (
                      <Folder className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)] shrink-0" />
                    ) : (
                      <FolderOpen className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)] shrink-0" />
                    )}
                    {editingGroupId === grp.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={groupNameDraft}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setGroupNameDraft(e.target.value)}
                        onBlur={() => {
                          if (groupNameDraft.trim()) onRenameGroup(grp.id, groupNameDraft.trim());
                          setEditingGroupId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            if (groupNameDraft.trim()) onRenameGroup(grp.id, groupNameDraft.trim());
                            setEditingGroupId(null);
                          } else if (e.key === 'Escape') {
                            setEditingGroupId(null);
                          }
                        }}
                        className="flex-1 min-w-0 bg-[var(--vxl-bg-control)] px-1.5 py-0.5 text-xs rounded border border-[var(--vxl-accent)] text-[var(--vxl-text-primary)] focus:outline-none"
                      />
                    ) : (
                      <span className="flex-1 min-w-0 text-xs font-semibold truncate">
                        {grp.name}{' '}
                        <span className="text-[10px] font-mono font-normal text-[var(--vxl-text-muted)]">
                          ({memberShapeIds.length})
                        </span>
                      </span>
                    )}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCreateGroup(grp.id);
                        }}
                        title="New subfolder inside this group"
                        className="p-1 rounded text-[var(--vxl-text-muted)] hover:text-[var(--vxl-accent-soft)] hover:bg-[var(--vxl-hover-overlay-strong)] opacity-0 group-hover:opacity-100 cursor-pointer"
                      >
                        <FolderPlus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleGroupLocked(grp.id);
                        }}
                        title={grp.locked ? 'Unlock group' : 'Lock group'}
                        className={`p-1 rounded hover:bg-[var(--vxl-hover-overlay-strong)] cursor-pointer ${
                          grp.locked ? 'text-[#f08b49]' : 'text-[var(--vxl-text-muted)] opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {grp.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleGroupVisible(grp.id);
                        }}
                        title={grp.visible ? 'Hide group' : 'Show group'}
                        className="p-1 rounded text-[var(--vxl-text-muted)] hover:bg-[var(--vxl-hover-overlay-strong)] cursor-pointer"
                      >
                        {grp.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteGroup(grp.id);
                        }}
                        title="Ungroup (moves contents up one level)"
                        className="p-1 rounded text-[var(--vxl-text-muted)] hover:text-[var(--vxl-danger)] opacity-0 group-hover:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  {!grp.collapsed && (
                    <div className="space-y-0.5">
                      {childGroups.map((cg) => renderGroupNode(cg, depth + 1))}
                      {directShapes.map((s) => renderShapeRow(s, depth + 1))}
                    </div>
                  )}
                </div>
              );
            };

            return (
              <>
                {rootGroups.map((grp) => renderGroupNode(grp, 0))}
                {/* Fallback for any orphaned cyclic groups */}
                {groups.map((grp) => (visitedGroups.has(grp.id) ? null : renderGroupNode(grp, 0)))}
                {ungrouped.map((s) => renderShapeRow(s, 0))}
                {dragItem && (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropTarget('root');
                    }}
                    onDragLeave={() => {
                      if (dropTarget === 'root') setDropTarget(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropIntoGroup(undefined);
                    }}
                    className={`mt-1.5 py-2 px-2 rounded-md border border-dashed text-center text-[10px] transition-colors ${
                      dropTarget === 'root'
                        ? 'border-[var(--vxl-accent)] bg-[var(--vxl-accent-tint)] text-[var(--vxl-text-primary)]'
                        : 'border-[var(--vxl-border)] text-[var(--vxl-text-muted)]'
                    }`}
                  >
                    Drop here to move to Root
                  </div>
                )}
              </>
            );
          })()
        )}
      </div>

      {/* Combined Scrollable Inspector: Group Controls + Full Shape/Modifiers Controls */}
      {(selectedGroup || (primaryShape && primaryBounds)) && (
        <div className="border-t border-[var(--vxl-border)] bg-[var(--vxl-bg-surface)] overflow-y-auto max-h-[55%] shrink-0">
          {selectedGroup && (
            <div
              className={`px-3.5 py-2.5 space-y-2 ${
                primaryShape && primaryBounds ? 'border-b border-[var(--vxl-border-subtle)]' : ''
              }`}
            >
              {(() => {
                const descIds = getDescendantGroupIds(groups, selectedGroup.id);
                const memberIds = memberIdsByGroup.get(selectedGroup.id) || [];
                const memberSet = new Set(memberIds);
                const subFolderCount = descIds.size - 1;
                let groupVoxels = 0;
                for (const s of shapes) {
                  if (memberSet.has(s.id)) groupVoxels += getVoxelCount(s.voxels);
                }
                const validParents = groupsInTree.filter(({ group }) => !descIds.has(group.id));
                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <FolderOpen className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)] shrink-0" />
                        <span className="text-xs font-semibold text-[var(--vxl-text-primary)] truncate">
                          {selectedGroup.name}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[var(--vxl-text-muted)] whitespace-nowrap shrink-0">
                        {memberIds.length} shape{memberIds.length === 1 ? '' : 's'}
                        {subFolderCount > 0 ? ` · ${subFolderCount} sub` : ''}
                        {groupVoxels > 0 ? ` · ${groupVoxels.toLocaleString()}v` : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[var(--vxl-text-muted)] whitespace-nowrap">
                        Parent Group
                      </span>
                      <select
                        value={selectedGroup.parentId || ''}
                        onChange={(e) =>
                          onMoveGroupParent(selectedGroup.id, e.target.value || undefined)
                        }
                        className="flex-1 max-w-[170px] h-7 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-primary)]"
                      >
                        <option value="">None (Root)</option>
                        {validParents.map(({ group, depth }) => (
                          <option key={group.id} value={group.id}>
                            {'— '.repeat(depth)}
                            {group.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onCreateGroup(selectedGroup.id)}
                        className="flex-1 h-7 px-2 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-secondary)] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <FolderPlus className="w-3 h-3" />
                        Subgroup
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteGroup(selectedGroup.id)}
                        className="h-7 px-2.5 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-danger-bg)] border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-danger)] cursor-pointer whitespace-nowrap"
                      >
                        Ungroup
                      </button>
                    </div>
                    {showAdvancedTransform && onUpdateGroupMeta && (
                      <VxlsMetadataEditor
                        key={`grp-meta-${selectedGroup.id}`}
                        showPivot
                        pivot={selectedGroup.pivot}
                        tags={selectedGroup.tags}
                        props={selectedGroup.props}
                        onChangePivot={(pivot) => onUpdateGroupMeta(selectedGroup.id, { pivot })}
                        onChangeTags={(tags) => onUpdateGroupMeta(selectedGroup.id, { tags })}
                        onChangeProps={(props) => onUpdateGroupMeta(selectedGroup.id, { props })}
                      />
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* Selected Shape / Group Members Transform & Modifiers Inspector */}
          {primaryShape && primaryBounds && (
            <div className="px-3.5 py-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Box className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)] shrink-0" />
                  <span className="text-xs font-semibold text-[var(--vxl-text-primary)] truncate">
                    {primaryShape.name}
                    {selectedShapeIds.length > 1 && (
                      <span className="ml-1.5 text-[10px] font-mono font-normal text-[var(--vxl-text-muted)]">
                        (+{selectedShapeIds.length - 1})
                      </span>
                    )}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[var(--vxl-text-muted)] whitespace-nowrap shrink-0">
                  {primaryBounds.size[0]}×{primaryBounds.size[1]}×{primaryBounds.size[2]}
                </span>
              </div>

          {/* 1-Click Procedural Modifiers Studio (Bricks, Snow/Moss, Facade, Sculpt, Auto-Shade, Array) */}
          {showModifiersButton && (
            <button
              type="button"
              disabled={primaryShape.locked}
              onClick={onOpenModifiers}
              title="Apply procedural bricks, snow, moss, windows, bevels, auto-shading, or arrays"
              className="w-full h-8 px-2.5 rounded-md bg-[var(--vxl-accent-tint)] hover:bg-[var(--vxl-accent)] border border-[var(--vxl-accent-border)] text-xs font-medium text-[var(--vxl-accent-soft)] hover:text-[var(--vxl-text-on-accent)] disabled:opacity-35 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Procedural Modifiers (Bricks, Moss…)</span>
            </button>
          )}

          {/* Position */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[var(--vxl-text-muted)]">Position</span>
              <button
                type="button"
                onClick={() => onUpdateTransform(primaryShape.id, [0, 0, 0], primaryShape.rotation, primaryShape.scale)}
                className="text-[10px] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] flex items-center gap-0.5 cursor-pointer"
                title="Reset position to origin"
              >
                <RotateCcw className="w-2.5 h-2.5" /> Reset
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                <label
                  key={axis}
                  className="flex items-center bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] rounded px-1.5 h-7 focus-within:border-[var(--vxl-accent)]"
                >
                  <span
                    className={`text-[10px] font-mono font-semibold mr-1 ${
                      idx === 0 ? 'text-[#f87171]' : idx === 1 ? 'text-[#4ade80]' : 'text-[#60a5fa]'
                    }`}
                  >
                    {axis}
                  </span>
                  <input
                    type="number"
                    step={1}
                    value={Math.round(primaryShape.position[idx])}
                    onChange={(e) => handlePositionChange(idx as 0 | 1 | 2, e.target.value)}
                    className="w-full bg-transparent text-xs font-mono text-[var(--vxl-text-primary)] focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* WorldEdit-style Voxel Rotate (Any Angle or 90° Quick Steps) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[var(--vxl-text-muted)]">
                {showAdvancedTransform ? 'Voxel Rotate (°)' : 'Rotate'}
              </span>
              {showAdvancedTransform && (
                <span className="text-[10px] font-mono text-[var(--vxl-text-muted)]">Re-grids cubes</span>
              )}
            </div>

            {/* Arbitrary Degree Input (e.g., 27° on Y) */}
            {showAdvancedTransform && (
            <div className="flex items-center gap-1.5">
              <div className="grid grid-cols-3 gap-1 flex-1">
                {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                  <label
                    key={axis}
                    className="flex items-center bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] rounded px-1.5 h-7 focus-within:border-[var(--vxl-accent)]"
                  >
                    <span
                      className={`text-[10px] font-mono font-semibold mr-1 ${
                        idx === 0 ? 'text-[#f87171]' : idx === 1 ? 'text-[#4ade80]' : 'text-[#60a5fa]'
                      }`}
                    >
                      {axis}
                    </span>
                    <input
                      type="number"
                      step={1}
                      min={-360}
                      max={360}
                      value={rotDraft[idx]}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        const next: [number, number, number] = [...rotDraft];
                        next[idx] = Number.isNaN(val) ? 0 : val;
                        setRotDraft(next);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (rotDraft[0] !== 0 || rotDraft[1] !== 0 || rotDraft[2] !== 0)) {
                          onRotateShapeEuler(primaryShape.id, rotDraft[0], rotDraft[1], rotDraft[2]);
                          setRotDraft([0, 0, 0]);
                        }
                      }}
                      className="w-full bg-transparent text-xs font-mono text-[var(--vxl-text-primary)] focus:outline-none"
                    />
                  </label>
                ))}
              </div>
              <button
                type="button"
                disabled={rotDraft[0] === 0 && rotDraft[1] === 0 && rotDraft[2] === 0}
                onClick={() => {
                  onRotateShapeEuler(primaryShape.id, rotDraft[0], rotDraft[1], rotDraft[2]);
                  setRotDraft([0, 0, 0]);
                }}
                className="h-7 px-2 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] disabled:opacity-35 text-[11px] font-semibold text-[var(--vxl-text-on-accent)] transition-colors cursor-pointer shrink-0"
              >
                Apply
              </button>
            </div>
            )}

            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono font-semibold text-[#4ade80] w-9 shrink-0">
                  Yaw Y
                </span>
                <div className="grid grid-cols-3 gap-1 flex-1">
                  <button
                    type="button"
                    onClick={() => onRotateShape90(primaryShape.id, 'y', -1)}
                    title="Rotate -90° around Y"
                    className="h-6 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-primary)] transition-colors cursor-pointer"
                  >
                    -90°
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotateShape90(primaryShape.id, 'y', 2)}
                    title="Rotate 180° around Y"
                    className="h-6 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-primary)] transition-colors cursor-pointer"
                  >
                    180°
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotateShape90(primaryShape.id, 'y', 1)}
                    title="Rotate +90° around Y (Shift+R)"
                    className="h-6 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-primary)] transition-colors cursor-pointer"
                  >
                    +90°
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-mono font-semibold text-[#f87171] w-4 shrink-0">
                    X
                  </span>
                  <button
                    type="button"
                    onClick={() => onRotateShape90(primaryShape.id, 'x', -1)}
                    title="Tilt -90° around X"
                    className="flex-1 h-6 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-secondary)] cursor-pointer"
                  >
                    -90°
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotateShape90(primaryShape.id, 'x', 1)}
                    title="Tilt +90° around X"
                    className="flex-1 h-6 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-secondary)] cursor-pointer"
                  >
                    +90°
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-mono font-semibold text-[#60a5fa] w-4 shrink-0">
                    Z
                  </span>
                  <button
                    type="button"
                    onClick={() => onRotateShape90(primaryShape.id, 'z', -1)}
                    title="Roll -90° around Z"
                    className="flex-1 h-6 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-secondary)] cursor-pointer"
                  >
                    -90°
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotateShape90(primaryShape.id, 'z', 1)}
                    title="Roll +90° around Z"
                    className="flex-1 h-6 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-secondary)] cursor-pointer"
                  >
                    +90°
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Voxel-Perfect Scale & Resize (Live Parametric Math or Smooth/Blocky Voxel Resampling) */}
          {showAdvancedTransform && (
          <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-[var(--vxl-text-muted)] whitespace-nowrap">
                Voxel Scale
              </span>
              <div className="flex items-center gap-1">
                <div className="flex items-center p-0.5 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                  <button
                    type="button"
                    onClick={() => onChangeScaleMode('auto')}
                    title={
                      primaryShape.generator
                        ? 'Re-generates exact crisp shape math at the new size (just like + New Shape)'
                        : 'Smooth trilinear voxel resampling — keeps flat faces sharp and smooths curves'
                    }
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      scaleMode !== 'blocky'
                        ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                        : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                    }`}
                  >
                    {primaryShape.generator ? 'Exact' : 'Smooth'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeScaleMode('blocky')}
                    title="Blocky nearest-neighbor subdivision (each voxel becomes larger cubic blocks)"
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      scaleMode === 'blocky'
                        ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                        : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                    }`}
                  >
                    Blocky
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onScaleShapeUniform(primaryShape.id, 0.5)}
                  title="Scale voxels to 50%"
                  className="px-1.5 py-0.5 rounded bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] text-[10px] font-mono text-[var(--vxl-text-secondary)] cursor-pointer"
                >
                  ÷2
                </button>
                <button
                  type="button"
                  onClick={() => onScaleShapeUniform(primaryShape.id, 2)}
                  title="Scale voxels to 200%"
                  className="px-1.5 py-0.5 rounded bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] text-[10px] font-mono text-[var(--vxl-text-secondary)] cursor-pointer"
                >
                  ×2
                </button>
                <button
                  type="button"
                  onClick={() => onScaleShapeUniform(primaryShape.id, 3)}
                  title="Scale voxels to 300%"
                  className="px-1.5 py-0.5 rounded bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] text-[10px] font-mono text-[var(--vxl-text-secondary)] cursor-pointer"
                >
                  ×3
                </button>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="grid grid-cols-3 gap-1 flex-1">
                {(['W', 'H', 'D'] as const).map((label, idx) => (
                  <label
                    key={label}
                    className="flex items-center bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] rounded px-1.5 h-7 focus-within:border-[var(--vxl-accent)]"
                  >
                    <span
                      className={`text-[10px] font-mono font-semibold mr-1 ${
                        idx === 0 ? 'text-[#f87171]' : idx === 1 ? 'text-[#4ade80]' : 'text-[#60a5fa]'
                      }`}
                    >
                      {label}
                    </span>
                    <input
                      type="number"
                      step={1}
                      min={1}
                      value={resizeDraft[idx]}
                      onChange={(e) => {
                        const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                        const next: [number, number, number] = [...resizeDraft];
                        next[idx] = val;
                        setResizeDraft(next);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          onResizeShapeVoxels(primaryShape.id, resizeDraft[0], resizeDraft[1], resizeDraft[2]);
                        }
                      }}
                      className="w-full bg-transparent text-xs font-mono text-[var(--vxl-text-primary)] focus:outline-none"
                    />
                  </label>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  onResizeShapeVoxels(primaryShape.id, resizeDraft[0], resizeDraft[1], resizeDraft[2])
                }
                disabled={
                  resizeDraft[0] === primaryBounds.size[0] &&
                  resizeDraft[1] === primaryBounds.size[1] &&
                  resizeDraft[2] === primaryBounds.size[2]
                }
                className="h-7 px-2 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] disabled:opacity-35 text-[11px] font-semibold text-[var(--vxl-text-on-accent)] transition-colors cursor-pointer shrink-0"
              >
                Apply
              </button>
            </div>
          </div>

          {/* Pivot & Flip Utilities */}
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => alignPivot('bottom')}
              className="h-7 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-secondary)] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-3 h-3 text-[var(--vxl-accent-soft)]" />
              Base Pivot
            </button>
            <button
              type="button"
              onClick={() => alignPivot('center')}
              className="h-7 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-secondary)] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-3 h-3" />
              Center Pivot
            </button>
          </div>

          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] text-[var(--vxl-text-muted)] whitespace-nowrap">Mirror Voxels</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onFlipShape(primaryShape.id, 'x')}
                className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] font-mono text-[var(--vxl-text-secondary)] flex items-center gap-1 cursor-pointer"
              >
                <FlipHorizontal2 className="w-3 h-3" /> X
              </button>
              <button
                type="button"
                onClick={() => onFlipShape(primaryShape.id, 'y')}
                className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] font-mono text-[var(--vxl-text-secondary)] flex items-center gap-1 cursor-pointer"
              >
                <FlipVertical2 className="w-3 h-3" /> Y
              </button>
              <button
                type="button"
                onClick={() => onFlipShape(primaryShape.id, 'z')}
                className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] font-mono text-[var(--vxl-text-secondary)] flex items-center gap-1 cursor-pointer"
              >
                Z
              </button>
            </div>
          </div>

          </>
          )}

          {/* Paint Entire Shape (Solid, Noise, Spray, Shade, Gradient, Sunlit, Scatter) */}
          {showPaintEntireShape && (
          <div className="pt-2 border-t border-[var(--vxl-border-subtle)] space-y-2">
            <button
              type="button"
              onClick={() => setPaintOpen((v) => !v)}
              className="w-full flex items-center justify-between text-left cursor-pointer group"
            >
              <span className="text-[11px] font-semibold text-[var(--vxl-text-primary)] flex items-center gap-1.5">
                <Paintbrush className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
                Paint Entire Shape
              </span>
              {paintOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-[var(--vxl-text-muted)] group-hover:text-[var(--vxl-text-primary)]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[var(--vxl-text-muted)] group-hover:text-[var(--vxl-text-primary)]" />
              )}
            </button>

            {paintOpen && (
              <div className="p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2.5">
                {/* Mode selector */}
                <div className="grid grid-cols-4 gap-1">
                  {WHOLE_PAINT_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaintConfig((c) => ({ ...c, mode: m.id }))}
                      className={`h-6 px-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        paintConfig.mode === m.id
                          ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                          : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Clear Color Source Preview */}
                <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--vxl-text-muted)]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {paintConfig.mode === 'shade' || paintConfig.mode === 'sunlit_ao' ? (
                      <span className="truncate">Shades existing voxel colors</span>
                    ) : paintConfig.mode === 'solid' ? (
                      <>
                        <span
                          className="w-3.5 h-3.5 rounded-sm border border-[var(--vxl-border-strong)] shrink-0"
                          style={{ backgroundColor: activeColor }}
                        />
                        <span className="truncate">Active Color</span>
                      </>
                    ) : brush.colorMode === 'custom' && brush.brushColors.length > 0 ? (
                      <>
                        <div className="flex items-center -space-x-1">
                          {brush.brushColors.slice(0, 6).map((hex) => (
                            <span
                              key={hex}
                              className="w-3.5 h-3.5 rounded-sm border border-[var(--vxl-bg-base)] shrink-0"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <span className="truncate">
                          Custom Mix ({brush.brushColors.length})
                        </span>
                      </>
                    ) : (
                      <>
                        <span
                          className="w-3.5 h-3.5 rounded-sm border border-[var(--vxl-border-strong)] shrink-0"
                          style={{ backgroundColor: activeColor }}
                        />
                        <span className="truncate">
                          {paintConfig.mode === 'gradient'
                            ? 'Active → End'
                            : paintConfig.mode === 'palette_scatter'
                            ? 'Full Palette'
                            : 'Auto around Active'}
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onOpenPaletteTab}
                    className="text-[10px] text-[var(--vxl-accent-soft)] hover:text-[var(--vxl-accent-soft)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Pick Colors
                  </button>
                </div>

                {/* Mode-specific controls */}
                {paintConfig.mode === 'noise' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[var(--vxl-text-muted)]">Variance</span>
                      <input
                        type="range"
                        min={0.06}
                        max={0.5}
                        step={0.02}
                        value={brush.noiseVariance}
                        onChange={(e) =>
                          onUpdateBrush((b) => ({ ...b, noiseVariance: Number(e.target.value) }))
                        }
                        className="flex-1"
                      />
                      <span className="text-[10px] font-mono text-[var(--vxl-text-primary)] w-7 text-right">
                        {Math.round(brush.noiseVariance * 100)}%
                      </span>
                    </div>
                    {brush.colorMode === 'auto' && (
                      <label className="flex items-center gap-1.5 text-[10px] text-[var(--vxl-text-secondary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={paintConfig.noiseKeepExisting}
                          onChange={(e) =>
                            setPaintConfig((c) => ({ ...c, noiseKeepExisting: e.target.checked }))
                          }
                          className="accent-[var(--vxl-accent)] w-3 h-3"
                        />
                        Add noise onto existing voxel colors
                      </label>
                    )}
                  </div>
                )}

                {paintConfig.mode === 'spray' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[var(--vxl-text-muted)]">Density</span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.95}
                      step={0.05}
                      value={brush.sprayDensity}
                      onChange={(e) =>
                        onUpdateBrush((b) => ({ ...b, sprayDensity: Number(e.target.value) }))
                      }
                      className="flex-1"
                    />
                    <span className="text-[10px] font-mono text-[var(--vxl-text-primary)] w-7 text-right">
                      {Math.round(brush.sprayDensity * 100)}%
                    </span>
                  </div>
                )}

                {(paintConfig.mode === 'shade' || paintConfig.mode === 'sunlit_ao') && (
                  <div className="space-y-1.5">
                    {paintConfig.mode === 'shade' && (
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => onUpdateBrush((b) => ({ ...b, shadeMode: 'lighten' }))}
                          className={`h-6 rounded text-[10px] font-medium cursor-pointer ${
                            brush.shadeMode === 'lighten'
                              ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                              : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          Lighten
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateBrush((b) => ({ ...b, shadeMode: 'darken' }))}
                          className={`h-6 rounded text-[10px] font-medium cursor-pointer ${
                            brush.shadeMode === 'darken'
                              ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                              : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          Darken
                        </button>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[var(--vxl-text-muted)]">Strength</span>
                      <input
                        type="range"
                        min={0.05}
                        max={0.35}
                        step={0.02}
                        value={brush.shadeStrength}
                        onChange={(e) =>
                          onUpdateBrush((b) => ({ ...b, shadeStrength: Number(e.target.value) }))
                        }
                        className="flex-1"
                      />
                      <span className="text-[10px] font-mono text-[var(--vxl-text-primary)] w-7 text-right">
                        {Math.round(brush.shadeStrength * 100)}%
                      </span>
                    </div>
                  </div>
                )}

                {paintConfig.mode === 'gradient' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] text-[var(--vxl-text-muted)]">Direction</span>
                      <div className="flex items-center gap-1">
                        {(['y', 'x', 'z', 'radial'] as const).map((ax) => (
                          <button
                            key={ax}
                            type="button"
                            onClick={() => setPaintConfig((c) => ({ ...c, gradientAxis: ax }))}
                            className={`h-5 px-1.5 rounded text-[10px] uppercase font-mono cursor-pointer ${
                              paintConfig.gradientAxis === ax
                                ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                                : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                            }`}
                          >
                            {ax === 'radial' ? 'Rad' : ax}
                          </button>
                        ))}
                      </div>
                    </div>
                    {!(brush.colorMode === 'custom' && brush.brushColors.length >= 2) && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[var(--vxl-text-muted)]">End Color</span>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <CustomColorInput
                            value={paintConfig.gradientEndColor}
                            onChange={(e) =>
                              setPaintConfig((c) => ({ ...c, gradientEndColor: e.target.value }))
                            }
                            className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                          />
                          <span className="text-[10px] font-mono text-[var(--vxl-text-secondary)]">
                            {paintConfig.gradientEndColor.toUpperCase()}
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {paintConfig.mode === 'palette_scatter' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[var(--vxl-text-muted)]">Patch Size</span>
                    <input
                      type="range"
                      min={1}
                      max={Math.max(32, paintConfig.scatterScale)}
                      step={1}
                      value={paintConfig.scatterScale}
                      onChange={(e) =>
                        setPaintConfig((c) => ({ ...c, scatterScale: Number(e.target.value) }))
                      }
                      className="flex-1"
                    />
                    <input
                      type="number"
                      min={1}
                      value={paintConfig.scatterScale}
                      onChange={(e) =>
                        setPaintConfig((c) => ({
                          ...c,
                          scatterScale: Math.max(1, parseInt(e.target.value, 10) || 1),
                        }))
                      }
                      className="w-10 h-5 px-1 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[10px] font-mono text-[var(--vxl-text-primary)] text-right"
                    />
                  </div>
                )}

                {/* Surface-only toggle (massive speed win on 1M-3M voxel shapes!) */}
                <label className="flex items-center gap-1.5 text-[10px] text-[var(--vxl-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paintConfig.surfaceOnly}
                    onChange={(e) =>
                      setPaintConfig((c) => ({ ...c, surfaceOnly: e.target.checked }))
                    }
                    className="accent-[var(--vxl-accent)] w-3 h-3"
                  />
                  Surface voxels only (faster on huge shapes)
                </label>

                {/* Apply + Re-roll buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPaintEntireShape(paintConfig)}
                    className="flex-1 h-7 px-2.5 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[11px] font-semibold text-[var(--vxl-text-on-accent)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Apply to Shape
                  </button>
                  {(paintConfig.mode === 'noise' ||
                    paintConfig.mode === 'spray' ||
                    paintConfig.mode === 'palette_scatter') && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextCfg = { ...paintConfig, seed: Math.floor(Math.random() * 1000000) };
                        setPaintConfig(nextCfg);
                        onPaintEntireShape(nextCfg);
                      }}
                      title="Re-roll random pattern and apply"
                      className="h-7 w-7 rounded bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] flex items-center justify-center text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] cursor-pointer shrink-0"
                    >
                      <Dices className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
          )}

          {/* Folder assignment when folders exist */}
          {groups.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--vxl-text-muted)]">Group</span>
              <select
                value={primaryShape.groupId || ''}
                onChange={(e) =>
                  onAssignShapeGroup(primaryShape.id, e.target.value || undefined)
                }
                className="flex-1 max-w-[160px] h-7 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-primary)]"
              >
                <option value="">None (Root)</option>
                {groupsInTree.map(({ group: g, depth }) => (
                  <option key={g.id} value={g.id}>
                    {'— '.repeat(depth)}
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Material Surface Finish */}
          {showAdvancedTransform && (
            <div className="space-y-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--vxl-text-muted)]">Surface Finish</span>
                  {primaryShape.materialOverrides && onUpdateMaterialOverrides && (
                    <button
                      type="button"
                      onClick={() => onUpdateMaterialOverrides(primaryShape.id, undefined)}
                      className="text-[10px] text-[var(--vxl-accent-soft)] hover:underline cursor-pointer"
                    >
                      Reset PBR
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-[var(--vxl-bg-base)] rounded-md border border-[var(--vxl-border-subtle)]">
                  {FINISH_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onUpdateFinish(primaryShape.id, f.id)}
                      className={`h-6 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        primaryShape.finish === f.id
                          ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                          : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {onUpdateMaterialOverrides && (
                <details className="rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] px-2 py-1.5">
                  <summary className="text-[10px] font-medium text-[var(--vxl-text-secondary)] cursor-pointer select-none">
                    Shape PBR Overrides (Roughness, Metal, Glass, Glow…)
                  </summary>
                  <div className="pt-2 space-y-1.5">
                    {(
                      [
                        { key: 'roughness', label: 'Roughness', min: 0, max: 1, step: 0.01, def: 0.78 },
                        { key: 'metalness', label: 'Metalness', min: 0, max: 1, step: 0.01, def: 0.04 },
                        { key: 'opacity', label: 'Opacity', min: 0.05, max: 1, step: 0.01, def: primaryShape.finish === 'glass' ? 0.42 : 1 },
                        { key: 'emissionStrength', label: 'Emission', min: 0, max: 4, step: 0.05, def: primaryShape.finish === 'emissive' ? 1.4 : 0 },
                        { key: 'clearcoat', label: 'Clearcoat', min: 0, max: 1, step: 0.01, def: primaryShape.finish === 'ceramic' ? 0.85 : 0 },
                        { key: 'ior', label: 'Glass IOR', min: 1, max: 2.5, step: 0.02, def: 1.5 },
                      ] as const
                    ).map((s) => {
                      const val = primaryShape.materialOverrides?.[s.key] ?? s.def;
                      return (
                        <div key={s.key} className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-[var(--vxl-text-muted)]">{s.label}</span>
                            <span className="font-mono text-[var(--vxl-text-secondary)]">{val.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={s.min}
                            max={s.max}
                            step={s.step}
                            value={val}
                            onChange={(e) => {
                              const nextVal = Number(e.target.value);
                              onUpdateMaterialOverrides(primaryShape.id, {
                                ...(primaryShape.materialOverrides || {}),
                                [s.key]: nextVal,
                              });
                            }}
                            className="w-full h-1.5 accent-[var(--vxl-accent)] cursor-pointer"
                          />
                        </div>
                      );
                    })}
                  </div>
                </details>
              )}
            </div>
          )}

          {/* .vxls Code-Driven Script Metadata (tags & custom properties) */}
          {showAdvancedTransform && onUpdateShapeMeta && (
            <VxlsMetadataEditor
              key={`shp-meta-${primaryShape.id}`}
              tags={primaryShape.tags}
              props={primaryShape.props}
              onChangeTags={(tags) => onUpdateShapeMeta(primaryShape.id, { tags })}
              onChangeProps={(props) => onUpdateShapeMeta(primaryShape.id, { props })}
            />
          )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
