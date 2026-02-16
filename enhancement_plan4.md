# Plan: Edge Bundling for Convergence/Divergence Nodes

## Context

After Plans #3/#4 fixed port spreading and coordinate override bugs, there's one remaining visual issue:

**Problem — Separate routes for converging edges**: When multiple edges go to the same target node (e.g., 5 worker nodes → Join), `getSmoothStepPath` routes each edge independently. Each edge creates its own orthogonal path with a different vertical segment, producing multiple parallel lines. This looks messy and cluttered.

**Desired behavior**: Edges sharing the same target (convergence) or same source (divergence) should share a common "trunk" line segment, creating a clean tree-like visual:
- **Divergence** (Send → 5 workers): Edges leave Send horizontally, hit a shared vertical trunk, then branch horizontally to each worker.
- **Convergence** (5 workers → Join): Edges leave each worker horizontally, merge into a shared vertical trunk, then go horizontally to Join.

---

## Approach

Replace `getSmoothStepPath` with custom SVG path generation for edges that belong to convergence/divergence groups. The custom path routes through a shared "trunk" coordinate that is computed once per group.

### How Trunk Routing Works (LR Layout Example)

For **convergence** (workers → Join):
```
worker1 ──────┐
worker2 ──────┤
worker3 ──────┤──── Join
worker4 ──────┤
worker5 ──────┘
              ^
           trunk X
```

Each edge path: `sourceX,sourceY → trunkX,sourceY → trunkX,targetY → targetX,targetY`

The trunk X is placed at a fixed offset before the target node (e.g., midpoint between the nearest source and the target, or a fraction of the layer spacing).

For **divergence** (Send → workers):
```
              ┌──── worker1
              ├──── worker2
Send ─────────┼──── worker3
              ├──── worker4
              └──── worker5
              ^
           trunk X
```

Same path pattern but trunk is placed at a fixed offset after the source node.

For **TB/BT layouts**, the trunk is a horizontal line (shared Y) instead of vertical.

---

## Files to Modify

| # | File | Change |
|---|------|--------|
| 1 | `src/engine/layout-engine.ts` | Detect convergence/divergence groups; compute trunk coordinates; export via `PortAssignment` |
| 2 | `src/components/nodes/CustomEdge.tsx` | Generate custom SVG step path using trunk coordinate when present; fall back to `getSmoothStepPath` for non-grouped edges |
| 3 | `src/components/GraphPanel.tsx` | Pass trunk data through edge data |
| 4 | `src/types/index.ts` | Add `trunk` field to `PortAssignment` |

---

## Implementation Details

### 1. Extend `PortAssignment` type (`src/types/index.ts`)

Add an optional `trunk` field:

```typescript
export interface PortAssignment {
  sourceHandle: string;
  targetHandle: string;
  /** Shared trunk coordinate for convergence/divergence bundling */
  trunk?: {
    /** The axis the trunk runs along: "x" means vertical trunk line at x=value (LR), "y" means horizontal trunk line at y=value (TB) */
    axis: "x" | "y";
    /** The coordinate value of the trunk line */
    value: number;
  };
}
```

### 2. Detect groups and compute trunk in `assignPorts()` (`src/engine/layout-engine.ts`)

After the existing first pass (side selection), add group detection:

```typescript
// Group edges by shared source or shared target
const bySource = new Map<string, EdgeSideInfo[]>(); // sourceId → edges
const byTarget = new Map<string, EdgeSideInfo[]>(); // targetId → edges

for (const info of edgeInfos) {
  const sk = info.sourceNode.id;
  const tk = info.targetNode.id;
  if (!bySource.has(sk)) bySource.set(sk, []);
  if (!byTarget.has(tk)) byTarget.set(tk, []);
  bySource.get(sk)!.push(info);
  byTarget.get(tk)!.push(info);
}
```

Then in the second pass, compute trunk for groups with 2+ edges:

