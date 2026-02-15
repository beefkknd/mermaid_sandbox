import { createContext, useContext, useReducer, type Dispatch, type ReactNode } from "react";
import type { SandboxState, SandboxAction, ParsedGraph, LogEntry } from "../types";
import { resolveSteps } from "../engine/animation-engine";
import { applyStateDelta } from "../engine/state-manager";

const DEFAULT_YAML = `graph:
  nodes:
    - id: client
      label: Client
      type: input
    - id: server
      label: Server
    - id: database
      label: Database
    - id: response
      label: Response
      type: output

  edges:
    - from: client
      to: server
      label: "HTTP request"
    - from: server
      to: database
      label: "query"
    - from: database
      to: server
      label: "result"
    - from: server
      to: response
      label: "HTTP response"

initial_state:
  request: null
  data: null
  status: idle

steps:
  - node: client
    action: activate
    state_delta:
      update:
        request: "/api/users"
        status: sending

  - node: server
    action: activate
    state_delta:
      update:
        status: processing

  - node: database
    action: activate
    state_delta:
      update:
        status: querying

  - node: server
    action: highlight
    state_delta:
      update:
        data:
          - { id: 1, name: "Alice" }
        status: responding

  - node: response
    action: activate
    state_delta:
      update:
        status: done
`;

const EXAMPLE_PARALLEL = `graph:
  nodes:
    - id: gateway
      label: API Gateway
      type: input
    - id: user_svc
      label: User Service
    - id: order_svc
      label: Order Service
    - id: merge
      label: Merge Results
    - id: respond
      label: Respond
      type: output

  edges:
    - from: gateway
      to: user_svc
    - from: gateway
      to: order_svc
    - from: user_svc
      to: merge
    - from: order_svc
      to: merge
    - from: merge
      to: respond

initial_state:
  user_data: null
  order_data: null
  merged: null

steps:
  - node: gateway
    action: activate
    state_delta:
      update:
        status: dispatching

  - node: user_svc
    action: activate
    parallel_group: fetch
    state_delta:
      update:
        user_data: { name: "Alice" }

  - node: order_svc
    action: activate
    parallel_group: fetch
    state_delta:
      update:
        order_data: { total: 42.00 }

  - node: merge
    action: highlight
    state_delta:
      update:
        merged: { user: "Alice", total: 42.00 }

  - node: respond
    action: activate
    state_delta:
      update:
        status: complete
`;

const EXAMPLE_ORCHESTRATOR_V2 = `graph:
  nodes:
    - id: start
      label: START
      type: input
    - id: question
      label: Question
    - id: orchestrator
      label: Orchestrator
    - id: sg1
      label: common_help_desk
    - id: sg2
      label: clarify_respond
    - id: explain_metadata
      label: explain_metadata
    - id: es_query_gen
      label: es_query_gen
    - id: es_query_exec
      label: es_query_exec
    - id: query_analysis
      label: query_analysis
    - id: join
      label: Join
    - id: final_response
      label: Final Response
    - id: end
      label: END
      type: output

  edges:
    # Main flow: start -> question -> orchestrator
    - from: start
      to: question
    - from: question
      to: orchestrator

    # Orchestrator fans out to all subgoals
    - from: orchestrator
      to: sg1
      label: "Send(sg1)"
    - from: orchestrator
      to: sg2
      label: "Send(sg2)"
    - from: orchestrator
      to: explain_metadata
      label: "Send(explain)"
    - from: orchestrator
      to: es_query_gen
      label: "Send(gen)"
    - from: orchestrator
      to: es_query_exec
      label: "Send(exec)"
    - from: orchestrator
      to: query_analysis
      label: "Send(analysis)"

    # All subgoals converge at join
    - from: sg1
      to: join
    - from: sg2
      to: join
    - from: explain_metadata
      to: join
    - from: es_query_gen
      to: join
    - from: es_query_exec
      to: join
    - from: query_analysis
      to: join

    # Join returns to orchestrator
    - from: join
      to: orchestrator
      condition: "incomplete"

    # Orchestrator sends to final_response when complete
    - from: orchestrator
      to: final_response
      condition: "all complete"

    # Final response -> end
    - from: final_response
      to: end

layout:
  direction: LR
  edge_style: step
  node_spacing: 60
  layer_spacing: 180

initial_state:
  intent: null
  question: null
  goals_pending: 0
  goals_complete: 0
  iteration: 0

steps:
  # Start
  - node: start
    action: activate
    state_delta:
      update:
        intent: "user query received"

  # Question received
  - node: question
    action: activate
    state_delta:
      update:
        question: "complex multi-step query"

  # Iteration 1: Orchestrator dispatches sg1, sg2, explain_metadata
  - node: orchestrator
    action: highlight
    state_delta:
      update:
        goals_pending: 3
        iteration: 1

  - node: sg1
    action: activate
    parallel_group: fanout1
  - node: sg2
    action: activate
    parallel_group: fanout1
  - node: explain_metadata
    action: activate
    parallel_group: fanout1
    state_delta:
      update:
        goals_pending: 0
        goals_complete: 3

  - node: join
    action: highlight
    state_delta:
      update:
        goals_complete: 3

  # Iteration 2: Orchestrator dispatches es_query_gen, es_query_exec
  - node: orchestrator
    action: highlight
    state_delta:
      update:
        goals_pending: 2
        iteration: 2

  - node: es_query_gen
    action: activate
    parallel_group: fanout2
  - node: es_query_exec
    action: activate
    parallel_group: fanout2
    state_delta:
      update:
        goals_pending: 0
        goals_complete: 5

  - node: join
    action: highlight
    state_delta:
      update:
        goals_complete: 5

  # Iteration 3: Orchestrator dispatches query_analysis
  - node: orchestrator
    action: highlight
    state_delta:
      update:
        goals_pending: 1
        iteration: 3

  - node: query_analysis
    action: activate
    state_delta:
      update:
        goals_pending: 0
        goals_complete: 6

  - node: join
    action: highlight
    state_delta:
      update:
        goals_complete: 6

  # All complete -> final_response -> end
  - node: final_response
    action: activate
    state_delta:
      update:
        intent: "completed"

  - node: end
    action: activate
`;

