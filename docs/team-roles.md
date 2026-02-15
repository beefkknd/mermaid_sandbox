# Team Roles

Development roles needed for the Mermaid Sandbox project and the skills each requires.

---

## Frontend / React Developer

**Focus:** Building the interactive UI components.

**Responsibilities:**
- React Flow integration with custom node and edge components
- Tailwind CSS styling and responsive layout
- Framer Motion animations for node activation, edge traversal
- Timeline control UI (play, pause, step forward/back)
- YAML editor panel integration

**Skills:**
- React 18+ (hooks, context, useReducer)
- TypeScript
- `@xyflow/react` custom nodes, handles, and layout
- Framer Motion animation variants and transitions
- Tailwind CSS v4

---

## Data / Schema Designer

**Focus:** Defining and enforcing the YAML schema, building the parsing and state engine.

**Responsibilities:**
- YAML schema design and documentation
- Schema validation logic (error messages, type checking)
- State delta application engine (add/update/remove operations)
- State history tracking for timeline scrubbing
- Step sequencing and parallel group resolution

**Skills:**
- YAML parsing (`yaml` library)
- JSON Schema or custom validation patterns
- State machine / reducer design
- Diff and merge algorithms

---

## UX / Interaction Designer

**Focus:** Ensuring the tool is intuitive and visually polished.

**Responsibilities:**
- Timeline control design and interaction patterns
- Graph auto-layout tuning (dagre, elk, or custom)
- Color palette and node type visual differentiation
- Responsive layout for different screen sizes
- Animation timing and easing decisions

**Skills:**
- UI/UX design principles
- Graph layout algorithms
- CSS animation and transition design
- Accessibility best practices

---

## DevOps

**Focus:** Build tooling, deployment, and CI.

**Responsibilities:**
- Vite build configuration and optimization
- GitHub Pages (or similar) deployment setup
- CI pipeline (lint, type-check, build)
- Bundle size monitoring

**Skills:**
- Vite configuration
- GitHub Actions
- Static site deployment
- TypeScript build tooling

---

## Future: Mermaid Parser Developer

**Focus:** Importing existing Mermaid diagrams into the sandbox format.

**Responsibilities:**
- Parse Mermaid flowchart syntax into internal node/edge format
- Parse Mermaid class diagram syntax
- Handle Mermaid styling directives
- Map Mermaid node shapes to sandbox node types

**Skills:**
- Mermaid.js internals or syntax specification
- Parser/lexer design (PEG.js, nearley, or hand-rolled)
- AST transformation
