import type { GraphNode, GraphEdge, LayoutConfig, PortAssignment } from "../types";

export interface LayoutNode {
  id: string;
  label: string;
  type?: string;
  x: number;
  y: number;
  layer: number;
  width?: number;
  height?: number;
  isDummy?: boolean;
}

export interface LayoutResult {
  nodes: LayoutNode[];
  reversedEdges: Set<string>; // "from->to" keys of edges that were reversed for cycle breaking
  portAssignments: Map<string, PortAssignment>; // edge key -> port assignment
  nodeSizes: Map<string, { width: number; height: number }>;
}

const DEFAULT_CONFIG: Required<LayoutConfig> = {
  direction: "TB",
  node_spacing: 60,
  layer_spacing: 200,
  edge_style: "step",
};

// Default node dimensions (used when actual size is not measured)
const DEFAULT_NODE_WIDTH = 90;
const DEFAULT_NODE_HEIGHT = 36;

/**
 * Sugiyama-style layered graph layout with enhancements.
 *
 * 1. Cycle breaking (DFS, reverse back-edges)
 * 2. Longest-path layer assignment
 * 3. Barycenter crossing minimization with transpose heuristic
 * 4. Dummy nodes for long edges
 * 5. Port assignment for 4-directional handles
 * 6. Coordinate assignment with configurable spacing
 */