const EXAMPLE_VALIDATION = `graph:
  nodes:
    - id: input
      label: User Input
      type: input
    - id: validate
      label: Validate
    - id: clarify
      label: Clarify
    - id: process
      label: Process
    - id: done
      label: Complete
      type: output

  edges:
    - from: input
      to: validate
    - from: validate
      to: process
      condition: "valid"
    - from: validate
      to: clarify
      condition: "!valid"
    - from: clarify
      to: input
      label: "retry"
    - from: process
      to: done

initial_state:
  input_text: ""
  valid: false
  attempts: 0

steps:
  - node: input
    action: activate
    state_delta:
      update:
        input_text: "hello wrld"
        attempts: 1

  - node: validate
    action: error
    state_delta:
      update:
        valid: false

  - node: clarify
    action: activate

  - node: input
    action: activate
    state_delta:
      update:
        input_text: "hello world"
        attempts: 2

  - node: validate
    action: highlight
    state_delta:
      update:
        valid: true

  - node: process
    action: activate

  - node: done
    action: activate
    state_delta:
      update:
        status: complete
`;

const EXAMPLE_ORCHESTRATOR = `graph:
  nodes:
    - id: start
      label: START
      type: input
    - id: reiterate
      label: reiterate_intention
    - id: orchestrator
      label: Orchestrator
    - id: sg1
      label: common_help_desk
    - id: sg2
      label: clarify_respond
    - id: sg3
      label: explain_metadata
    - id: sg4
      label: query_analysis
    - id: sg5
      label: show_results
    - id: sg6
      label: analyze_results
    - id: sg7
      label: lookup_metadata
    - id: sg8
      label: run_query
    - id: sg9
      label: es_query_gen
    - id: sg10
      label: paginate_es_query
    - id: join
      label: join
    - id: error_handler
      label: error_handler
    - id: final_response
      label: final_response
    - id: end
      label: END
      type: output

  edges:
    - from: start
      to: reiterate
    - from: reiterate
      to: orchestrator
    - from: orchestrator
      to: sg1
      label: "Send(sg1)"
    - from: orchestrator
      to: sg2
      label: "Send(sg2)"
    - from: orchestrator
      to: sg3
      label: "Send(sg3)"
    - from: orchestrator
      to: sg4
      label: "Send(sg4)"
    - from: orchestrator
      to: sg5
      label: "Send(sg5)"
    - from: orchestrator
      to: sg6
      label: "Send(sg6)"
    - from: orchestrator
      to: sg7
      label: "Send(sg7)"
    - from: orchestrator
      to: sg8
      label: "Send(sg8)"
    - from: orchestrator
      to: sg9
      label: "Send(sg9)"
    - from: orchestrator
      to: sg10
      label: "Send(sg10)"
    - from: sg1
      to: join
    - from: sg2
      to: join
    - from: sg3
      to: join
    - from: sg4
      to: join
    - from: sg5
      to: join
    - from: sg6
      to: join
    - from: sg7
      to: join
    - from: sg8
      to: join
    - from: sg9
      to: join
    - from: sg10
      to: join
    - from: orchestrator
      to: error_handler
      label: "error"
    - from: error_handler
      to: join
    - from: join
      to: orchestrator
      condition: "incomplete"

    # Orchestrator sends to final_response when complete
    - from: orchestrator
      to: final_response
      condition: "all complete"

    - from: final_response
      to: end

layout:
  direction: LR
  edge_style: step
  node_spacing: 50
  layer_spacing: 220

initial_state:
  intent: null
  subgoals_pending: 0
  subgoals_complete: 0
  iteration: 0
  error: null
  result: null

steps:
  - node: start
    action: activate
    state_delta:
      update:
        intent: "user query received"

  - node: reiterate
    action: activate
    state_delta:
      update:
        intent: "clarified intent"
        iteration: 1

  - node: orchestrator
    action: highlight
    state_delta:
      update:
        subgoals_pending: 10

  - node: sg1
    action: activate
    parallel_group: fanout
  - node: sg2
    action: activate
    parallel_group: fanout
  - node: sg3
    action: activate
    parallel_group: fanout
  - node: sg4
    action: activate
    parallel_group: fanout
  - node: sg5
    action: activate
    parallel_group: fanout
  - node: sg6
    action: activate
    parallel_group: fanout
  - node: sg7
    action: activate
    parallel_group: fanout
  - node: sg8
    action: activate
    parallel_group: fanout
  - node: sg9
    action: activate
    parallel_group: fanout
  - node: sg10
    action: activate
    parallel_group: fanout
    state_delta:
      update:
        subgoals_pending: 0
        subgoals_complete: 7

  - node: join
    action: highlight
    state_delta:
      update:
        subgoals_complete: 7

  - node: orchestrator
    action: highlight
    state_delta:
      update:
        iteration: 2
        subgoals_pending: 3

  - node: sg4
    action: activate
    parallel_group: fanout2
  - node: sg5
    action: activate
    parallel_group: fanout2
  - node: sg6
    action: activate
    parallel_group: fanout2
    state_delta:
      update:
        subgoals_pending: 0

  - node: join
    action: highlight
    state_delta:
      update:
        subgoals_complete: 10

  - node: final_response
    action: activate
    state_delta:
      update:
        result: "aggregated response"

  - node: end
    action: activate
    state_delta:
      update:
        intent: "completed"
`;

