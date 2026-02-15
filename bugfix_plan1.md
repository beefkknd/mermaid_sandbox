# Bugfix Plan: orchestrator-v2 Cycle-Breaking Layout Failure

## Problem Statement

The `orchestrator-v2` YAML produces a broken layout. The developer claims the YAML itself is the problem due to a "complex cycle," but **the real root cause is in the layout engine's cycle-breaking algorithm**, not the YAML. The YAML represents a valid orchestrator pattern. A robust layout engine should handle it.

---

## Root Cause Analysis

### The Cycle in orchestrator-v2

```
start → question → orchestrator → goal1 → help_desk  → join1 → done ─┐
                         │         └────→ find_metadata ──┘            │
                         │                                             │
                         ├──→ goal2 → gen_es_query → run_es_query      │
                         │        → explain_result → done              │
                         │                                             │
                         ◄─────────────────────────────────────────────┘
                         │
                         └──→ end
```

Back-edge: `done → orchestrator`

### Why the original orchestrator works but v2 doesn't

| Aspect | Original | V2 |
|--------|----------|----|
| Back-edge | `join → orchestrator` | `done → orchestrator` |
| Branches merging | All sg1-sg10 → single `join` node | Two branches merge at `done` via different depths |
| Node `done` in-degree | N/A | 2 (from `join1` and `explain_result`) |
| Depth asymmetry | All subgoals at same depth (1 layer) | Goal1 path = 4 edges deep, Goal2 path = 4 edges deep, but with different merge points |

### Bug 1: DFS traversal order is non-deterministic across `Set` iteration

**File:** `layout-engine.ts:49-102`

The DFS starting order depends on `nodeIds` which is a `Set` built from `nodes.map(n => n.id)`. The `Set` iterates in insertion order, so DFS starts from `start`. However, the adjacency list `adj` for `orchestrator` contains `[goal1, goal2, end]`. The DFS visits them in that order.

The problem: when DFS reaches `done` via the Goal1 path (`goal1 → help_desk → join1 → done`), it marks `done` as BLACK. Later, when the Goal2 path reaches `done` via `explain_result → done`, `done` is already BLACK, so the edge is treated as a normal forward/cross edge (line 92-94). This is correct so far.

But `done → orchestrator` is the critical back-edge. When DFS processes `done`'s neighbors, `orchestrator` is GRAY (still being explored in the DFS tree). So `done → orchestrator` gets reversed to `orchestrator → done` in the acyclic graph. This means `orchestrator` now has **acyclic edges to**: `goal1`, `goal2`, `end`, AND `done` (from reversal). This creates a layer assignment problem.

### Bug 2: Layer assignment collapse from reversed back-edge + convergent paths

**File:** `layout-engine.ts:104-132`

After cycle-breaking, the acyclic graph has:
- `orchestrator → done` (reversed back-edge)
- `join1 → done` (original edge)
- `explain_result → done` (original edge)

The longest-path algorithm computes `done`'s layer as:
```
longestPath(done) = max(
  longestPath(orchestrator) + 1,  // from reversed edge
  longestPath(join1) + 1,         // from goal1 branch
  longestPath(explain_result) + 1 // from goal2 branch
)
```

Since `orchestrator` is at layer 2 (start=0, question=1, orchestrator=2), and `join1` is at layer 5, and `explain_result` is at layer 6, `done` gets placed at layer 7. But `orchestrator → done` (reversed) also means the algorithm tries to compute `longestPath(orchestrator)` which depends on its parents in `acyclicRadj`. The reversed edge makes `done` a parent of `orchestrator` in `acyclicRadj`, creating a **potential infinite recursion or incorrect memoization**.

Wait - actually, the reversal makes `done → orchestrator` become `orchestrator → done` in `acyclicAdj`, and `done` appears in `acyclicRadj` of `orchestrator`... No. Let me re-trace:

When `done → orchestrator` is detected as a back-edge (line 82-86):
```typescript
reversedEdges.add(`done->orchestrator`);  // Mark as reversed
acyclicAdj.get(orchestrator)!.push(done); // reversed: orchestrator → done
acyclicRadj.get(done)!.push(orchestrator); // reversed: done's parent = orchestrator
```

So in the acyclic graph, `orchestrator → done` is added. Now `done` has parents: `orchestrator`, `join1`, `explain_result`.

For longest-path:
- `longestPath(done)` calls `longestPath(orchestrator)`, `longestPath(join1)`, `longestPath(explain_result)`
- `longestPath(orchestrator)` calls `longestPath(question)` → `longestPath(start)` → 0
- So `orchestrator` = layer 2

But the goal1/goal2 branches go through orchestrator anyway:
- `goal1` parent = `orchestrator` → layer 3
- `help_desk` / `find_metadata` parent = `goal1` → layer 4
- `join1` parent = `help_desk` & `find_metadata` → layer 5
- `done` parent includes `join1` (layer 5) → so `done` = layer 6 minimum

Meanwhile `end` has parent `orchestrator` (layer 2) → `end` = layer 3.