export function layoutGraph(
  nodes: GraphNode[],
  edges: GraphEdge[],
  config?: LayoutConfig
): LayoutResult {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const nodeIds = new Set(nodes.map((n) => n.id));

  // Build adjacency
  const adj = new Map<string, string[]>();
  const radj = new Map<string, string[]>();
  for (const id of nodeIds) {
    adj.set(id, []);
    radj.set(id, []);
  }
  for (const e of edges) {
    if (nodeIds.has(e.from) && nodeIds.has(e.to)) {
      adj.get(e.from)!.push(e.to);
      radj.get(e.to)!.push(e.from);
    }
  }

  // --- Phase 1: Cycle Breaking ---
  const reversedEdges = new Set<string>();
  const acyclicAdj = new Map<string, string[]>();
  const acyclicRadj = new Map<string, string[]>();
  for (const id of nodeIds) {
    acyclicAdj.set(id, []);
    acyclicRadj.set(id, []);
  }

  // DFS-based cycle detection
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map<string, number>();
  for (const id of nodeIds) color.set(id, WHITE);

  function dfs(u: string) {
    color.set(u, GRAY);
    for (const v of adj.get(u) ?? []) {
      if (color.get(v) === GRAY) {
        // Back-edge found — reverse it
        reversedEdges.add(`${u}->${v}`);
        acyclicAdj.get(v)!.push(u);
        acyclicRadj.get(u)!.push(v);
      } else if (color.get(v) === WHITE) {
        acyclicAdj.get(u)!.push(v);
        acyclicRadj.get(v)!.push(u);
        dfs(v);
      } else {
        // Already finished (BLACK) — normal edge
        acyclicAdj.get(u)!.push(v);
        acyclicRadj.get(v)!.push(u);
      }
    }
    color.set(u, BLACK);
  }

  for (const id of nodeIds) {
    if (color.get(id) === WHITE) dfs(id);
  }

  // --- Phase 2: Longest-path layer assignment ---
  // Build layer-assignment adjacency that excludes reversed edges
  // This prevents back-edges (reversed for cycle breaking) from distorting layer depths
  const layerRadj = new Map<string, string[]>();
  for (const id of nodeIds) layerRadj.set(id, []);
  for (const e of edges) {
    const key = `${e.from}->${e.to}`;
    if (reversedEdges.has(key)) continue; // Skip reversed edges
    if (nodeIds.has(e.from) && nodeIds.has(e.to)) {
      layerRadj.get(e.to)!.push(e.from);
    }
  }

  const layerOf = new Map<string, number>();
  const memo = new Map<string, number>();

  function longestPath(u: string): number {
    if (memo.has(u)) return memo.get(u)!;
    const parents = layerRadj.get(u) ?? [];
    if (parents.length === 0) {
      memo.set(u, 0);
      return 0;
    }
    let maxParent = 0;
    for (const p of parents) {
      maxParent = Math.max(maxParent, longestPath(p) + 1);
    }
    memo.set(u, maxParent);
    return maxParent;
  }

  for (const id of nodeIds) {
    layerOf.set(id, longestPath(id));
  }

  // Post-process: ensure output nodes appear after all non-output nodes
  const outputIds = new Set(nodes.filter((n) => n.type === "output").map((n) => n.id));
  let maxNonOutputLayer = 0;
  for (const [id, layer] of layerOf) {
    if (!outputIds.has(id)) {
      maxNonOutputLayer = Math.max(maxNonOutputLayer, layer);
    }
  }
  for (const id of outputIds) {
    const natural = layerOf.get(id)!;
    // Only push if the output node isn't already past all non-output nodes
    if (natural <= maxNonOutputLayer) {
      layerOf.set(id, maxNonOutputLayer + 1);
    }
  }

  // Group nodes by layer
  const maxLayer = Math.max(0, ...Array.from(layerOf.values()));
  const layers: string[][] = Array.from({ length: maxLayer + 1 }, () => []);
  for (const id of nodeIds) {
    layers[layerOf.get(id)!].push(id);
  }

  // --- Phase 3: Barycenter crossing minimization with transpose ---
  const PASSES = 12;
  for (let pass = 0; pass < PASSES; pass++) {
    if (pass % 2 === 0) {
      // Forward sweep: fix layer i, reorder layer i+1
      for (let i = 0; i < layers.length - 1; i++) {
        reorderLayer(layers, i + 1, i, acyclicRadj);
        // Transpose heuristic: try swapping adjacent nodes
        transposeLayer(layers, i + 1, i, acyclicRadj);
      }
    } else {
      // Backward sweep: fix layer i, reorder layer i-1
      for (let i = layers.length - 1; i > 0; i--) {
        reorderLayer(layers, i - 1, i, acyclicAdj);
        transposeLayer(layers, i - 1, i, acyclicAdj);
      }
    }
  }

  // --- Phase 4: Insert dummy nodes for long edges ---
  const dummyNodes: LayoutNode[] = [];
  const edgeToDummies = new Map<string, string[]>(); // edge key -> dummy node ids

  for (const e of edges) {
    if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) continue;
    // Skip reversed (back) edges — they are drawn as direct curved edges, not routed through dummies
    if (reversedEdges.has(`${e.from}->${e.to}`)) continue;
    const fromLayer = layerOf.get(e.from)!;
    const toLayer = layerOf.get(e.to)!;
    const layerDiff = Math.abs(toLayer - fromLayer);

    if (layerDiff > 1) {
      // Edge spans multiple layers - insert dummy nodes
      const dummies: string[] = [];
      const minLayer = Math.min(fromLayer, toLayer);
      const maxLayer2 = Math.max(fromLayer, toLayer);

      for (let l = minLayer + 1; l < maxLayer2; l++) {
        const dummyId = `__dummy_${e.from}_${e.to}_${l}`;
        dummies.push(dummyId);
        dummyNodes.push({
          id: dummyId,
          label: "",
          x: 0,
          y: 0,
          layer: l,
          isDummy: true,
        });
        // Add to appropriate layer array
        layers[l].push(dummyId);
      }
      edgeToDummies.set(`${e.from}->${e.to}`, dummies);
    }
  }

  // --- Phase 5: Coordinate assignment ---
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const dummyMap = new Map(dummyNodes.map((n) => [n.id, n]));
  const result: LayoutNode[] = [];
  const positionOf = new Map<string, { x: number; y: number }>();
  const nodeSizes = new Map<string, { width: number; height: number }>();

  // Initialize node sizes
  for (const n of nodes) {
    nodeSizes.set(n.id, { width: DEFAULT_NODE_WIDTH, height: DEFAULT_NODE_HEIGHT });
  }

  const isHorizontal = cfg.direction === "LR" || cfg.direction === "RL";

  for (let layerIdx = 0; layerIdx < layers.length; layerIdx++) {
    const layer = layers[layerIdx];
    const totalSize = (layer.length - 1) * cfg.node_spacing;
    const startOffset = -totalSize / 2;

    for (let pos = 0; pos < layer.length; pos++) {
      const nodeId = layer[pos];
      const n = nodeMap.get(nodeId);
      const d = dummyMap.get(nodeId);
      let x: number, y: number;

      if (isHorizontal) {
        x = layerIdx * cfg.layer_spacing;
        y = startOffset + pos * cfg.node_spacing;

        // Single-parent alignment: inherit parent's cross-axis position
        const parents = acyclicRadj.get(nodeId) ?? [];
        if (parents.length === 1 && layer.length === 1) {
          const parentPos = positionOf.get(parents[0]);
          if (parentPos) y = parentPos.y;
        }
      } else {
        x = startOffset + pos * cfg.node_spacing;
        y = layerIdx * cfg.layer_spacing;

        const parents = acyclicRadj.get(nodeId) ?? [];
        if (parents.length === 1 && layer.length === 1) {
          const parentPos = positionOf.get(parents[0]);
          if (parentPos) x = parentPos.x;
        }
      }

      // Round to integers to avoid sub-pixel rendering artifacts
      x = Math.round(x);
      y = Math.round(y);

      positionOf.set(nodeId, { x, y });

      if (n) {
        result.push({
          id: n.id,
          label: n.label,
          type: n.type,
          x,
          y,
          layer: layerIdx,
        });
      } else if (d) {
        result.push({
          ...d,
          x,
          y,
        });
      }
    }
  }

  // --- Phase 6: Port assignment ---
  const portAssignments = assignPorts(
    edges,
    result,
    nodeSizes,
    cfg.direction
  );

  return { nodes: result, reversedEdges, portAssignments, nodeSizes };
}

