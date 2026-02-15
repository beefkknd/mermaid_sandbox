import { useState } from "react";
import { useSandboxState } from "../context/SandboxContext";
import { resolveSteps } from "../engine/animation-engine";

function formatValue(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value === "string") return `"${value}"`;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function StateInspector() {
  const { stateHistory, graph, currentStepIndex, changedKeys } = useSandboxState();
  const [collapsed, setCollapsed] = useState(false);

  if (!graph) return null;

  const currentState = stateHistory[stateHistory.length - 1] ?? {};
  const resolved = resolveSteps(graph.steps);
  const currentBatch = currentStepIndex >= 0 ? resolved[currentStepIndex] : null;
  const activeNodeIds = currentBatch?.steps.map((s) => s.node) ?? [];

  const keys = Object.keys(currentState);

  return (
    <div className="glass p-2 max-w-[280px]" style={{ maxHeight: collapsed ? "32px" : "260px" }}>
      <div
        className="flex items-center justify-between mb-1 cursor-pointer"
        onClick={() => setCollapsed(!collapsed)}
      >
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-terminal-muted uppercase tracking-wider font-medium">
            State
          </span>
          <span className="text-[9px] text-terminal-dim">{keys.length} keys</span>
        </div>
        <svg
          width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          className={`text-terminal-dim transition-transform ${collapsed ? "rotate-180" : ""}`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>

      {!collapsed && (
        <div className="overflow-auto" style={{ maxHeight: "220px" }}>
          {activeNodeIds.length > 0 && (
            <div className="flex items-center gap-1 mb-1 px-1">
              <span className="text-[9px] text-terminal-dim">node:</span>
              {activeNodeIds.map((id, i) => (
                <span key={id} className="text-[9px] text-terminal-blue">
                  {id}{i < activeNodeIds.length - 1 ? "," : ""}
                </span>
              ))}
            </div>
          )}

          <div className="text-[10px] font-mono space-y-px px-1">
            {Object.entries(currentState).map(([key, value]) => {
              const isChanged = changedKeys.has(key);
              return (
                <div
                  key={key}
                  className={`flex items-start gap-1 rounded px-1 ${
                    isChanged ? "bg-terminal-green/10" : ""
                  }`}
                >
                  <span className={`shrink-0 ${isChanged ? "text-terminal-green font-medium" : "text-terminal-cyan"}`}>
                    {key}
                  </span>
                  <span className="text-terminal-dim">:</span>
                  <span className={`truncate ${
                    value === null ? "text-terminal-muted" :
                    typeof value === "string" ? "text-terminal-green" :
                    typeof value === "number" ? "text-terminal-cyan" :
                    typeof value === "boolean" ? "text-terminal-yellow" :
                    "text-terminal-text"
                  }`} title={formatValue(value)}>
                    {formatValue(value)}
                  </span>
                  {isChanged && <span className="text-terminal-green text-[8px] shrink-0">*</span>}
                </div>
              );
            })}
          </div>

          {changedKeys.size > 0 && (
            <div className="mt-1 pt-1 border-t border-white/5 px-1">
              <span className="text-[9px] text-terminal-dim">delta: </span>
              <span className="text-[9px] text-terminal-green">{[...changedKeys].join(", ")}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