```typescript
for (const info of edgeInfos) {
  let trunk: PortAssignment["trunk"] = undefined;

  const isHorizontal = direction === "LR" || direction === "RL";
  const sourceGroup = bySource.get(info.sourceNode.id) ?? [];
  const targetGroup = byTarget.get(info.targetNode.id) ?? [];

  if (isHorizontal) {
    if (targetGroup.length >= 2) {
      // Convergence: trunk is vertical line between sources and target
      // Place at midpoint between the closest source X and target X
      const maxSourceX = Math.max(...targetGroup.map(e => e.sourceNode.x));
      const trunkX = Math.round((maxSourceX + info.targetNode.x) / 2);
      trunk = { axis: "x", value: trunkX };
    } else if (sourceGroup.length >= 2) {
      // Divergence: trunk is vertical line between source and targets
      const minTargetX = Math.min(...sourceGroup.map(e => e.targetNode.x));
      const trunkX = Math.round((info.sourceNode.x + minTargetX) / 2);
      trunk = { axis: "x", value: trunkX };
    }
  } else {
    // TB/BT: trunk is horizontal line (shared Y)
    if (targetGroup.length >= 2) {
      const maxSourceY = Math.max(...targetGroup.map(e => e.sourceNode.y));
      const trunkY = Math.round((maxSourceY + info.targetNode.y) / 2);
      trunk = { axis: "y", value: trunkY };
    } else if (sourceGroup.length >= 2) {
      const minTargetY = Math.min(...sourceGroup.map(e => e.targetNode.y));
      const trunkY = Math.round((info.sourceNode.y + minTargetY) / 2);
      trunk = { axis: "y", value: trunkY };
    }
  }

  portAssignments.set(info.key, {
    sourceHandle: info.sourceSide,
    targetHandle: info.targetSide,
    trunk,
  });
}
```

**Edge case — both source and target are grouped**: An edge from Send→worker→Join could belong to both a divergence group (Send's outgoing) and a convergence group (Join's incoming). In this case, **prefer the group with more edges** to determine trunk placement. If equal, prefer convergence (target group), since convergence is the more visually disruptive case.

Update the logic:
```typescript
if (targetGroup.length >= 2 && targetGroup.length >= sourceGroup.length) {
  // Convergence trunk
} else if (sourceGroup.length >= 2) {
  // Divergence trunk
}
```

### 3. Pass trunk through edge data (`src/components/GraphPanel.tsx`)

**In `initialEdges` memo**, pass the trunk:

```typescript
data: {
  label: e.label,
  condition: e.condition,
  active: false,
  edgeStyle,
  isBackEdge: layoutResult.reversedEdges.has(edgeKey),
  trunk: portAssignment?.trunk,
},
```

**In `onNodeDragStop`**, also pass the updated trunk:

```typescript
return {
  ...edge,
  sourceHandle: port.sourceHandle,
  targetHandle: port.targetHandle,
  data: {
    ...edge.data,
    trunk: port.trunk,
  },
};
```

### 4. Custom path generation in `CustomEdge.tsx`

Add a function that builds an SVG step path through a trunk coordinate:

```typescript
const BORDER_RADIUS = 8;

function buildTrunkPath(
  sx: number, sy: number,
  tx: number, ty: number,
  trunk: { axis: "x" | "y"; value: number }
): { path: string; labelX: number; labelY: number } {
  const r = BORDER_RADIUS;

  if (trunk.axis === "x") {
    // Vertical trunk at trunk.value
    const trunkX = trunk.value;
    const dy = ty - sy;
    const dirY = dy > 0 ? 1 : dy < 0 ? -1 : 0;

    if (dirY === 0) {
      // Same Y — simple horizontal with a bump through trunk
      return {
        path: `M ${sx},${sy} L ${tx},${ty}`,
        labelX: (sx + tx) / 2,
        labelY: sy,
      };
    }

    // Horizontal to trunk, then vertical along trunk, then horizontal to target
    // With rounded corners at the two bends
    const path = [
      `M ${sx},${sy}`,
      `L ${trunkX - r},${sy}`,
      `Q ${trunkX},${sy} ${trunkX},${sy + dirY * r}`,
      `L ${trunkX},${ty - dirY * r}`,
      `Q ${trunkX},${ty} ${trunkX + r},${ty}`,
      `L ${tx},${ty}`,
    ].join(" ");

    return { path, labelX: trunkX, labelY: (sy + ty) / 2 };
  } else {
    // Horizontal trunk at trunk.value
    const trunkY = trunk.value;
    const dx = tx - sx;
    const dirX = dx > 0 ? 1 : dx < 0 ? -1 : 0;

    if (dirX === 0) {
      return {
        path: `M ${sx},${sy} L ${tx},${ty}`,
        labelX: sx,
        labelY: (sy + ty) / 2,
      };
    }

    const path = [
      `M ${sx},${sy}`,
      `L ${sx},${trunkY - dirX * r}`,
      `Q ${sx},${trunkY} ${sx + dirX * r},${trunkY}`,
      `L ${tx - dirX * r},${trunkY}`,
      `Q ${tx},${trunkY} ${tx},${trunkY + r}`,
      `L ${tx},${ty}`,
    ].join(" ");

    return { path, labelX: (sx + tx) / 2, labelY: trunkY };
  }
}
```

