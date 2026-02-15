import type { Step, ParsedGraph, TestCase } from "../types";

export interface ResolvedStep {
  index: number;
  steps: Step[];
}

// Extended version with test case info
export interface ResolvedStepBatch extends ResolvedStep {
  testCaseId?: string;
  testCaseColor?: string;
  testCaseName?: string;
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

/**
 * Resolves steps for selected test cases. If no test cases are selected,
 * all test cases are included. Steps from different test cases are interleaved
 * for parallel playback (step N from each TC, then step N+1 from each TC, etc.).
 */
export function resolveStepsForTestCases(
  graph: ParsedGraph,
  selectedTestCaseIds: string[]
): ResolvedStepBatch[] {
  // If no test_cases defined, delegate to existing resolveSteps
  if (!graph.test_cases || graph.test_cases.length === 0) {
    const resolved = resolveSteps(graph.steps);
    return resolved.map((r) => ({ ...r }));
  }

  // Filter to selected test cases (empty = all)
  const testCasesToUse: TestCase[] =
    selectedTestCaseIds.length === 0
      ? graph.test_cases
      : graph.test_cases.filter((tc) => selectedTestCaseIds.includes(tc.id));

  // Single test case - return as-is (sequential)
  if (testCasesToUse.length === 1) {
    const resolved = resolveSteps(testCasesToUse[0].steps);
    return resolved.map((batch) => ({
      index: batch.index,
      steps: batch.steps,
      testCaseId: testCasesToUse[0].id,
      testCaseColor: testCasesToUse[0].color,
      testCaseName: testCasesToUse[0].name,
    }));
  }

  // Multiple test cases - interleave for parallel playback
  const resolvedPerTC = testCasesToUse.map((tc) => resolveSteps(tc.steps));
  const maxBatches = Math.max(...resolvedPerTC.map((r) => r.length));

  const interleaved: ResolvedStepBatch[] = [];
  let globalIndex = 0;

  // Interleave: batch 0 from all TCs, then batch 1 from all TCs, etc.
  for (let batchIdx = 0; batchIdx < maxBatches; batchIdx++) {
    for (let tcIdx = 0; tcIdx < testCasesToUse.length; tcIdx++) {
      const tc = testCasesToUse[tcIdx];
      const resolved = resolvedPerTC[tcIdx];

      if (batchIdx < resolved.length) {
        const batch = resolved[batchIdx];
        interleaved.push({
          index: globalIndex++,
          steps: batch.steps,
          testCaseId: tc.id,
          testCaseColor: tc.color,
          testCaseName: tc.name,
        });
      }
    }
  }

  return interleaved;
}
