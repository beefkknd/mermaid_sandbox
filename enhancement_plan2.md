# Plan: Test Cases Support for Orchestrator-v2

## Context

The orchestrator-v2 example currently shows one monolithic flow with all 6 subgoals firing together. The user wants to split it into separate **test cases** that show different paths through the same graph:

- **TC1** ("what's shipment"): Simple path — orchestrator dispatches only `sg1` (common_help_desk), join, done.
- **TC2** ("show me one shipment from China"): Complex path — orchestrator dispatches `explain_metadata`, `es_query_gen`, `es_query_exec`, `query_analysis`, multiple iterations.
- **Combined**: Both TC1 and TC2 play sequentially on the same graph, each with a distinct color (e.g., green vs orange), so you can visually compare the two flows.

Key behaviors:
- **Interleaved sequential playback**: TC1 steps play first (green), then TC2 steps play (orange). Both remain visible on the graph.
- **Per-test-case coloring**: Each test case uses its own color for node/edge highlights, overriding the default action-based blue.
- **Checkbox UI**: Checkboxes let users toggle test cases on/off. Checking multiple = combined view.
- **Activity log labels**: Each log entry shows which test case it belongs to with a colored tag.
- **Backward compatible**: Existing examples without `test_cases` work unchanged.

---

## Files to Modify

| # | File | Change |
|---|------|--------|
| 1 | `src/types/index.ts` | Add `TestCase`, `NodeActivation` interfaces; update `ParsedGraph`, `LogEntry`, `SandboxState`, `SandboxAction` |
| 2 | `src/parser/schema-validator.ts` | Allow `test_cases` as alternative to `steps`; validate test case structure |
| 3 | `src/parser/yaml-parser.ts` | Parse `test_cases` field; populate `ParsedGraph.test_cases` |
| 4 | `src/engine/animation-engine.ts` | Add `resolveStepsForTestCases()` that tags each batch with test case id/color |
| 5 | `src/context/SandboxContext.tsx` | Update reducer, `computeStateAtStep`, `generateLogEntries` to support test case selection; replace `EXAMPLE_ORCHESTRATOR_V2` YAML |
| 6 | `src/components/nodes/CustomNode.tsx` | Accept `NodeActivation` (with optional color override); render inline styles for custom colors |
| 7 | `src/components/nodes/CustomEdge.tsx` | Accept optional `color` in data; use it for stroke/glow/label when active |
| 8 | `src/components/GraphPanel.tsx` | Pass `NodeActivation` to nodes; pass color to edges from `activeNodes` |
| 9 | `src/components/TestCaseSelector.tsx` | **NEW** — Checkbox UI for test case selection |
| 10 | `src/components/ExampleSelector.tsx` | Render `TestCaseSelector` below example buttons |
| 11 | `src/components/ActivityLog.tsx` | Show test case name/color tag on each log entry |
| 12 | `src/components/TimelineControls.tsx` | Use `getResolvedSteps()` helper instead of direct `resolveSteps(graph.steps)` |

---

## Implementation Details

### 1. Types (`src/types/index.ts`)

```typescript
// NEW
export interface TestCase {
  id: string;
  name: string;
  description?: string;
  color?: string; // hex color override
  steps: Step[];
}

// NEW — replaces the simple string value in activeNodes
export interface NodeActivation {
  action: string;
  testCaseId?: string;
  color?: string; // hex color override from test case
}

// UPDATED
export interface ParsedGraph {
  graph: GraphDefinition;
  initial_state: Record<string, unknown>;
  steps: Step[];           // legacy, still populated for backward compat
  test_cases?: TestCase[]; // NEW
  layout?: LayoutConfig;
}

// UPDATED — add test case tracking
export interface LogEntry {
  stepIndex: number;
  node: string;
  action: string;
  parallelGroup?: string;
  stateDelta?: StateDelta;
  testCaseId?: string;    // NEW
  testCaseColor?: string; // NEW
  testCaseName?: string;  // NEW
}

// UPDATED
export interface SandboxState {
  // ... existing fields ...
  activeNodes: Map<string, NodeActivation>; // CHANGED from Map<string, string>
  selectedTestCases: string[];   // NEW — test case IDs checked; empty = all
  availableTestCases: TestCase[]; // NEW — from current graph
}

// UPDATED — add action
export type SandboxAction =
  | ... existing ...
  | { type: "SELECT_TEST_CASES"; payload: string[] };
```