Then in the edge component, use this function when trunk data is present:

```typescript
const trunk = d?.trunk as { axis: "x" | "y"; value: number } | undefined;

let edgePath: string;
let labelX: number;
let labelY: number;

if (trunk && edgeStyle !== "bezier") {
  // Use trunk-based path for bundled edges
  const result = buildTrunkPath(sourceX, sourceY, targetX, targetY, trunk);
  edgePath = result.path;
  labelX = result.labelX;
  labelY = result.labelY;
} else if (edgeStyle === "bezier") {
  [edgePath, labelX, labelY] = getBezierPath(pathArgs);
} else {
  const offset = isBackEdge ? 40 : 0;
  [edgePath, labelX, labelY] = getSmoothStepPath({
    ...pathArgs,
    borderRadius: 8,
    offset,
  });
}
```

**Back-edges** should NOT use trunk routing (they are dashed cycle edges with special offset). Add a guard:

```typescript
if (trunk && edgeStyle !== "bezier" && !isBackEdge) {
```

### 5. Rounded corners detail

The `buildTrunkPath` function uses quadratic Bezier curves (`Q`) at the two bend points to create rounded corners matching the existing `borderRadius: 8` used by `getSmoothStepPath`. This ensures visual consistency between trunk-routed edges and non-trunk edges.

**Corner direction handling**: The Q control point is at the exact corner, and the curve endpoint is offset by `r` (8px) from the corner. When `sourceY > targetY` (going up), the signs flip. The `dirY`/`dirX` variable handles this.

### 6. Edge case: trunk between source and target on wrong side

If a node is dragged past the trunk coordinate (e.g., a worker node is dragged past Join), the trunk path would look wrong. Guard against this:

```typescript
// In buildTrunkPath, verify trunk is between source and target
if (trunk.axis === "x") {
  const minX = Math.min(sx, tx);
  const maxX = Math.max(sx, tx);
  if (trunkX <= minX || trunkX >= maxX) {
    // Trunk is outside the source-target range — fall back to direct path
    // (This can happen after node drag)
    return null; // caller falls back to getSmoothStepPath
  }
}
```

In CustomEdge, handle the null return:
```typescript
if (trunk && edgeStyle !== "bezier" && !isBackEdge) {
  const result = buildTrunkPath(sourceX, sourceY, targetX, targetY, trunk);
  if (result) {
    edgePath = result.path;
    labelX = result.labelX;
    labelY = result.labelY;
  }
}
// If no trunk result, fall through to existing getSmoothStepPath logic
```

---

## What This Preserves

- **React Flow native handle coordinates** — edges still start/end at correct node borders (no coordinate overrides)
- **Dynamic side reassignment on drag** — `assignPorts()` still picks correct side; trunk coordinates also update on drag
- **Back-edge handling** — dashed back-edges with offset still use `getSmoothStepPath`
- **Non-grouped edges** — single edges (not part of convergence/divergence) still use `getSmoothStepPath`
- **Edge labels, conditions, active state, glow, animation** — untouched (animation follows `edgePath` which now uses the trunk path)

---

## Visual Result

Before (current — separate routes):
```
worker1 ──┐
worker2 ──┼──┐
worker3 ──┼──┼──┐
worker4 ──┼──┼──┼──── Join
worker5 ──┘──┘──┘
```

After (trunk bundling):
```
worker1 ──────┐
worker2 ──────┤
worker3 ──────┤──── Join
worker4 ──────┤
worker5 ──────┘
```

---

## Verification

1. **Convergence (workers → Join)**: All 5 edges should share a single vertical trunk line, with individual horizontal branches to each worker.
2. **Divergence (Send → workers)**: All 5 edges should share a single vertical trunk line, with individual horizontal branches to each worker.
3. **Non-grouped edges** (start → question, orchestrator → send): Should render as before using `getSmoothStepPath`.
4. **Back-edges** (join → orchestrator): Should render as dashed with offset, NOT trunk-routed.
5. **Drag test**: Move a worker node — trunk coordinate should recalculate; if dragged past trunk, edge falls back to `getSmoothStepPath`.
6. **TB layout**: Load a TB-direction example — trunk should be horizontal instead of vertical.
7. **Edge labels**: Labels should appear at trunk midpoint, readable and not overlapping.
8. **Animation**: Active edge glow and circle animation should follow the trunk path correctly.
9. **All examples**: Load each example YAML — no visual regressions.

---

## Execution

This is a 4-file change. A single agent can implement it — no team needed.