/**
 * Assign port handles to each edge based on relative node positions.
 * Includes port spreading to avoid edges merging at the same point.
 */
export function assignPorts(
  edges: GraphEdge[],
  layoutNodes: LayoutNode[],
  nodeSizes: Map<string, { width: number; height: number }>,
  direction: string
): Map<string, PortAssignment> {
  const portAssignments = new Map<string, PortAssignment>();
  const nodeMap = new Map(layoutNodes.map((n) => [n.id, n]));

  interface EdgeSideInfo {
    key: string;
    edge: GraphEdge;
    sourceNode: LayoutNode;
    targetNode: LayoutNode;
    sourceSize: { width: number; height: number };
    targetSize: { width: number; height: number };
    sourceSide: string;
    targetSide: string;
  }

  const edgeInfos: EdgeSideInfo[] = [];

  // First pass: determine sides for all edges
  for (const e of edges) {
    const key = `${e.from}->${e.to}`;
    const sourceNode = nodeMap.get(e.from);
    const targetNode = nodeMap.get(e.to);

    if (!sourceNode || !targetNode) continue;

    const sourceSize = nodeSizes.get(e.from) ?? { width: DEFAULT_NODE_WIDTH, height: DEFAULT_NODE_HEIGHT };
    const targetSize = nodeSizes.get(e.to) ?? { width: DEFAULT_NODE_WIDTH, height: DEFAULT_NODE_HEIGHT };

    // Determine relative position
    const dx = targetNode.x - sourceNode.x;
    const dy = targetNode.y - sourceNode.y;

    let sourceSide: string;
    let targetSide: string;

    // Determine best side based on relative position and direction preference
    const isHorizontal = direction === "LR" || direction === "RL";

    if (isHorizontal) {
      // Prefer left/right for horizontal layouts
      if (dx > 0) {
        // Target is to the right
        sourceSide = "source-right";
        targetSide = "target-left";
      } else if (dx < 0) {
        // Target is to the left
        sourceSide = "source-left";
        targetSide = "target-right";
      } else {
        // Same x position - use vertical
        if (dy > 0) {
          sourceSide = "source-bottom";
          targetSide = "target-top";
        } else {
          sourceSide = "source-top";
          targetSide = "target-bottom";
        }
      }
    } else {
      // Prefer top/bottom for vertical layouts
      if (dy > 0) {
        // Target is below
        sourceSide = "source-bottom";
        targetSide = "target-top";
      } else if (dy < 0) {
        // Target is above
        sourceSide = "source-top";
        targetSide = "target-bottom";
      } else {
        // Same y position - use horizontal
        if (dx > 0) {
          sourceSide = "source-right";
          targetSide = "target-left";
        } else {
          sourceSide = "source-left";
          targetSide = "target-right";
        }
      }
    }

    edgeInfos.push({
      key,
      edge: e,
      sourceNode,
      targetNode,
      sourceSize,
      targetSize,
      sourceSide,
      targetSide,
    });
  }

  // Group edges by (nodeId, side) for port spreading
  const sourceSideMap = new Map<string, EdgeSideInfo[]>();
  const targetSideMap = new Map<string, EdgeSideInfo[]>();

  for (const info of edgeInfos) {
    const sourceKey = `${info.sourceNode.id}:${info.sourceSide}`;
    const targetKey = `${info.targetNode.id}:${info.targetSide}`;

    if (!sourceSideMap.has(sourceKey)) sourceSideMap.set(sourceKey, []);
    if (!targetSideMap.has(targetKey)) targetSideMap.set(targetKey, []);

    sourceSideMap.get(sourceKey)!.push(info);
    targetSideMap.get(targetKey)!.push(info);
  }

  // Helper to calculate spread offset
  function getSpreadOffset(
    index: number,
    total: number,
    sideLength: number
  ): number {
    if (total <= 1) return 0;
    const spacing = sideLength / (total + 1);
    return (index + 1) * spacing - sideLength / 2;
  }

  // Get the side length for calculating offsets
  function getSideLength(size: { width: number; height: number }, side: string): number {
    // Top/bottom sides use width, left/right sides use height
    if (side === "source-top" || side === "target-top" ||
        side === "source-bottom" || side === "target-bottom") {
      return size.width;
    }
    return size.height;
  }

  // Second pass: calculate port positions with spreading
  for (const info of edgeInfos) {
    const sourceKey = `${info.sourceNode.id}:${info.sourceSide}`;
    const targetKey = `${info.targetNode.id}:${info.targetSide}`;

    const sourceGroup = sourceSideMap.get(sourceKey) ?? [];
    const targetGroup = targetSideMap.get(targetKey) ?? [];

    const sourceIndex = sourceGroup.indexOf(info);
    const targetIndex = targetGroup.indexOf(info);

    const sourceSideLength = getSideLength(info.sourceSize, info.sourceSide);
    const targetSideLength = getSideLength(info.targetSize, info.targetSide);

    const sourceOffset = getSpreadOffset(sourceIndex, sourceGroup.length, sourceSideLength);
    const targetOffset = getSpreadOffset(targetIndex, targetGroup.length, targetSideLength);

    // Calculate port positions with spread offsets
    const sourcePort = getPortPosition(info.sourceNode, info.sourceSize, info.sourceSide, sourceOffset);
    const targetPort = getPortPosition(info.targetNode, info.targetSize, info.targetSide, targetOffset);

    portAssignments.set(info.key, {
      sourceHandle: info.sourceSide,
      targetHandle: info.targetSide,
      sourcePort,
      targetPort,
    });
  }

  return portAssignments;
}