### 2. Schema Validator (`src/parser/schema-validator.ts`)

- Change the `steps` validation: if `test_cases` exists, `steps` is NOT required (and vice versa).
- Validate each `test_cases[i]` has: `id` (unique string), `name` (string), optional `color` (string), `steps` (array of valid steps referencing known `nodeIds`).
- Reuse existing step validation logic via an extracted helper `validateSteps(steps, nodeIds, prefix)`.

### 3. YAML Parser (`src/parser/yaml-parser.ts`)

- If `data.test_cases` exists and is an array, parse each into a `TestCase`.
- Set `result.steps` to the flattened concatenation of all test case steps (backward compat).
- Set `result.test_cases` to the parsed array.
- If no `test_cases`, parse `data.steps` as before.

### 4. Animation Engine (`src/engine/animation-engine.ts`)

Add a new exported function:

```typescript
export interface ResolvedStepBatch {
  index: number;
  steps: Step[];
  testCaseId?: string;
  testCaseColor?: string;
  testCaseName?: string;
}

export function resolveStepsForTestCases(
  graph: ParsedGraph,
  selectedTestCaseIds: string[]
): ResolvedStepBatch[] {
  // If no test_cases, delegate to existing resolveSteps
  // Otherwise, filter to selected test cases (empty = all),
  // resolve each test case's steps independently,
  // concatenate batches sequentially (TC1 batches, then TC2 batches),
  // re-index from 0
}
```

Existing `resolveSteps()` stays unchanged.

### 5. Context (`src/context/SandboxContext.tsx`)

**State changes:**
- `initialState` gets `selectedTestCases: []` and `availableTestCases: []`.
- `activeNodes` type changes from `Map<string, string>` to `Map<string, NodeActivation>`.

**`generateLogEntries`** — accepts `selectedTestCases` param, uses `resolveStepsForTestCases` and tags each entry with `testCaseId`, `testCaseColor`, `testCaseName`.

**`computeStateAtStep`** — accepts `selectedTestCases` param, uses `resolveStepsForTestCases`. When setting `active.set(step.node, ...)`, stores `NodeActivation` with `{ action, testCaseId, color }`.

**Reducer changes:**
- `SET_GRAPH`: extract `availableTestCases` from parsed graph, reset `selectedTestCases`, regenerate log entries.
- `SELECT_TEST_CASES`: new action — sets `selectedTestCases`, resets playback to start, regenerates log entries.
- `STEP_FORWARD`, `STEP_BACK`, `GO_TO_STEP`: pass `selectedTestCases` to `computeStateAtStep` and use `resolveStepsForTestCases` for bounds checking.

**Helper function** `getResolvedSteps(state)` exported for use by `TimelineControls`:
```typescript
export function getResolvedSteps(state: SandboxState): ResolvedStepBatch[] {
  if (!state.graph) return [];
  return resolveStepsForTestCases(state.graph, state.selectedTestCases);
}
```

**YAML content** — replace `EXAMPLE_ORCHESTRATOR_V2` with test-case-based version:

```yaml
graph:
  nodes: [start, question, orchestrator, sg1, sg2, explain_metadata,
          es_query_gen, es_query_exec, query_analysis, join, final_response, end]
  edges: [same hub-and-spoke as current]

initial_state:
  intent: null
  question: null
  goals_pending: 0
  goals_complete: 0
  iteration: 0

test_cases:
  - id: tc1
    name: "Simple Help Desk"
    description: "User asks 'what's shipment'"
    color: "#5ce0b8"  # green
    steps:
      # start → question → orchestrator → sg1 → join → final_response → end
      # (7 steps, simple linear path)

  - id: tc2
    name: "Complex ES Query"
    description: "User asks 'show me one shipment from China'"
    color: "#f97316"  # orange
    steps:
      # start → question → orchestrator → [explain_metadata, es_query_gen, es_query_exec] (parallel)
      # → join → orchestrator → query_analysis → join → final_response → end
      # (multi-iteration with parallel fanout)
```

