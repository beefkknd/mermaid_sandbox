import { useState, useCallback, useEffect } from "react";
import { useSandboxState, useSandboxDispatch } from "../context/SandboxContext";
import { EXAMPLES } from "../context/SandboxContext";
import { parseYaml } from "../parser/yaml-parser";

interface YamlEditorProps {
  isOpen: boolean;
  onClose: () => void;
}

export function YamlEditor({ isOpen, onClose }: YamlEditorProps) {
  const { yamlText, yamlError } = useSandboxState();
  const dispatch = useSandboxDispatch();
  const [text, setText] = useState(yamlText);

  // Sync text when yamlText changes externally
  useEffect(() => {
    setText(yamlText);
  }, [yamlText]);

  const handleApply = useCallback(() => {
    const result = parseYaml(text);
    if (result.ok) {
      dispatch({ type: "SET_GRAPH", payload: result.data, yamlText: text });
      onClose();
    } else {
      dispatch({ type: "SET_YAML_ERROR", payload: result.error });
    }
  }, [text, dispatch, onClose]);

  const handleLoadExample = useCallback((key: string) => {
    const yaml = EXAMPLES[key];
    if (yaml) {
      setText(yaml);
      const result = parseYaml(yaml);
      if (result.ok) {
        dispatch({ type: "SET_GRAPH", payload: result.data, yamlText: yaml });
        onClose();
      }
    }
  }, [dispatch, onClose]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        handleApply();
      }
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const target = e.target as HTMLTextAreaElement;
        const start = target.selectionStart;
        const end = target.selectionEnd;
        const newText = text.substring(0, start) + "  " + text.substring(end);
        setText(newText);
        requestAnimationFrame(() => {
          target.selectionStart = target.selectionEnd = start + 2;
        });
      }
    },
    [handleApply, onClose, text]
  );

  // Close on escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      document.addEventListener("keydown", handler);
    }
    return () => document.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="glass relative z-10 w-full max-w-2xl mx-4 flex flex-col" style={{ maxHeight: "80vh" }}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-semibold text-terminal-text uppercase tracking-wider">
              YAML Editor
            </span>
            <div className="flex items-center gap-1">
              {Object.keys(EXAMPLES).map((key) => (
                <button
                  key={key}
                  onClick={() => handleLoadExample(key)}
                  className="text-[9px] text-terminal-muted px-2 py-0.5 rounded-full border border-terminal-border hover:border-terminal-dim hover:text-terminal-text transition-colors"
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            {yamlError && (
              <span className="text-[10px] text-terminal-red max-w-[200px] truncate">
                {yamlError}
              </span>
            )}
            <span className="text-[9px] text-terminal-dim">
              {text.split("\n").length}L
            </span>
            <button
              onClick={handleApply}
              className="px-3 py-1 text-[10px] bg-terminal-blue/15 text-terminal-blue rounded-full border border-terminal-blue/30 hover:bg-terminal-blue/25 transition-colors"
            >
              Apply
            </button>
            <button
              onClick={onClose}
              className="text-terminal-muted hover:text-terminal-text transition-colors p-1 rounded-lg hover:bg-white/5"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Editor */}
        <div className="relative flex-1 overflow-hidden" style={{ minHeight: "400px" }}>
          <div className="absolute left-0 top-0 bottom-0 w-8 bg-black/10 border-r border-white/5 overflow-hidden pointer-events-none">
            <div className="p-1.5 pt-2">
              {text.split("\n").map((_, i) => (
                <div key={i} className="text-[9px] text-terminal-dim/30 text-right pr-1 leading-[1.4]">
                  {i + 1}
                </div>
              ))}
            </div>
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoFocus
            className="w-full h-full bg-transparent text-terminal-text text-[11px] font-mono pl-10 pr-4 py-2 resize-none outline-none leading-[1.4]"
            style={{ minHeight: "400px" }}
            placeholder="# paste yaml here"
          />
        </div>
      </div>
    </div>
  );
}
