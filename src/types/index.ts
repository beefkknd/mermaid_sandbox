export interface GraphNode {
  id: string;
  label: string;
  type?: "input" | "output" | "default";
}

export interface GraphEdge {
  from: string;
  to: string;
  label?: string;
  condition?: string;
}

export interface GraphDefinition {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface StateDelta {
  add?: Record<string, unknown>;
  update?: Record<string, unknown>;
  remove?: string[];
}

export interface Step {
  node: string;
  action?: "activate" | "deactivate" | "highlight" | "error";
  parallel_group?: string;
  state_delta?: StateDelta;
}

export interface LayoutConfig {
  direction?: "LR" | "RL" | "TB" | "BT";
  node_spacing?: number;
  layer_spacing?: number;
  edge_style?: "step" | "bezier";
}

export interface PortAssignment {
  sourceHandle: string;
  targetHandle: string;
  sourcePort: { x: number; y: number };
  targetPort: { x: number; y: number };
}

export interface RoutingResult {
  path: string;
  labelX: number;
  labelY: number;
}

export interface ParsedGraph {
  graph: GraphDefinition;
  initial_state: Record<string, unknown>;
  steps: Step[];
  layout?: LayoutConfig;
}

export interface LogEntry {
  stepIndex: number;
  node: string;
  action: string;
  parallelGroup?: string;
  stateDelta?: StateDelta;
}

export type PlaybackStatus = "idle" | "playing" | "paused";
export type Theme = "dark" | "light" | "none";

export interface SandboxState {
  graph: ParsedGraph | null;
  currentStepIndex: number;
  stateHistory: Record<string, unknown>[];
  activeNodes: Map<string, string>; // nodeId -> action
  activeEdges: Set<string>; // "from->to" keys of edges being traversed
  changedKeys: Set<string>; // state keys that changed in the last step
  logEntries: LogEntry[];
  playbackStatus: PlaybackStatus;
  playbackSpeed: number;
  yamlError: string | null;
  yamlText: string;
  theme: Theme;
}

export type SandboxAction =
  | { type: "SET_GRAPH"; payload: ParsedGraph; yamlText: string }
  | { type: "STEP_FORWARD" }
  | { type: "STEP_BACK" }
  | { type: "GO_TO_STEP"; payload: number }
  | { type: "PLAY" }
  | { type: "PAUSE" }
  | { type: "SET_SPEED"; payload: number }
  | { type: "SET_YAML_ERROR"; payload: string | null }
  | { type: "SET_THEME"; theme: Theme };
