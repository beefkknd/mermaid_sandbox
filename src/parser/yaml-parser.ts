import { parse } from "yaml";
import type { ParsedGraph, LayoutConfig } from "../types";
import { validateSchema } from "./schema-validator";

export type ParseResult =
  | { ok: true; data: ParsedGraph }
  | { ok: false; error: string };

export function parseYaml(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = parse(text);
  } catch (e) {
    return { ok: false, error: `YAML syntax error: ${(e as Error).message}` };
  }

  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "YAML must be an object with graph, initial_state, and steps" };
  }

  const validationError = validateSchema(raw as Record<string, unknown>);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const data = raw as Record<string, unknown>;
  const result: ParsedGraph = {
    graph: data.graph as ParsedGraph["graph"],
    initial_state: data.initial_state as Record<string, unknown>,
    steps: data.steps as ParsedGraph["steps"],
  };

  // Parse optional layout config
  if (data.layout && typeof data.layout === "object") {
    const layoutRaw = data.layout as Record<string, unknown>;
    const layout: LayoutConfig = {};

    if (layoutRaw.direction === "LR" || layoutRaw.direction === "TB" || layoutRaw.direction === "RL" || layoutRaw.direction === "BT") {
      layout.direction = layoutRaw.direction;
    }
    if (typeof layoutRaw.node_spacing === "number") {
      layout.node_spacing = layoutRaw.node_spacing;
    }
    if (typeof layoutRaw.layer_spacing === "number") {
      layout.layer_spacing = layoutRaw.layer_spacing;
    }
    if (layoutRaw.edge_style === "step" || layoutRaw.edge_style === "bezier") {
      layout.edge_style = layoutRaw.edge_style;
    }

    result.layout = layout;
  }

  return { ok: true, data: result };
}
