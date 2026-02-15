# Enhancement Plan 1: Edge Routing, Port Flexibility, and Background Toggle

## Issues Identified

### 1. Edge Intersections / Crossings
The current layout engine uses a **barycenter heuristic** (6 passes) for crossing minimization, but it's not sufficient — edges still visibly cross in the rendered graph. Root causes:

- **No edge routing / path-finding**: Edges are drawn using ReactFlow's built-in `getSmoothStepPath()` or `getBezierPath()`, which compute paths purely from source/target coordinates. They have **no awareness of other nodes or edges** in the graph, so paths can cut through nodes or overlap each other.
- **Back-edge handling is minimal**: Reversed cycle-breaking edges only get a flat 40px offset — not enough to avoid collisions with other edges in dense graphs.
- **Single connection point per side**: Each node has exactly one handle per side, so all edges connecting to the same side of a node share the same anchor point, causing visual congestion at fan-in/fan-out nodes (e.g., the Orchestrator fanning out to 10 subgoals, or the `join` node receiving 10+ incoming edges).

### 2. Port/Anchor Positions — Only Top/Bottom or Left/Right
`CustomNode.tsx:50-52` hard-codes handle positions based on layout direction:
- **TB mode**: target=Top, source=Bottom
- **LR mode**: target=Left, source=Right

This means edges can **only** enter from one side and exit from the opposite side. There is no support for:
- Mixed-direction connections (e.g., a side edge for a feedback loop)
- Per-edge port assignment (e.g., an edge leaving from the right side of a node in TB mode)
- Multiple handles per side (spreading fan-out edges across the node boundary)

The Mermaid reference SVGs in `sample_data/` demonstrate much more natural layouts where edges connect from **any** side of a node depending on relative position, and the ELK layout engine routes edges around obstacles.

### 3. Background Toggle
The dark/light/none toggle **does exist** in `ThemeToggle.tsx` and works correctly. It cycles: dark → light → none (transparent, no grid). The button is positioned at top-right in `App.tsx`. No fix needed here — just confirming it's present and functional.

---

## Proposed Enhancements

### Enhancement A: Smarter Edge Routing with Obstacle Avoidance

**Goal**: Eliminate edge-through-node intersections and reduce edge-edge crossings.

**Approach**: Replace ReactFlow's generic path functions with a custom edge routing algorithm that is aware of node bounding boxes.

#### A1. Orthogonal Edge Router
Implement a visibility-graph or channel-based orthogonal router:
1. After layout is computed, collect all node bounding boxes (position + measured size).
2. For each edge, compute a path that:
   - Leaves the source handle orthogonally
   - Routes through available channels between nodes (horizontal/vertical corridors)
   - Avoids overlapping with node bounding boxes (with padding)
   - Enters the target handle orthogonally
3. Return the path as an SVG `d` attribute string for `<path>`.

**Implementation location**: New file `src/engine/edge-router.ts`

**Integration**: `CustomEdge.tsx` receives the pre-computed path via `data.routedPath` and uses it directly instead of calling `getSmoothStepPath()` / `getBezierPath()`.

#### A2. Edge Spacing at Shared Ports
When multiple edges share the same handle (e.g., 10 edges entering `join` from the top):
1. Calculate how many edges connect to each side of each node.
2. Distribute connection points evenly along that side (e.g., 10 edges → 10 evenly-spaced points across the top edge of the node).
3. Pass the offset connection coordinates to the edge router.

**Implementation location**: Extend `layout-engine.ts` to return `portAssignments: Map<string, {x: number, y: number}>` per edge endpoint.

#### A3. Back-Edge Routing
For reversed cycle-breaking edges (e.g., `join → Orchestrator` loop):
1. Route the back-edge around the outside of the graph (wider arc).
2. Use a distinct visual lane on the left/right margin of the layout.
3. Increase the spacing to clearly separate the feedback path from the forward flow.

---

### Enhancement B: Flexible Port Positions (4-Directional Handles)

**Goal**: Allow edges to connect from any side of a node, producing more natural layouts like the Mermaid reference SVGs.

#### B1. Add All 4 Handles to Every Node
In `CustomNode.tsx`, render handles on all 4 sides (Top, Bottom, Left, Right) with unique IDs:
```
<Handle type="target" position={Position.Top} id="target-top" />
<Handle type="target" position={Position.Left} id="target-left" />
<Handle type="source" position={Position.Bottom} id="source-bottom" />
<Handle type="source" position={Position.Right} id="source-right" />
```

