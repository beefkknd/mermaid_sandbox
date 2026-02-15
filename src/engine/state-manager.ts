import type { StateDelta } from "../types";

export function applyStateDelta(
  currentState: Record<string, unknown>,
  delta: StateDelta | undefined
): Record<string, unknown> {
  if (!delta) return currentState;

  const next = { ...currentState };

  if (delta.add) {
    for (const [key, value] of Object.entries(delta.add)) {
      next[key] = value;
    }
  }

  if (delta.update) {
    for (const [key, value] of Object.entries(delta.update)) {
      next[key] = value;
    }
  }

  if (delta.remove) {
    for (const key of delta.remove) {
      delete next[key];
    }
  }

  return next;
}
