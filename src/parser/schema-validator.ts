export function validateSchema(data: Record<string, unknown>): string | null {
  // Top-level keys
  if (!data.graph || typeof data.graph !== "object") {
    return "Missing or invalid 'graph' section";
  }
  if (!("initial_state" in data)) {
    return "Missing 'initial_state' section";
  }
  if (!Array.isArray(data.steps)) {
    return "Missing or invalid 'steps' section (must be an array)";
  }

  const graph = data.graph as Record<string, unknown>;

  // Nodes
  if (!Array.isArray(graph.nodes) || graph.nodes.length === 0) {
    return "graph.nodes must be a non-empty array";
  }

  const nodeIds = new Set<string>();
  for (let i = 0; i < graph.nodes.length; i++) {
    const node = graph.nodes[i] as Record<string, unknown>;
    if (!node.id || typeof node.id !== "string") {
      return `graph.nodes[${i}]: missing or invalid 'id'`;
    }
    if (!node.label || typeof node.label !== "string") {
      return `graph.nodes[${i}]: missing or invalid 'label'`;
    }
    if (node.type && !["input", "output", "default"].includes(node.type as string)) {
      return `graph.nodes[${i}]: invalid type '${node.type}' (must be input, output, or default)`;
    }
    if (nodeIds.has(node.id as string)) {
      return `graph.nodes[${i}]: duplicate node id '${node.id}'`;
    }
    nodeIds.add(node.id as string);
  }

  // Edges
  if (graph.edges) {
    if (!Array.isArray(graph.edges)) {
      return "graph.edges must be an array";
    }
    for (let i = 0; i < graph.edges.length; i++) {
      const edge = graph.edges[i] as Record<string, unknown>;
      if (!edge.from || typeof edge.from !== "string") {
        return `graph.edges[${i}]: missing or invalid 'from'`;
      }
      if (!edge.to || typeof edge.to !== "string") {
        return `graph.edges[${i}]: missing or invalid 'to'`;
      }
      if (!nodeIds.has(edge.from as string)) {
        return `graph.edges[${i}]: 'from' references unknown node '${edge.from}'`;
      }
      if (!nodeIds.has(edge.to as string)) {
        return `graph.edges[${i}]: 'to' references unknown node '${edge.to}'`;
      }
    }
  }

  // Layout
  if (data.layout) {
    if (typeof data.layout !== "object") {
      return "layout must be an object";
    }
    const layout = data.layout as Record<string, unknown>;
    const validDirections = ["LR", "RL", "TB", "BT"];
    if (layout.direction && !validDirections.includes(layout.direction as string)) {
      return `layout.direction must be one of: ${validDirections.join(", ")}`;
    }
    const validEdgeStyles = ["step", "bezier"];
    if (layout.edge_style && !validEdgeStyles.includes(layout.edge_style as string)) {
      return `layout.edge_style must be one of: ${validEdgeStyles.join(", ")}`;
    }
    if (layout.node_spacing !== undefined && typeof layout.node_spacing !== "number") {
      return "layout.node_spacing must be a number";
    }
    if (layout.layer_spacing !== undefined && typeof layout.layer_spacing !== "number") {
      return "layout.layer_spacing must be a number";
    }
  }

  // Steps
  const steps = data.steps as Array<Record<string, unknown>>;
  const validActions = ["activate", "deactivate", "highlight", "error"];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (!step.node || typeof step.node !== "string") {
      return `steps[${i}]: missing or invalid 'node'`;
    }
    if (!nodeIds.has(step.node as string)) {
      return `steps[${i}]: references unknown node '${step.node}'`;
    }
    if (step.action && !validActions.includes(step.action as string)) {
      return `steps[${i}]: invalid action '${step.action}'`;
    }
    if (step.state_delta) {
      if (typeof step.state_delta !== "object") {
        return `steps[${i}]: state_delta must be an object`;
      }
      const delta = step.state_delta as Record<string, unknown>;
      if (delta.add && typeof delta.add !== "object") {
        return `steps[${i}]: state_delta.add must be an object`;
      }
      if (delta.update && typeof delta.update !== "object") {
        return `steps[${i}]: state_delta.update must be an object`;
      }
      if (delta.remove && !Array.isArray(delta.remove)) {
        return `steps[${i}]: state_delta.remove must be an array`;
      }
    }
  }

  return null;
}
