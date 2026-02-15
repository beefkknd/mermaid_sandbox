import { useEffect } from "react";
import { SandboxProvider, useSandboxState, useSandboxDispatch, DEFAULT_YAML } from "./context/SandboxContext";
import { GraphPanel } from "./components/GraphPanel";
import { ActivityLog } from "./components/ActivityLog";
import { StateInspector } from "./components/StateInspector";
import { TimelineControls } from "./components/TimelineControls";
import { ExampleSelector } from "./components/ExampleSelector";
import { ThemeToggle } from "./components/ThemeToggle";
import { parseYaml } from "./parser/yaml-parser";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";

function AppContent() {
  const state = useSandboxState();
  const dispatch = useSandboxDispatch();

  useKeyboardShortcuts(state, dispatch);

  useEffect(() => {
    if (!state.graph) {
      const result = parseYaml(DEFAULT_YAML);
      if (result.ok) {
        dispatch({ type: "SET_GRAPH", payload: result.data, yamlText: DEFAULT_YAML });
      }
    }
  }, [state.graph, dispatch]);

  const themeClass = state.theme === "light" ? "theme-light" : state.theme === "none" ? "theme-none" : "";

  return (
    <div className={`h-screen w-screen relative overflow-hidden ${themeClass}`}
      style={{ background: state.theme === "none" ? "transparent" : undefined }}
    >
      {/* Full-screen graph canvas */}
      <div className="absolute inset-0">
        <GraphPanel />
      </div>

      {/* Floating overlays */}
      {/* Top-left: Example selector */}
      <div className="absolute top-3 left-3 z-10">
        <ExampleSelector />
      </div>

      {/* Top-right: Theme toggle */}
      <div className="absolute top-3 right-3 z-10">
        <ThemeToggle />
      </div>

      {/* Bottom-left: Activity log */}
      <div className="absolute bottom-16 left-3 z-10">
        <ActivityLog />
      </div>

      {/* Bottom-center: Play controls */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
        <TimelineControls />
      </div>

      {/* Bottom-right: State inspector */}
      <div className="absolute bottom-16 right-3 z-10">
        <StateInspector />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <SandboxProvider>
      <AppContent />
    </SandboxProvider>
  );
}
