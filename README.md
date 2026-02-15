# Mermaid Sandbox

**An interactive, animated graph visualization tool powered by YAML definitions.**

> Because static diagrams don't tell the whole story.

## Why?

Static flowcharts and architecture diagrams are great for documentation, but they can't show **how data flows through a system over time**. Mermaid Sandbox lets you define graphs and step-by-step animations in YAML, then watch your diagram come alive — nodes light up, edges animate, and state evolves in real time.

## Features

- **YAML-driven graphs** — Define nodes, edges, and animation steps in a simple YAML schema
- **Step-by-step animation** — Walk through each step with a timeline control
- **Live state inspector** — Watch the state object evolve as steps execute
- **Parallel execution** — Model concurrent operations with parallel step groups
- **Interactive graph** — Pan, zoom, drag nodes, powered by React Flow
- **Responsive layout** — Side-by-side graph and state panels

### Layout

```
┌──────────────────────────────────────────────────────┐
│  Mermaid Sandbox                        [▶ Play] [⏭] │
├────────────────────────────┬─────────────────────────┤
│                            │  State Inspector        │
│                            │  ┌───────────────────┐  │
│     ┌───────┐              │  │ { user: "alice",  │  │
│     │ Start ├──▶┌───────┐  │  │   status: "ok",   │  │
│     └───────┘   │Process│  │  │   step: 3 }       │  │
│                 └──┬────┘  │  └───────────────────┘  │
│                    ▼       │                         │
│              ┌─────────┐   │  Timeline               │
│              │   End   │   │  ●───●───●───○───○      │
│              └─────────┘   │  Step 3 of 5            │
│                            │                         │
├────────────────────────────┴─────────────────────────┤
│  YAML Editor (collapsible)                           │
└──────────────────────────────────────────────────────┘
```

## Quick Start

### YAML Schema Example

```yaml
graph:
  nodes:
    - id: start
      label: Start
      type: input
    - id: process
      label: Process Data
      type: default
    - id: end
      label: Done
      type: output

  edges:
    - from: start
      to: process
      label: "begin"
    - from: process
      to: end
      label: "complete"

initial_state:
  status: idle
  count: 0

steps:
  - node: start
    action: activate
    state_delta:
      update:
        status: started

  - node: process
    action: activate
    state_delta:
      update:
        status: processing
        count: 1

  - node: end
    action: activate
    state_delta:
      update:
        status: done
```

## Architecture

```
YAML Input → Parser → Animation Engine → React UI
                          │
                    State Manager
                     (useReducer)
```

### Modules

| Module | Responsibility |
|--------|---------------|
| `yaml-parser` | Parse and validate YAML against schema |
| `animation-engine` | Step sequencing, parallel group handling |
| `state-manager` | Apply state deltas, track history |
| `graph-renderer` | React Flow graph with animated nodes/edges |
| `state-inspector` | Real-time JSON state viewer |
| `timeline-controls` | Play/pause/step navigation |

## Getting Started

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Lint
npm run lint
```

## Tech Stack

- **React 18** + TypeScript
- **React Flow** (`@xyflow/react`) — graph rendering
- **Framer Motion** — node/edge animations
- **YAML** (`yaml`) — schema parsing
- **Tailwind CSS v4** — styling
- **Vite** — build tooling

## Roadmap

### Phase 1: Core Scaffold
- Project setup, config, documentation
- Basic YAML parser and schema validation

### Phase 2: Graph & Animation
- React Flow integration with custom nodes
- Animation engine with step sequencing
- Timeline controls (play/pause/step)

### Phase 3: State & Interactivity
- State inspector panel with live updates
- Parallel step group execution
- Edge animation and conditional highlighting

### Phase 4: Polish & Extensibility
- Mermaid syntax import
- Export to PNG/SVG
- Shareable YAML links
- Responsive mobile layout

## License

MIT
