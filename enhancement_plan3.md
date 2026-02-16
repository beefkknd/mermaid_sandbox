# Plan: Edge Layout Cleanup — Dynamic Port Assignment & Hierarchical Edge Routing

## Context

The current graph layout has two visual issues:

1. **Inconsistent edge routing**: When dragging a divergence node (e.g., "Send"), outgoing edges appear to merge into one path then split — an artifact of `getSmoothStepPath()` routing through similar midpoints when all edges share the same handle. But for convergence nodes (e.g., "Join"), each incoming edge takes its own independent route. This inconsistency makes the graph look messy.

2. **Stale anchor points after drag**: Port assignments are computed once during initial layout (`assignPorts()` in layout-engine.ts:302-386). When a user drags a node to a new position (e.g., moving "Send" below "Orchestrator"), edges still use the original handle sides (e.g., left→right) instead of adapting to the new geometry (e.g., bottom→top). This creates visually awkward cross-direction edges.

**Goal**: Make edge routing clean and consistent — edges should follow the natural flow direction, adapt when nodes are repositioned, and avoid visual clutter from overlapping paths.

---

## Approach

Two changes, applied together:

### Change A: Dynamic Port Reassignment on Node Drag

Recalculate port assignments whenever a node is dragged, so edges always connect from the geometrically correct side.

### Change B: Port Spreading for Consistent Edge Separation

Instead of all edges from/to a node sharing the exact same handle point, offset them along the node edge proportionally. This eliminates the accidental "merge" effect on divergence nodes and makes convergence nodes look consistent too.

---

## Files to Modify

| # | File | Change |
|---|------|--------|
| 1 | `src/engine/layout-engine.ts` | Extract `assignPorts()` as a public export; add port spreading logic |
| 2 | `src/components/GraphPanel.tsx` | Add `onNodeDragStop` handler; recalculate ports and update edges on drag |
| 3 | `src/components/nodes/CustomNode.tsx` | Add multiple handle instances per side (or dynamic handle positioning) to support spread ports |
| 4 | `src/types/index.ts` | Extend `PortAssignment` with spread offset if needed |

---

## Implementation Details

### 1. Export `assignPorts()` from layout-engine.ts

**File**: `src/engine/layout-engine.ts`

Currently `assignPorts` is a private function (line 302). Make it a named export so `GraphPanel` can call it independently after node drags.

```typescript
export function assignPorts(
  edges: GraphEdge[],
  layoutNodes: LayoutNode[],
  nodeSizes: Map<string, { width: number; height: number }>,
  direction: string
): Map<string, PortAssignment>
```

Also export the `LayoutNode` interface (line 3) since `assignPorts` requires it.

### 2. Add Port Spreading Logic to `assignPorts()`

**File**: `src/engine/layout-engine.ts`

After determining which side each edge connects to, group edges by (node, side) and distribute them evenly along that side. This replaces the current single-midpoint behavior.

**Algorithm**:
1. After the existing side-selection loop (lines 311-371), build a map: `Map<string, string[]>` keyed by `"nodeId:side"` → list of edge keys using that port.
2. For each group, calculate evenly spaced offsets along the node edge:
   - For a node side of length `L` with `n` edges, spacing = `L / (n + 1)`
   - Edge `i` gets offset `(i + 1) * spacing - L/2` from center
3. Update `sourcePort` / `targetPort` coordinates with the spread offset.

**Example**: Node "Send" (width 90px) has 3 outgoing edges from the bottom side:
- Edge 1: bottom at x_offset = -22.5 (¼ of width from center)
- Edge 2: bottom at x_offset = 0 (center)
- Edge 3: bottom at x_offset = +22.5

This eliminates the visual merging artifact — each edge has its own distinct start/end point.

### 3. Dynamic Port Recalculation on Node Drag

**File**: `src/components/GraphPanel.tsx`

Add an `onNodeDragStop` callback to the `<ReactFlow>` component. When a node is dragged:

1. Build a fresh `layoutNodes` array from current React Flow node positions (not the original layout positions).
2. Call the exported `assignPorts()` with the updated positions.
3. Update edge state with new `sourceHandle` / `targetHandle` values.

```typescript
const onNodeDragStop = useCallback(
  (_event: React.MouseEvent, draggedNode: Node) => {
    if (!graph || !layoutResult) return;

    // Build layout nodes from current RF positions
    const currentLayoutNodes = nodes.map((n) => ({
      id: n.id,
      label: (n.data as Record<string, unknown>).label as string,
      x: n.position.x,
      y: n.position.y,
      layer: 0, // layer not needed for port assignment
    }));

    const newPorts = assignPorts(
      graph.graph.edges,
      currentLayoutNodes,
      layoutResult.nodeSizes,
      direction
    );

    setEdges((currentEdges) =>
      currentEdges.map((edge) => {
        const edgeKey = `${edge.source}->${edge.target}`;
        const port = newPorts.get(edgeKey);
        if (!port) return edge;
        return {
          ...edge,
          sourceHandle: port.sourceHandle,
          targetHandle: port.targetHandle,
        };
      })
    );
  },
  [graph, layoutResult, nodes, direction, setEdges]
);
```

Then add `onNodeDragStop={onNodeDragStop}` to the `<ReactFlow>` component (line 124).

### 4. Handle Positioning in CustomNode

**File**: `src/components/nodes/CustomNode.tsx`

Currently each side has exactly 1 source + 1 target handle at the midpoint. For port spreading to work with React Flow's handle-based routing, there are two options:

