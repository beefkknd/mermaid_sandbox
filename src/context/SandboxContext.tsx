import { createContext, useContext, useReducer, type Dispatch, type ReactNode } from "react";
import type { SandboxState, SandboxAction, ParsedGraph, LogEntry, NodeActivation } from "../types";
import { resolveStepsForTestCases, type ResolvedStepBatch } from "../engine/animation-engine";
import { applyStateDelta } from "../engine/state-manager";

// Import YAML configs from configs folder
import defaultYaml from "../configs/default.yaml?raw";
import exampleParallelYaml from "../configs/example-parallel.yaml?raw";
import exampleOrchestratorV2Yaml from "../configs/example-orchestrator-v2.yaml?raw";
import exampleOrchestratorV3Yaml from "../configs/example-orchestrator-v3.yaml?raw";
import exampleValidationYaml from "../configs/example-validation.yaml?raw";
import exampleOrchestratorYaml from "../configs/example-orchestrator.yaml?raw";

export const EXAMPLES: Record<string, string> = {
  "http-flow": defaultYaml,
  "parallel-svc": exampleParallelYaml,
  "validation-loop": exampleValidationYaml,
  "orchestrator": exampleOrchestratorYaml,
  "orchestrator-v2": exampleOrchestratorV2Yaml,
  "orchestrator-v3": exampleOrchestratorV3Yaml,
};

function generateLogEntries(graph: ParsedGraph, selectedTestCases: string[] = []): LogEntry[] {
  const resolved = resolveStepsForTestCases(graph, selectedTestCases);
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
        testCaseId: batch.testCaseId,
        testCaseColor: batch.testCaseColor,
        testCaseName: batch.testCaseName,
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
  yamlText: defaultYaml,
  theme: "dark",
  selectedTestCases: [],
  availableTestCases: [],
};

function findActiveEdges(graph: ParsedGraph, activeNodeIds: string[], prevActiveNodeIds: string[]): Set<string> {
  const edges = new Set<string>();
  const graphEdges = graph.graph.edges;
  // Only highlight the edge that was just traversed (from prevActiveNodeIds to activeNodeIds)
  for (const nodeId of activeNodeIds) {
    for (const edge of graphEdges) {
      if (edge.to === nodeId && prevActiveNodeIds.includes(edge.from)) {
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

function computeStateAtStep(graph: ParsedGraph, stepIndex: number, selectedTestCases: string[] = []): {
  stateHistory: Record<string, unknown>[];
  activeNodes: Map<string, NodeActivation>;
  activeEdges: Set<string>;
  changedKeys: Set<string>;
  prevActiveNodeIds: string[];
} {
  const resolved = resolveStepsForTestCases(graph, selectedTestCases);
  const history: Record<string, unknown>[] = [{ ...graph.initial_state }];
  let current = { ...graph.initial_state };
  let prevNodeIds: string[] = [];
  const active = new Map<string, NodeActivation>();

  for (let i = 0; i <= stepIndex && i < resolved.length; i++) {
    const batch = resolved[i] as ResolvedStepBatch;
    if (i < stepIndex) {
      prevNodeIds = batch.steps.map((s) => s.node);
    }
    for (const step of batch.steps) {
      current = applyStateDelta(current, step.state_delta);
      active.set(step.node, {
        action: step.action ?? "activate",
        testCaseId: batch.testCaseId,
        color: batch.testCaseColor,
      });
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

// Helper function to get resolved steps based on current test case selection
export function getResolvedSteps(state: SandboxState): ResolvedStepBatch[] {
  if (!state.graph) return [];
  return resolveStepsForTestCases(state.graph, state.selectedTestCases);
}

function reducer(state: SandboxState, action: SandboxAction): SandboxState {
  switch (action.type) {
    case "SET_GRAPH": {
      const graph = action.payload;
      const availableTestCases = graph.test_cases || [];
      // Auto-select first test case if available
      const selectedTestCases = availableTestCases.length > 0
        ? [availableTestCases[0].id]
        : [];
      const logEntries = generateLogEntries(graph, selectedTestCases);
      return {
        ...state,
        graph,
        availableTestCases,
        selectedTestCases,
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
    case "SELECT_TEST_CASES": {
      if (!state.graph) return state;
      const selectedTestCases = action.payload;
      const logEntries = generateLogEntries(state.graph, selectedTestCases);
      return {
        ...state,
        selectedTestCases,
        currentStepIndex: -1,
        stateHistory: [{ ...state.graph.initial_state }],
        activeNodes: new Map(),
        activeEdges: new Set(),
        changedKeys: new Set(),
        logEntries,
        playbackStatus: "idle",
      };
    }
    case "STEP_FORWARD": {
      if (!state.graph) return state;
      const resolved = resolveStepsForTestCases(state.graph, state.selectedTestCases);
      const nextIndex = state.currentStepIndex + 1;
      if (nextIndex >= resolved.length) return { ...state, playbackStatus: "paused" };

      const { stateHistory, activeNodes, activeEdges, changedKeys } = computeStateAtStep(state.graph, nextIndex, state.selectedTestCases);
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

      const { stateHistory, activeNodes, activeEdges, changedKeys } = computeStateAtStep(state.graph, prevIndex, state.selectedTestCases);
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

      const { stateHistory, activeNodes, activeEdges, changedKeys } = computeStateAtStep(state.graph, targetIndex, state.selectedTestCases);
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

export { defaultYaml as DEFAULT_YAML };