### 6. CustomNode (`src/components/nodes/CustomNode.tsx`)

- Change `data.action` to `data.activation` of type `NodeActivation | undefined`.
- If `activation.color` exists, use **inline styles** (Tailwind can't do dynamic hex colors):
  ```typescript
  style={{ borderColor: `${color}99`, backgroundColor: `${color}26`, color }}
  ```
- If no custom color, use existing `actionStyles` lookup.

### 7. CustomEdge (`src/components/nodes/CustomEdge.tsx`)

- Read `d?.color as string | undefined` from data.
- Replace all hardcoded `"#6c9fff"` with `customColor || "#6c9fff"`.
- For label styling when active + custom color, use inline styles.

### 8. GraphPanel (`src/components/GraphPanel.tsx`)

- In `displayNodes`: pass `activation: activeNodes.get(node.id)` instead of `action: activeNodes.get(node.id)`.
- In `displayEdges`: look up `activeNodes.get(edge.target)?.color` and pass as `data.color`. Use for `markerEnd` color too.

### 9. TestCaseSelector (`src/components/TestCaseSelector.tsx`) — NEW

A row of checkboxes rendered below the example selector (or in a dropdown). Each shows:
- A colored checkbox/dot matching the test case color
- The test case name
- Tooltip with description

When no test cases exist for the current example, this component returns `null`.

Toggling behavior:
- Check one = solo view of that test case
- Check multiple = combined view (sequential playback)
- Uncheck all = same as check all (show combined)

### 10. ExampleSelector (`src/components/ExampleSelector.tsx`)

- Import and render `<TestCaseSelector />` after the existing button row (as a sibling div, not nested).

### 11. ActivityLog (`src/components/ActivityLog.tsx`)

- Read `testCaseName` and `testCaseColor` from `LogEntry`.
- When present, show a small colored tag before the node name: `[TC1]` in the test case's color.
- Update `actionColors` usage: if `testCaseColor` exists, use it instead of action-based color for the node name text.

### 12. TimelineControls (`src/components/TimelineControls.tsx`)

- Import `getResolvedSteps` from context (or `resolveStepsForTestCases` from engine).
- Replace `resolveSteps(state.graph.steps).length` with `getResolvedSteps(state).length` for correct total step count.

---

## Implementation Order

1. **Types** — foundation for everything else
2. **Schema validator** — allow `test_cases` in YAML
3. **YAML parser** — parse `test_cases` into `ParsedGraph`
4. **Animation engine** — `resolveStepsForTestCases()`
5. **Context** — reducer, state, helper functions, YAML content
6. **CustomNode + CustomEdge** — dynamic color rendering
7. **GraphPanel** — pass activation data through
8. **TestCaseSelector** — new UI component
9. **ExampleSelector** — integrate TestCaseSelector
10. **ActivityLog + TimelineControls** — label updates

---

## Verification

1. **Type check**: `npx tsc --noEmit` passes
2. **Existing examples**: Load `http-flow`, `parallel-svc`, `validation-loop`, `orchestrator` — all work unchanged (no `test_cases` field, fallback to `steps`)
3. **Orchestrator-v2 TC1 only**: Check TC1 checkbox → play → see green path: start → question → orchestrator → sg1 → join → final_response → end
4. **Orchestrator-v2 TC2 only**: Check TC2 checkbox → play → see orange path with multi-iteration fan-out
5. **Combined view**: Check both → play → TC1 green steps play first, then TC2 orange steps overlay. Both colors visible on graph. Activity log shows `[Simple Help Desk]` and `[Complex ES Query]` tags with respective colors
6. **Step counter**: Shows correct total (TC1 steps + TC2 steps in combined, or just selected TC's steps in solo)
7. **Timeline scrubbing**: Step back/forward, click on activity log entries, reset all work correctly