**Option A (Recommended)**: Keep 1 handle per side but use React Flow's `sourcePosition`/`targetPosition` to drive path generation. Since `getSmoothStepPath()` uses the `sourceX/Y` and `targetX/Y` passed by React Flow (which come from handle positions), the spread offsets calculated in `assignPorts()` won't automatically propagate through handles.

**Better approach**: Instead of relying on React Flow's handle-based coordinate passing, override the edge coordinates directly. In `GraphPanel.tsx`, when constructing edges, pass the spread port positions as `data.sourcePort` and `data.targetPort`. Then in `CustomEdge.tsx`, use these coordinates instead of the React Flow-provided `sourceX/Y` when available.

**In CustomEdge.tsx**, add:
```typescript
const overrideSourceX = d?.sourcePort ? (d.sourcePort as {x:number}).x : sourceX;
const overrideSourceY = d?.sourcePort ? (d.sourcePort as {x:number}).y : sourceY;
const overrideTargetX = d?.targetPort ? (d.targetPort as {x:number}).x : targetX;
const overrideTargetY = d?.targetPort ? (d.targetPort as {x:number}).y : targetY;
```

Then use these overrides in the `pathArgs` object.

**Note**: This approach means edges are positioned by the layout engine's port calculations rather than React Flow's handle system. The handles still exist for visual connection points and interaction, but the actual path coordinates come from the spread-aware port assignments.

### 5. Edge Construction Update in GraphPanel

**File**: `src/components/GraphPanel.tsx`

When building edges (lines 50-72), pass port positions as edge data:

```typescript
data: {
  label: e.label,
  condition: e.condition,
  active: false,
  edgeStyle,
  isBackEdge: layoutResult.reversedEdges.has(edgeKey),
  sourcePort: portAssignment?.sourcePort,
  targetPort: portAssignment?.targetPort,
},
```

The `onNodeDragStop` handler should also update these data fields when recalculating ports.

---

## Design Note: Animated Circle and Custom Paths

The animated circle in `CustomEdge.tsx` (line 84-86) uses SVG `<animateMotion path={edgePath}>`, which follows the `edgePath` string directly — not React Flow's internal edge centerline. Since the coordinate overrides are applied **before** `getSmoothStepPath()` generates `edgePath`, the circle, the stroke, and the glow all derive from the same corrected path. No separate fix is needed for animation.

---

## Edge Cases to Handle

1. **Single edge per side**: No spreading needed — keep centered (current behavior).
2. **Back-edges (reversed for cycle breaking)**: These already use `offset: 40` in CustomEdge. Port spreading should still apply to their start/end points for consistency.
3. **Same-layer edges**: When dx=0 and dy=0, fall back to right→left (current behavior).
4. **Dummy nodes**: Dummy nodes used for multi-layer edge spans should not participate in port spreading (they have exactly 1 in + 1 out edge).

---

## Verification

1. **Load orchestrator-v3 example**: Verify edges from divergence nodes (Send) fan out with distinct paths instead of merging.
2. **Check convergence nodes (Join)**: Verify incoming edges also fan in with evenly spaced target points.
3. **Drag test**: Move "Send" below "Orchestrator" — edge should switch from left→right to bottom→top automatically.
4. **Drag test 2**: Move a node to the opposite side of its parent — edge should flip direction.
5. **Back-edge rendering**: Verify dashed back-edges (e.g., done→orchestrator) still render correctly with offset.
6. **All examples**: Load each example YAML and verify no visual regressions.
7. **Animation**: Verify animated circle still travels along the correct (spread) path when edges are active.

---

## Team Assignment

This task should be executed by a **team of 2 agents**:

| Role | Agent Type | Name | Responsibilities |
|------|-----------|------|------------------|
| **Team Lead** | `general-purpose` | `lead` | Orchestrates work, creates tasks, reviews code, handles integration across files, runs verification |
| **Layout Engineer** | `general-purpose` | `layout-engineer` | Implements all code changes: layout-engine.ts port spreading, GraphPanel.tsx drag handler, CustomEdge.tsx coordinate overrides, type updates |

### Task Breakdown for Team

**lead** creates and assigns these tasks:

1. **Export `assignPorts` and `LayoutNode`** → `layout-engineer`
   - Make `assignPorts()` a public export from `layout-engine.ts`
   - Export `LayoutNode` interface

2. **Add port spreading logic to `assignPorts()`** → `layout-engineer`
   - Group edges by (node, side), calculate spread offsets
   - Handle edge cases: single edge, dummy nodes, back-edges

3. **Update edge construction in GraphPanel.tsx** → `layout-engineer`
   - Pass `sourcePort`/`targetPort` as edge data
   - Add `onNodeDragStop` handler for dynamic port recalculation

4. **Update CustomEdge.tsx coordinate overrides** → `layout-engineer`
   - Use `data.sourcePort`/`data.targetPort` when available
   - Ensure animation path uses corrected coordinates

5. **Extend types if needed** → `layout-engineer`
   - Update `PortAssignment` in `src/types/index.ts` with spread offset fields

6. **Verification & review** → `lead`
   - Run all 7 verification checks listed above
   - Code review for immutability, error handling, file size limits

### How to Spin Up

```
# In Claude Code, run:
# 1. TeamCreate with team_name="edge-layout-cleanup"
# 2. TaskCreate for each of the 6 tasks above
# 3. Spawn lead and layout-engineer via Task tool with team_name="edge-layout-cleanup"
# 4. Assign tasks via TaskUpdate
```