**This is the core bug**: `end` gets assigned to layer 3, but logically `end` should come AFTER `done`. The edge `orchestrator → end` is a legitimate forward edge, but because `end` has no dependency on `done`, the layer assignment puts `end` way too early. The visual result is `end` appearing at the same depth as `goal1`/`goal2` instead of at the bottom.

### Bug 3: `orchestrator` has both forward edge to `end` AND reversed back-edge from `done`

This makes `orchestrator` a node with edges going to nodes at very different layers (layer 3 for `goal1`/`goal2`, layer 3 for `end`, layer 6+ for `done`). The dummy node insertion (Phase 4) creates many dummy nodes for the `orchestrator → done` span, and the coordinate assignment produces overlapping or compressed layouts.

### Comparison: Why the original works

In the original orchestrator:
- Back-edge: `join → orchestrator` reversed to `orchestrator → join`
- `join` already has paths from all sg nodes, so its layer is naturally deep
- `final_response` depends on `join` (via condition), so it's placed after `join`
- `end` depends on `final_response`, so it's placed last
- The reversed `orchestrator → join` edge is redundant with the existing paths (orchestrator → sg* → join), so it doesn't distort layers

In v2, the reversed `orchestrator → done` edge introduces a **new long-span dependency** that doesn't exist through any other path from `orchestrator`, causing `done` to pull in dummy nodes and `end` to be orphaned at a shallow layer.

---

## Proposed Fixes

### Fix 1: Constrain `end`/output nodes to the last layer (Quick Win)

**File:** `layout-engine.ts`, Phase 2 (after line 125)

After longest-path assignment, post-process output-typed nodes to ensure they are on the maximum layer:

```typescript
// Post-process: push output nodes to the last layer
const maxLayerValue = Math.max(...Array.from(layerOf.values()));
for (const node of nodes) {
  if (node.type === 'output') {
    layerOf.set(node.id, maxLayerValue);
  }
}
```

**Pros:** Simple, directly fixes the `end` node placement.
**Cons:** Band-aid. Doesn't fix the underlying layer distortion for intermediate nodes.

### Fix 2: Ignore reversed edges during layer assignment (Proper Fix)

**File:** `layout-engine.ts`, Phase 2

The longest-path algorithm uses `acyclicRadj` which includes reversed back-edges as parents. The reversed `orchestrator → done` edge makes `orchestrator` a parent of `done` in the acyclic graph. This is technically correct for the DAG but distorts the visual layer assignment.

Instead, build a **separate parent map for layer assignment** that excludes reversed edges:

```typescript
// Build layer-assignment adjacency that excludes reversed edges
const layerRadj = new Map<string, string[]>();
for (const id of nodeIds) layerRadj.set(id, []);
for (const e of edges) {
  const key = `${e.from}->${e.to}`;
  if (reversedEdges.has(key)) continue; // Skip reversed edges
  if (nodeIds.has(e.from) && nodeIds.has(e.to)) {
    layerRadj.get(e.to)!.push(e.from);
  }
}
```

Then use `layerRadj` instead of `acyclicRadj` in the `longestPath()` function.

**Pros:** Reversed (back) edges don't artificially inflate layer depths. Nodes stay at natural topological depth.
**Cons:** May need adjustment to crossing minimization which still uses `acyclicAdj`/`acyclicRadj`.

### Fix 3: Smarter back-edge handling with heuristic edge weight (Best Long-Term Fix)

Rather than blindly reversing back-edges in DFS order, use a **minimum feedback arc set** heuristic:

1. Identify all cycles using Tarjan's SCC algorithm
2. For each SCC, choose the back-edge to reverse based on **minimum disruption** (e.g., prefer reversing edges that go from high in-degree nodes to low in-degree nodes)
3. Weight edges by path depth to prefer reversing shorter back-edges

This would correctly handle the v2 case where `done → orchestrator` spans many layers, by potentially choosing a different edge in the cycle to reverse.

**Pros:** Most robust solution, handles arbitrary complex cycles.
**Cons:** Higher implementation complexity. May be overkill for current use cases.

---

## Recommended Implementation Order

1. **Fix 2** (Ignore reversed edges in layer assignment) - This is the correct architectural fix. It separates the concern of "making the graph acyclic for ordering" from "computing visual depth." Estimated scope: ~15 lines changed in `layout-engine.ts`.

2. **Fix 1** (Output nodes to last layer) - Apply as a secondary safeguard. Even with Fix 2, output nodes should never appear before their logical predecessors. Estimated scope: ~5 lines.

3. **Fix 3** (Smarter SCC-based cycle breaking) - Only if more complex cyclic graphs are needed in the future. Not required for the current orchestrator-v2 case.

---

## Files to Modify

| File | Change |
|------|--------|
| `src/engine/layout-engine.ts` | Fix 2: Build separate `layerRadj` excluding reversed edges, use in `longestPath()` |
| `src/engine/layout-engine.ts` | Fix 1: Post-process output nodes to max layer |

---

## Validation

After applying fixes, verify:
1. `orchestrator-v2` renders with `end` at the bottom, `done` between the branches and `end`
2. Original `orchestrator` example still renders correctly (regression test)
3. `validation-loop` example still renders correctly
4. All other examples unchanged
5. Back-edges (`done → orchestrator`) still render with dashed styling
