import { useEffect } from "react";
import type { Dispatch } from "react";
import type { SandboxAction, SandboxState } from "../types";
import { resolveSteps } from "../engine/animation-engine";

export function useKeyboardShortcuts(
  state: SandboxState,
  dispatch: Dispatch<SandboxAction>
) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Don't capture when typing in textarea/input
      if (
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement
      ) {
        return;
      }

      if (!state.graph) return;

      const totalSteps = resolveSteps(state.graph.steps).length;
      const atEnd = state.currentStepIndex >= totalSteps - 1;

      switch (e.key) {
        case "ArrowRight":
        case "l":
          e.preventDefault();
          if (!atEnd) dispatch({ type: "STEP_FORWARD" });
          break;
        case "ArrowLeft":
        case "h":
          e.preventDefault();
          if (state.currentStepIndex >= 0) dispatch({ type: "STEP_BACK" });
          break;
        case " ":
          e.preventDefault();
          if (state.playbackStatus === "playing") {
            dispatch({ type: "PAUSE" });
          } else {
            if (atEnd) dispatch({ type: "GO_TO_STEP", payload: -1 });
            dispatch({ type: "PLAY" });
          }
          break;
        case "Home":
        case "0":
          e.preventDefault();
          dispatch({ type: "GO_TO_STEP", payload: -1 });
          break;
        case "End":
        case "$":
          e.preventDefault();
          dispatch({ type: "GO_TO_STEP", payload: totalSteps - 1 });
          break;
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [state.graph, state.currentStepIndex, state.playbackStatus, dispatch]);
}