/**
 * Calculate the port position based on node position, size, and side.
 * @param node - The layout node
 * @param size - The node dimensions
 * @param side - The side (source-top, target-bottom, etc.)
 * @param offset - Optional offset along the node edge for port spreading (positive = right/down, negative = left/up)
 */
export function getPortPosition(
  node: LayoutNode,
  size: { width: number; height: number },
  side: string,
  offset: number = 0
): { x: number; y: number } {
  // React Flow uses top-left corner for node.position
  // Convert to edge-based coordinates
  switch (side) {
    case "source-top":
    case "target-top":
      return { x: node.x + size.width / 2 + offset, y: node.y };
    case "source-bottom":
    case "target-bottom":
      return { x: node.x + size.width / 2 + offset, y: node.y + size.height };
    case "source-left":
    case "target-left":
      return { x: node.x, y: node.y + size.height / 2 + offset };
    case "source-right":
    case "target-right":
      return { x: node.x + size.width, y: node.y + size.height / 2 + offset };
    default:
      return { x: node.x + size.width / 2, y: node.y + size.height / 2 };
  }
}

/**
 * Reorder nodes in `targetLayerIdx` based on barycenter of connected nodes
 * in `fixedLayerIdx`.
 */
function reorderLayer(
  layers: string[][],
  targetLayerIdx: number,
  fixedLayerIdx: number,
  connMap: Map<string, string[]>,
) {
  const fixedLayer = layers[fixedLayerIdx];
  const fixedPos = new Map<string, number>();
  fixedLayer.forEach((id, idx) => fixedPos.set(id, idx));

  const barycenters = new Map<string, number>();
  for (const nodeId of layers[targetLayerIdx]) {
    const connected = (connMap.get(nodeId) ?? []).filter((id) =>
      fixedPos.has(id)
    );
    if (connected.length > 0) {
      const sum = connected.reduce((s, id) => s + fixedPos.get(id)!, 0);
      barycenters.set(nodeId, sum / connected.length);
    } else {
      // No connections — keep current relative position
      barycenters.set(nodeId, layers[targetLayerIdx].indexOf(nodeId));
    }
  }

  layers[targetLayerIdx].sort((a, b) => {
    return (barycenters.get(a) ?? 0) - (barycenters.get(b) ?? 0);
  });
}

