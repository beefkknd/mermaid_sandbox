import { useEffect, useRef } from "react";
import { useSandboxState, useSandboxDispatch } from "../context/SandboxContext";
import { resolveSteps } from "../engine/animation-engine";

export function TimelineControls() {
  const state = useSandboxState();
  const dispatch = useSandboxDispatch();
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const totalSteps = state.graph ? resolveSteps(state.graph.steps).length : 0;
  const currentStep = state.currentStepIndex;
  const isPlaying = state.playbackStatus === "playing";
  const atEnd = currentStep >= totalSteps - 1;

  useEffect(() => {
    if (isPlaying && !atEnd) {
      timerRef.current = setInterval(() => {
        dispatch({ type: "STEP_FORWARD" });
      }, state.playbackSpeed);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, atEnd, state.playbackSpeed, dispatch]);

  useEffect(() => {
    if (atEnd && isPlaying) {
      dispatch({ type: "PAUSE" });
    }
  }, [atEnd, isPlaying, dispatch]);

  if (!state.graph) return null;

  const handlePlayPause = () => {
    if (isPlaying) {
      dispatch({ type: "PAUSE" });
    } else {
      if (atEnd) {
        dispatch({ type: "GO_TO_STEP", payload: -1 });
      }
      dispatch({ type: "PLAY" });
    }
  };

  const speeds = [
    { label: "0.5x", value: 2000 },
    { label: "1x", value: 1000 },
    { label: "2x", value: 500 },
    { label: "4x", value: 250 },
  ];
  const currentSpeedIdx = speeds.findIndex(s => s.value === state.playbackSpeed);
  const cycleSpeed = () => {
    const next = (currentSpeedIdx + 1) % speeds.length;
    dispatch({ type: "SET_SPEED", payload: speeds[next].value });
  };

  const btnClass = "px-2 py-1 text-[11px] text-terminal-muted hover:text-terminal-text transition-colors rounded-lg hover:bg-white/5 disabled:opacity-20 disabled:cursor-not-allowed";

  return (
    <div className="glass px-3 py-2 flex items-center gap-1">
      {/* Reset to start */}
      <button
        onClick={() => dispatch({ type: "GO_TO_STEP", payload: -1 })}
        disabled={currentStep < 0}
        className={btnClass}
        title="Reset"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="5" y1="4" x2="5" y2="20" />
          <polyline points="13 6 5 12 13 18" />
        </svg>
      </button>

      {/* Step back */}
      <button
        onClick={() => dispatch({ type: "STEP_BACK" })}
        disabled={currentStep < 0}
        className={btnClass}
        title="Step back"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 6 9 12 15 18" />
        </svg>
      </button>

      {/* Play/Pause */}
      <button
        onClick={handlePlayPause}
        className={`px-3 py-1 rounded-full text-[11px] font-medium transition-colors ${
          isPlaying
            ? "bg-terminal-yellow/15 text-terminal-yellow"
            : "bg-terminal-blue/15 text-terminal-blue"
        }`}
        title={isPlaying ? "Pause" : "Play"}
      >
        {isPlaying ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="4" width="4" height="16" rx="1" />
            <rect x="14" y="4" width="4" height="16" rx="1" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="6,4 20,12 6,20" />
          </svg>
        )}
      </button>

      {/* Step forward */}
      <button
        onClick={() => dispatch({ type: "STEP_FORWARD" })}
        disabled={atEnd}
        className={btnClass}
        title="Step forward"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="9 6 15 12 9 18" />
        </svg>
      </button>

      {/* Jump to end */}
      <button
        onClick={() => dispatch({ type: "GO_TO_STEP", payload: totalSteps - 1 })}
        disabled={atEnd}
        className={btnClass}
        title="Jump to end"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="11 6 19 12 11 18" />
          <line x1="19" y1="4" x2="19" y2="20" />
        </svg>
      </button>

      {/* Divider */}
      <div className="w-px h-4 bg-terminal-border mx-1" />

      {/* Step counter */}
      <span className="text-[10px] text-terminal-muted font-mono tabular-nums min-w-[36px] text-center">
        {currentStep + 1}/{totalSteps}
      </span>

      {/* Speed */}
      <button
        onClick={cycleSpeed}
        className="text-[10px] text-terminal-dim hover:text-terminal-text px-1.5 py-0.5 rounded-lg hover:bg-white/5 transition-colors"
        title="Playback speed"
      >
        {speeds[currentSpeedIdx]?.label ?? "1x"}
      </button>
    </div>
  );
}
