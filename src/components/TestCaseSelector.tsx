import { useCallback } from "react";
import { useSandboxState, useSandboxDispatch } from "../context/SandboxContext";

export function TestCaseSelector() {
  const { availableTestCases, selectedTestCases } = useSandboxState();
  const dispatch = useSandboxDispatch();

  const handleToggle = useCallback((testCaseId: string) => {
    // Mutually exclusive: clicking a test case selects only that one
    // Clicking the already-selected one deselects it (empty = all)
    let newSelected: string[];
    if (selectedTestCases.includes(testCaseId)) {
      // Already selected, deselect it
      newSelected = [];
    } else {
      // Select only this one (mutually exclusive)
      newSelected = [testCaseId];
    }
    dispatch({ type: "SELECT_TEST_CASES", payload: newSelected });
  }, [selectedTestCases, dispatch]);

  const isSelected = (testCaseId: string) => {
    // If nothing selected, all are shown (treat as selected)
    if (selectedTestCases.length === 0) {
      return true;
    }
    return selectedTestCases.includes(testCaseId);
  };

  // If no test cases available, don't render anything
  if (!availableTestCases || availableTestCases.length === 0) {
    return null;
  }

  return (
    <div className="glass px-2 py-1.5 flex items-center gap-2">
      <span className="text-[10px] text-terminal-muted mr-1">Test Cases:</span>
      {availableTestCases.map((tc) => (
        <button
          key={tc.id}
          onClick={() => handleToggle(tc.id)}
          className={`text-[10px] px-2.5 py-1 rounded-full transition-all flex items-center gap-1.5 ${
            isSelected(tc.id)
              ? "border"
              : "text-terminal-muted hover:text-terminal-text border border-transparent hover:border-terminal-border"
          }`}
          style={isSelected(tc.id) && tc.color ? {
            backgroundColor: `${tc.color}20`,
            borderColor: `${tc.color}4d`,
            color: tc.color,
          } : undefined}
          title={tc.description || tc.name}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: tc.color || "#6c9fff" }}
          />
          {tc.name}
        </button>
      ))}
    </div>
  );
}
