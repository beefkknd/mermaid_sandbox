import type { Step } from "../types";

export interface ResolvedStep {
  index: number;
  steps: Step[];
}

/**
 * Groups steps into resolved batches. Steps with the same parallel_group
 * are batched together. Steps without a parallel_group are their own batch.
 */
export function resolveSteps(steps: Step[]): ResolvedStep[] {
  const resolved: ResolvedStep[] = [];
  let i = 0;

  while (i < steps.length) {
    const step = steps[i];
    if (step.parallel_group) {
      const group: Step[] = [step];
      let j = i + 1;
      while (j < steps.length && steps[j].parallel_group === step.parallel_group) {
        group.push(steps[j]);
        j++;
      }
      resolved.push({ index: resolved.length, steps: group });
      i = j;
    } else {
      resolved.push({ index: resolved.length, steps: [step] });
      i++;
    }
  }

  return resolved;
}
