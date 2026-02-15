# YAML Schema Specification

This document defines the YAML schema used by Mermaid Sandbox to describe animated graph visualizations.

## Top-Level Structure

```yaml
graph:          # Graph definition (nodes and edges)
initial_state:  # Starting state object
steps:          # Ordered list of animation steps
layout:         # Optional layout configuration
```

---

## `graph`

Defines the visual graph structure.

### `graph.nodes`

An array of node definitions.

| Field   | Type     | Required | Description |
|---------|----------|----------|-------------|
| `id`    | `string` | Yes      | Unique identifier for the node |
| `label` | `string` | Yes      | Display text shown on the node |
| `type`  | `string` | No       | Node type: `input`, `output`, or `default` (default: `default`) |

```yaml
graph:
  nodes:
    - id: start
      label: "Start"
      type: input
    - id: process
      label: "Process"
    - id: end
      label: "Done"
      type: output
```

### `graph.edges`

An array of edge (connection) definitions.

| Field       | Type     | Required | Description |
|-------------|----------|----------|-------------|
| `from`      | `string` | Yes      | Source node `id` |
| `to`        | `string` | Yes      | Target node `id` |
| `label`     | `string` | No       | Text displayed on the edge |
| `condition` | `string` | No       | Condition text (for branching edges) |

```yaml
graph:
  edges:
    - from: start
      to: process
      label: "begin"
    - from: process
      to: end
      label: "complete"
    - from: process
      to: start
      label: "retry"
      condition: "error == true"
```

---

## `initial_state`

An arbitrary YAML/JSON object representing the starting state. This state is displayed in the state inspector and evolves as steps execute.

```yaml
initial_state:
  user: null
  status: idle
  items: []
  count: 0
```

Any valid YAML structure is allowed — nested objects, arrays, strings, numbers, booleans, and null.

---

## `steps`

An ordered array of animation steps. Each step activates a node and optionally modifies the state.

### Step Fields

| Field            | Type     | Required | Description |
|------------------|----------|----------|-------------|
| `node`           | `string` | Yes      | The `id` of the node to activate |
| `action`         | `string` | No       | Animation action: `activate` (default), `deactivate`, `highlight`, `error` |
| `parallel_group` | `string` | No       | Group name — steps in the same group execute simultaneously |
| `state_delta`    | `object` | No       | State mutations to apply at this step |

### `state_delta`

Describes changes to the state object. Supports three operations:

| Operation | Type     | Description |
|-----------|----------|-------------|
| `add`     | `object` | Add new keys to the state |
| `update`  | `object` | Update existing keys (or add if missing) |
| `remove`  | `array`  | Remove keys from the state (list of key names) |

```yaml
steps:
  - node: process
    action: activate
    state_delta:
      add:
        request_id: "abc-123"
      update:
        status: processing
        count: 1
      remove:
        - temp_data
```

---

## `layout`

Optional configuration for the graph layout engine.

| Field           | Type     | Default  | Description |
|-----------------|----------|----------|-------------|
| `direction`     | `string` | `TB`     | Layout direction: `LR` (left-to-right) or `TB` (top-to-bottom) |
| `node_spacing`  | `number` | `60`     | Pixels between nodes in the same layer |
| `layer_spacing` | `number` | `200`    | Pixels between layers |
| `edge_style`    | `string` | `step`   | Edge rendering style: `step` (orthogonal) or `bezier` |

```yaml
layout:
  direction: LR
  node_spacing: 60
  layer_spacing: 200
  edge_style: step
```

---

## Complete Examples

### Example 1: Linear Flow

A simple request-response pipeline.

```yaml
graph:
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
        data: [{ id: 1, name: "Alice" }]
        status: responding

  - node: response
    action: activate
    state_delta:
      update:
        status: done
```

### Example 2: Parallel Execution

Two services queried in parallel, then results merged.

```yaml
graph:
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
    action: activate
    state_delta:
      update:
        merged: { user: "Alice", total: 42.00 }

  - node: respond
    action: activate
    state_delta:
      update:
        status: complete
```

### Example 3: Clarification Loop

A flow with a conditional retry/clarification cycle.

```yaml
graph:
  nodes:
    - id: input
      label: User Input
      type: input
    - id: validate
      label: Validate
    - id: clarify
      label: Ask Clarification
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
      condition: "valid == true"
    - from: validate
      to: clarify
      condition: "valid == false"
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
    state_delta:
      update:
        input_text: ""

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
```