export const EXAMPLES: Record<string, string> = {
  "http-flow": DEFAULT_YAML,
  "parallel-svc": EXAMPLE_PARALLEL,
  "validation-loop": EXAMPLE_VALIDATION,
  "orchestrator": EXAMPLE_ORCHESTRATOR,
  "orchestrator-v2": EXAMPLE_ORCHESTRATOR_V2,
};

function generateLogEntries(graph: ParsedGraph): LogEntry[] {
  const resolved = resolveSteps(graph.steps);
  const entries: LogEntry[] = [];

  for (let batchIdx = 0; batchIdx < resolved.length; batchIdx++) {
    const batch = resolved[batchIdx];
    for (const step of batch.steps) {
      entries.push({
        stepIndex: batchIdx,
        node: step.node,
        action: step.action ?? "activate",
        parallelGroup: step.parallel_group,
        stateDelta: step.state_delta,
      });
    }
  }

  return entries;
}

const initialState: SandboxState = {
  graph: null,
  currentStepIndex: -1,
  stateHistory: [],
  activeNodes: new Map(),
  activeEdges: new Set(),
  changedKeys: new Set(),
  logEntries: [],
  playbackStatus: "idle",
  playbackSpeed: 1000,
  yamlError: null,
  yamlText: DEFAULT_YAML,
  theme: "dark",
};

function findActiveEdges(graph: ParsedGraph, activeNodeIds: string[], prevActiveNodeIds: string[]): Set<string> {
  const edges = new Set<string>();
  const graphEdges = graph.graph.edges;
  for (const nodeId of activeNodeIds) {
    for (const edge of graphEdges) {
      if (edge.to === nodeId && prevActiveNodeIds.includes(edge.from)) {
        edges.add(`${edge.from}->${edge.to}`);
      }
      if (edge.from === nodeId) {
        edges.add(`${edge.from}->${edge.to}`);
      }
    }
  }
  return edges;
}

function computeChangedKeys(
  prev: Record<string, unknown>,
  next: Record<string, unknown>
): Set<string> {
  const changed = new Set<string>();
  for (const key of Object.keys(next)) {
    if (JSON.stringify(prev[key]) !== JSON.stringify(next[key])) {
      changed.add(key);
    }
  }
  for (const key of Object.keys(prev)) {
    if (!(key in next)) changed.add(key);
  }
  return changed;
}

