import { useState, useCallback } from "react";
import { useSandboxState, useSandboxDispatch, EXAMPLES } from "../context/SandboxContext";
import { parseYaml } from "../parser/yaml-parser";
import { YamlEditor } from "./YamlEditor";
import { TestCaseSelector } from "./TestCaseSelector";

export function ExampleSelector() {
  const { yamlText } = useSandboxState();
  const dispatch = useSandboxDispatch();
  const [showEditor, setShowEditor] = useState(false);

  // Determine which example is currently selected
  const selectedKey = Object.entries(EXAMPLES).find(
    ([, yaml]) => yaml === yamlText
  )?.[0] ?? null;

  const handleSelect = useCallback((key: string) => {
    const yaml = EXAMPLES[key];
    if (yaml) {
      const result = parseYaml(yaml);
      if (result.ok) {
        dispatch({ type: "SET_GRAPH", payload: result.data, yamlText: yaml });
      }
    }
  }, [dispatch]);

  return (
    <>
      <div className="glass px-2 py-1.5 flex items-center gap-1.5">
        {Object.keys(EXAMPLES).map((key) => (
          <button
            key={key}
            onClick={() => handleSelect(key)}
            className={`text-[10px] px-2.5 py-1 rounded-full transition-all ${
              selectedKey === key
                ? "bg-terminal-blue/20 text-terminal-blue border border-terminal-blue/30"
                : "text-terminal-muted hover:text-terminal-text border border-transparent hover:border-terminal-border"
            }`}
          >
            {key}
          </button>
        ))}
        <button
          onClick={() => setShowEditor(!showEditor)}
          className="ml-1 text-terminal-muted hover:text-terminal-text p-1 rounded-lg hover:bg-white/5 transition-colors"
          title="Edit YAML"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {showEditor ? (
              <>
                <polyline points="4 14 10 14 10 20" />
                <polyline points="20 10 14 10 14 4" />
                <line x1="14" y1="10" x2="21" y2="3" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </>
            ) : (
              <>
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
              </>
            )}
          </svg>
        </button>
      </div>

      <TestCaseSelector />

      {showEditor && (
        <YamlEditor isOpen={showEditor} onClose={() => setShowEditor(false)} />
      )}
    </>
  );
}
