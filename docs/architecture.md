# Architecture

## Screen Layout

```
+---------------------------------------------------------------+
|  header  (title, version, keyboard shortcuts, status)         |
+-------------------------------------------+-------------------+
|                                           |  Activity Log     |
|                                           |  (scrollable)     |
|          Graph Panel                      |                   |
|          (React Flow)                     |                   |
|                                           +-------------------+
|                                           |  State Inspector  |
|                                           |  (JSON tree)      |
|                                           +-------------------+
|                                           |  Timeline Controls|
+-------------------------------------------+-------------------+
|  YAML Editor  (collapsible bottom panel)                      |
+---------------------------------------------------------------+
```

The right sidebar is a fixed-width (w-80) column containing three stacked panels:
- **Activity Log**: Full scrollable transcript of node events per step
- **State Inspector**: Live JSON state viewer with change highlighting
- **Timeline Controls**: Play/pause/step/scrub controls

## Module Breakdown

```
src/
├── main.tsx                 # App entry point
├── App.tsx                  # Root layout, panel arrangement
├── index.css                # Tailwind imports, global styles
├── parser/
│   ├── yaml-parser.ts       # Parse YAML string → internal format (incl. layout config)
│   └── schema-validator.ts  # Validate parsed data against schema
├── engine/
│   ├── layout-engine.ts     # Sugiyama-style layered graph layout
│   ├── animation-engine.ts  # Step sequencing, parallel groups
│   └── state-manager.ts     # Apply state deltas, track history
├── components/
│   ├── GraphPanel.tsx        # React Flow graph wrapper (uses layout engine)
│   ├── ActivityLog.tsx       # Scrollable event log panel
│   ├── StateInspector.tsx    # JSON state viewer (react-json-view-lite)
│   ├── TimelineControls.tsx  # Play/pause/step/scrub controls
│   ├── YamlEditor.tsx        # YAML input editor panel
│   └── nodes/
│       ├── CustomNode.tsx    # Animated node with dynamic handle positions
│       └── CustomEdge.tsx    # Orthogonal/bezier edge routing
├── context/
│   └── SandboxContext.tsx    # React context + useReducer for global state
├── hooks/
│   └── useKeyboardShortcuts.ts  # Keyboard navigation
└── types/
    └── index.ts             # TypeScript type definitions
```

## Layout Engine

The layout engine (`src/engine/layout-engine.ts`) implements a Sugiyama-style layered graph layout:

1. **Cycle Breaking** — DFS detects back-edges and temporarily reverses them
2. **Layer Assignment** — Longest-path algorithm assigns each node to a layer
3. **Crossing Minimization** — Barycenter heuristic reorders nodes within layers (4-6 passes)
4. **Coordinate Assignment** — Positions nodes with configurable spacing, supports LR and TB directions

The engine accepts a `LayoutConfig` for customization:
- `direction`: `LR` (left-to-right) or `TB` (top-to-bottom, default)
- `node_spacing`: Pixels between nodes in the same layer (default: 60)
- `layer_spacing`: Pixels between layers (default: 200)
- `edge_style`: `step` (orthogonal, default) or `bezier`

## ActivityLog Component

The ActivityLog (`src/components/ActivityLog.tsx`) is a sidebar panel showing a full scrollable log of node events:

- Each entry displays step number, node name, action, and state delta
- Steps are color-coded by action (activate=blue, highlight=yellow, error=red, deactivate=dim)
- Parallel steps are grouped with a `|` prefix
- Current step is highlighted, auto-scrolls during playback
- Clicking any entry dispatches `GO_TO_STEP` to jump to that step

## Component Tree

```
<App>
  <SandboxProvider>
    <header>  (title, toolbar)
    <main>
      <GraphPanel />
      <aside>
        <ActivityLog />
        <StateInspector />
        <TimelineControls />
      </aside>
    </main>
    <YamlEditor />  (collapsible bottom panel)
  </SandboxProvider>
</App>
```

## Data Flow

```
┌─────────────┐     ┌──────────────┐     ┌───────────────────┐
│  YAML Text  │────>│  yaml-parser │────>│ schema-validator  │
│  (editor)   │     │  (parse)     │     │ (validate)        │
└─────────────┘     └──────────────┘     └────────┬──────────┘
                                                   │
                                          Valid ParsedGraph
                                          (incl. LayoutConfig)
                                                   │
                                                   v
                                         ┌──────────────────┐
                                         │ SandboxContext    │
                                         │ (useReducer)     │
                                         │                  │
                                         │ - graph          │
                                         │ - currentStep    │
                                         │ - stateHistory   │
                                         │ - logEntries     │
                                         │ - playbackStatus │
                                         └───────┬──────────┘
                                                  │
                              ┌──────────┬────────┼──────────┐
                              │          │        │          │
                              v          v        v          v
                    ┌──────────┐  ┌──────────┐  ┌───────┐  ┌──────────┐
                    │  Graph   │  │ Activity │  │ State │  │ Timeline │
                    │  Panel   │  │ Log      │  │ Insp. │  │ Controls │
                    └──────────┘  └──────────┘  └───────┘  └──────────┘
```

## State Management

React Context + useReducer. No external state library.

### Reducer Actions

| Action | Payload | Effect |
|--------|---------|--------|
| `SET_GRAPH` | `ParsedGraph` | Load a new graph, generate log entries |
| `STEP_FORWARD` | -- | Advance to next step, apply state delta |
| `STEP_BACK` | -- | Revert to previous state from history |
| `GO_TO_STEP` | `number` | Jump to a specific step index |
| `PLAY` | -- | Start auto-advancing steps |
| `PAUSE` | -- | Stop auto-advancing |
| `SET_SPEED` | `number` | Change playback speed (ms per step) |
| `SET_YAML_ERROR` | `string \| null` | Show/clear YAML validation error |

### State Shape

```typescript
interface SandboxState {
  graph: ParsedGraph | null;
  currentStepIndex: number;
  stateHistory: Record<string, unknown>[];
  activeNodes: Map<string, string>;
  activeEdges: Set<string>;
  changedKeys: Set<string>;
  logEntries: LogEntry[];
  playbackStatus: PlaybackStatus;
  playbackSpeed: number;
  yamlError: string | null;
  yamlText: string;
}
```