function computeStateAtStep(graph: ParsedGraph, stepIndex: number): {
  stateHistory: Record<string, unknown>[];
  activeNodes: Map<string, string>;
  activeEdges: Set<string>;
  changedKeys: Set<string>;
  prevActiveNodeIds: string[];
} {
  const resolved = resolveSteps(graph.steps);
  const history: Record<string, unknown>[] = [{ ...graph.initial_state }];
  let current = { ...graph.initial_state };
  let prevNodeIds: string[] = [];
  const active = new Map<string, string>();

  for (let i = 0; i <= stepIndex && i < resolved.length; i++) {
    const batch = resolved[i];
    if (i < stepIndex) {
      prevNodeIds = batch.steps.map((s) => s.node);
    }
    for (const step of batch.steps) {
      current = applyStateDelta(current, step.state_delta);
      active.set(step.node, step.action ?? "activate");
    }
    history.push({ ...current });
  }

  const currentNodeIds = stepIndex >= 0 && stepIndex < resolved.length
    ? resolved[stepIndex].steps.map((s) => s.node)
    : [];
  const activeEdges = findActiveEdges(graph, currentNodeIds, prevNodeIds);
  const prevState = history.length >= 2 ? history[history.length - 2] : {};
  const changedKeys = computeChangedKeys(prevState, current);

  return { stateHistory: history, activeNodes: active, activeEdges, changedKeys, prevActiveNodeIds: prevNodeIds };
}

function reducer(state: SandboxState, action: SandboxAction): SandboxState {
  switch (action.type) {
    case "SET_GRAPH": {
      const graph = action.payload;
      const logEntries = generateLogEntries(graph);
      return {
        ...state,
        graph,
        currentStepIndex: -1,
        stateHistory: [{ ...graph.initial_state }],
        activeNodes: new Map(),
        activeEdges: new Set(),
        changedKeys: new Set(),
        logEntries,
        playbackStatus: "idle",
        yamlError: null,
        yamlText: action.yamlText,
      };
    }
    case "STEP_FORWARD": {
      if (!state.graph) return state;
      const resolved = resolveSteps(state.graph.steps);
      const nextIndex = state.currentStepIndex + 1;
      if (nextIndex >= resolved.length) return { ...state, playbackStatus: "paused" };

      const { stateHistory, activeNodes, activeEdges, changedKeys } = computeStateAtStep(state.graph, nextIndex);
      return { ...state, currentStepIndex: nextIndex, stateHistory, activeNodes, activeEdges, changedKeys };
    }
    case "STEP_BACK": {
      if (!state.graph || state.currentStepIndex < 0) return state;
      const prevIndex = state.currentStepIndex - 1;

      if (prevIndex < 0) {
        return {
          ...state,
          currentStepIndex: -1,
          stateHistory: [{ ...state.graph.initial_state }],
          activeNodes: new Map(),
          activeEdges: new Set(),
          changedKeys: new Set(),
        };
      }

      const { stateHistory, activeNodes, activeEdges, changedKeys } = computeStateAtStep(state.graph, prevIndex);
      return { ...state, currentStepIndex: prevIndex, stateHistory, activeNodes, activeEdges, changedKeys };
    }
    case "GO_TO_STEP": {
      if (!state.graph) return state;
      const targetIndex = action.payload;

      if (targetIndex < 0) {
        return {
          ...state,
          currentStepIndex: -1,
          stateHistory: [{ ...state.graph.initial_state }],
          activeNodes: new Map(),
          activeEdges: new Set(),
          changedKeys: new Set(),
        };
      }

      const { stateHistory, activeNodes, activeEdges, changedKeys } = computeStateAtStep(state.graph, targetIndex);
      return { ...state, currentStepIndex: targetIndex, stateHistory, activeNodes, activeEdges, changedKeys };
    }
    case "PLAY":
      return { ...state, playbackStatus: "playing" };
    case "PAUSE":
      return { ...state, playbackStatus: "paused" };
    case "SET_SPEED":
      return { ...state, playbackSpeed: action.payload };
    case "SET_YAML_ERROR":
      return { ...state, yamlError: action.payload };
    case "SET_THEME":
      return { ...state, theme: action.theme };
    default:
      return state;
  }
}

const SandboxStateContext = createContext<SandboxState>(initialState);
const SandboxDispatchContext = createContext<Dispatch<SandboxAction>>(() => {});

export function SandboxProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  return (
    <SandboxStateContext.Provider value={state}>
      <SandboxDispatchContext.Provider value={dispatch}>
        {children}
      </SandboxDispatchContext.Provider>
    </SandboxStateContext.Provider>
  );
}

export function useSandboxState() {
  return useContext(SandboxStateContext);
}

export function useSandboxDispatch() {
  return useContext(SandboxDispatchContext);
}

export { DEFAULT_YAML };