#### B2. Port Assignment Algorithm
Add a port selection phase to the layout engine that, for each edge, picks the optimal source/target handle based on:
- **Relative position** of source and target nodes (e.g., if target is directly to the right, use source=Right, target=Left)
- **Layout direction** as a preference (TB prefers top/bottom, LR prefers left/right) but allows exceptions
- **Congestion**: If one side already has many connections, prefer a less congested side

**Implementation location**: New function `assignPorts()` in `layout-engine.ts` or `edge-router.ts`.

**Output**: Each edge gets `sourceHandle` and `targetHandle` IDs that ReactFlow uses to pick the correct connection point.

#### B3. Support Additional Layout Directions
Extend `LayoutConfig.direction` to support all 4 Mermaid directions:
- `"TB"` — Top to Bottom (current)
- `"BT"` — Bottom to Top (new)
- `"LR"` — Left to Right (current)
- `"RL"` — Right to Left (new)

This requires:
- `layout-engine.ts`: Flip coordinate assignment for BT/RL
- `types/index.ts`: Update `direction` type to `"LR" | "RL" | "TB" | "BT"`
- `schema-validator.ts`: Accept new direction values

---

### Enhancement C: Improved Crossing Minimization in Layout Engine

**Goal**: Reduce crossings at the layout level (before edge routing).

#### C1. More Barycenter Passes + Transpose Heuristic
- Increase passes from 6 to 12-24 for denser graphs
- After barycenter ordering, run a **transpose** step: try swapping adjacent nodes in each layer and keep the swap if it reduces crossings

#### C2. Edge Concentration for Fan-Out/Fan-In
For nodes with high fan-out (like Orchestrator → 10 subgoals):
- Insert a virtual "concentrator" node in the intermediate layer
- Route all fan-out edges through the concentrator
- This turns a 1-to-N pattern into 1-to-1 + 1-to-N, reducing crossing opportunities

#### C3. Dummy Nodes for Long Edges
When an edge spans multiple layers (skips intermediate layers):
- Insert dummy/virtual nodes at each intermediate layer
- Include dummy nodes in crossing minimization
- Route the edge through the dummy node positions for cleaner paths
- This is a standard Sugiyama technique currently missing from the engine

---

## Priority Order

| Priority | Enhancement | Impact | Effort |
|----------|------------|--------|--------|
| **P0** | B1+B2: 4-directional handles + port assignment | High — immediately reduces visual clutter at fan-in/fan-out nodes | Medium |
| **P1** | C3: Dummy nodes for long edges | High — standard Sugiyama improvement, fixes many crossing issues | Medium |
| **P1** | A2: Edge spacing at shared ports | High — spreads connections along node sides | Low-Medium |
| **P2** | C1: More passes + transpose | Medium — incremental improvement to crossing minimization | Low |
| **P2** | B3: BT/RL directions | Medium — feature parity with Mermaid reference | Low |
| **P3** | A1: Full orthogonal edge router | High visual quality — but complex to implement correctly | High |
| **P3** | A3: Back-edge routing lanes | Medium — cosmetic improvement for cyclic graphs | Medium |
| **P3** | C2: Edge concentration | Medium — helps specific patterns (high fan-out) | Medium |

---

## Files to Modify

| File | Changes |
|------|---------|
| `src/engine/layout-engine.ts` | Dummy nodes, port assignment, transpose heuristic, BT/RL support |
| `src/engine/edge-router.ts` | **New file** — orthogonal routing, obstacle avoidance |
| `src/components/nodes/CustomNode.tsx` | 4-directional handles with IDs |
| `src/components/nodes/CustomEdge.tsx` | Accept pre-routed paths, handle port-aware source/target |
| `src/components/GraphPanel.tsx` | Pass port assignments and routed paths to edges |
| `src/types/index.ts` | Extend `LayoutConfig.direction`, add port/routing types |
| `src/parser/schema-validator.ts` | Accept `BT`, `RL` direction values |

---

## Non-Goals (Out of Scope)

- Replacing the layout engine with a third-party library (e.g., ELK, dagre) — we improve the existing engine
- Drag-and-drop node repositioning with automatic edge re-routing
- Edge bundling (grouping parallel edges into a single visual bundle)
- Animation/transition of edge paths during playback
