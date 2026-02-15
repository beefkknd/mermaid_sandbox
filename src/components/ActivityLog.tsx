import { useEffect, useRef, useState } from "react";
import { useSandboxState, useSandboxDispatch } from "../context/SandboxContext";
import type { LogEntry } from "../types";

const actionColors: Record<string, string> = {
  activate: "text-terminal-blue",
  highlight: "text-terminal-yellow",
  error: "text-terminal-red",
  deactivate: "text-terminal-dim",
};

function formatDelta(entry: LogEntry): string | null {
  if (!entry.stateDelta) return null;
  const parts: string[] = [];
  if (entry.stateDelta.update) {
    for (const [k, v] of Object.entries(entry.stateDelta.update)) {
      parts.push(`${k}=${JSON.stringify(v)}`);
    }
  }
  if (entry.stateDelta.add) {
    for (const [k, v] of Object.entries(entry.stateDelta.add)) {
      parts.push(`+${k}=${JSON.stringify(v)}`);
    }
  }
  if (entry.stateDelta.remove) {
    for (const k of entry.stateDelta.remove) {
      parts.push(`-${k}`);
    }
  }
  return parts.length > 0 ? parts.join(", ") : null;
}

export function ActivityLog() {
  const { logEntries, currentStepIndex } = useSandboxState();
  const dispatch = useSandboxDispatch();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);

  // Group entries by stepIndex
  const grouped = new Map<number, LogEntry[]>();
  for (const entry of logEntries) {
    const list = grouped.get(entry.stepIndex) ?? [];
    list.push(entry);
    grouped.set(entry.stepIndex, list);
  }

  // Get last 5 step groups
  const allGroups = Array.from(grouped.entries());
  const recentGroups = allGroups.slice(-5);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [currentStepIndex]);

  if (logEntries.length === 0) return null;

  return (
    <div className="glass p-2 max-w-[260px]" style={{ maxHeight: collapsed ? "32px" : "220px" }}>
      <div
        className="flex items-center justify-between mb-1 cursor-pointer"
        onClick={() => setCollapsed(!collapsed)}
      >
        <span className="text-[10px] text-terminal-muted uppercase tracking-wider font-medium">
          Activity
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[9px] text-terminal-dim">{logEntries.length}</span>
          <svg
            width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            className={`text-terminal-dim transition-transform ${collapsed ? "rotate-180" : ""}`}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </div>

      {!collapsed && (
        <div ref={scrollRef} className="overflow-auto space-y-0.5" style={{ maxHeight: "180px" }}>
          {recentGroups.map(([stepIdx, entries]) => {
            const isCurrent = stepIdx === currentStepIndex;
            return (
              <div
                key={stepIdx}
                onClick={() => dispatch({ type: "GO_TO_STEP", payload: stepIdx })}
                className={`cursor-pointer rounded-lg px-2 py-1 transition-colors ${
                  isCurrent
                    ? "bg-terminal-blue/10 border-l-2 border-terminal-blue"
                    : "hover:bg-white/5 border-l-2 border-transparent"
                }`}
              >
                {entries.map((entry, i) => {
                  // Use test case color if available, otherwise use action color
                  const color = entry.testCaseColor
                    ? entry.testCaseColor
                    : actionColors[entry.action] ?? "text-terminal-text";
                  const delta = formatDelta(entry);
                  return (
                    <div key={i} className="flex items-baseline gap-1.5 leading-tight">
                      <span className="text-[9px] text-terminal-dim w-3 shrink-0 text-right">{stepIdx}</span>
                      {entry.testCaseName && (
                        <span
                          className="text-[8px] px-1 rounded shrink-0"
                          style={{
                            backgroundColor: `${entry.testCaseColor || color}26`,
                            color: entry.testCaseColor || color,
                          }}
                        >
                          {entry.testCaseName}
                        </span>
                      )}
                      <span className="text-[10px] font-medium truncate" style={{ color }}>
                        {entry.node}
                      </span>
                      <span className="text-[9px] text-terminal-muted">{entry.action}</span>
                      {delta && (
                        <span className="text-[8px] text-terminal-dim truncate max-w-[100px]" title={delta}>
                          {delta}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