/**
 * Transpose heuristic: try swapping adjacent nodes in a layer if it reduces crossings.
 */
function transposeLayer(
  layers: string[][],
  targetLayerIdx: number,
  fixedLayerIdx: number,
  connMap: Map<string, string[]>,
) {
  const layer = layers[targetLayerIdx];
  if (layer.length < 2) return;

  const fixedLayer = layers[fixedLayerIdx];
  const fixedPos = new Map<string, number>();
  fixedLayer.forEach((id, idx) => fixedPos.set(id, idx));

  // Count crossings between two adjacent nodes
  function countCrossings(a: string, b: string): number {
    const connectionsA = connMap.get(a) ?? [];
    const connectionsB = connMap.get(b) ?? [];
    let crossings = 0;

    for (const sourceA of connectionsA) {
      if (!fixedPos.has(sourceA)) continue;
      const posA = fixedPos.get(sourceA)!;

      for (const sourceB of connectionsB) {
        if (!fixedPos.has(sourceB)) continue;
        const posB = fixedPos.get(sourceB)!;

        if ((posA - posB) > 0) crossings++;
      }
    }
    return crossings;
  }

  // Try swapping adjacent pairs
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < layer.length - 1; i++) {
      const a = layer[i];
      const b = layer[i + 1];

      const beforeCrossings = countCrossings(a, b) + countCrossings(b, a);
      // Swap
      layer[i] = b;
      layer[i + 1] = a;
      const afterCrossings = countCrossings(a, b) + countCrossings(b, a);

      if (afterCrossings >= beforeCrossings) {
        // Swap back - no improvement
        layer[i] = a;
        layer[i + 1] = b;
      } else {
        improved = true;
      }
    }
  }
}
