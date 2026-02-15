import { Handle, Position, type NodeProps } from "@xyflow/react";
import { motion } from "framer-motion";
import type { NodeActivation } from "../../types";

type CustomNodeData = {
  label: string;
  nodeType?: string;
  activation?: NodeActivation;
  direction?: "LR" | "RL" | "TB" | "BT";
};

const actionStyles: Record<string, { border: string; bg: string; glow: string; text: string }> = {
  activate: {
    border: "border-terminal-blue/60",
    bg: "bg-terminal-blue/15",
    glow: "shadow-lg shadow-terminal-blue/20",
    text: "text-terminal-blue",
  },
  highlight: {
    border: "border-terminal-yellow/60",
    bg: "bg-terminal-yellow/15",
    glow: "shadow-lg shadow-terminal-yellow/20",
    text: "text-terminal-yellow",
  },
  error: {
    border: "border-terminal-red/60",
    bg: "bg-terminal-red/15",
    glow: "shadow-lg shadow-terminal-red/20",
    text: "text-terminal-red",
  },
  deactivate: {
    border: "border-terminal-border",
    bg: "bg-terminal-surface/50",
    glow: "",
    text: "text-terminal-dim",
  },
};

const defaultStyle = {
  border: "border-terminal-border",
  bg: "bg-terminal-surface/80",
  glow: "",
  text: "text-terminal-text",
};

export function CustomNode({ data }: NodeProps) {
  const { label, nodeType, activation } = data as CustomNodeData;
  const action = activation?.action;
  const customColor = activation?.color;

  // Use custom color if provided, otherwise use action-based styles
  const style = customColor
    ? {
        border: `${customColor}99`,
        bg: `${customColor}26`,
        glow: `shadow-lg ${customColor}33`,
        text: customColor,
      }
    : action
    ? actionStyles[action] ?? defaultStyle
    : defaultStyle;

  const isActive = action && action !== "deactivate";

  return (
    <>
      {/* Target handles - all 4 positions available */}
      <Handle
        type="target"
        position={Position.Top}
        id="target-top"
        className="!bg-terminal-dim !w-1.5 !h-1.5 !rounded-full !border-0"
      />
      <Handle
        type="target"
        position={Position.Right}
        id="target-right"
        className="!bg-terminal-dim !w-1.5 !h-1.5 !rounded-full !border-0"
      />
      <Handle
        type="target"
        position={Position.Bottom}
        id="target-bottom"
        className="!bg-terminal-dim !w-1.5 !h-1.5 !rounded-full !border-0"
      />
      <Handle
        type="target"
        position={Position.Left}
        id="target-left"
        className="!bg-terminal-dim !w-1.5 !h-1.5 !rounded-full !border-0"
      />

      <motion.div
        className={`border ${style.border} ${style.bg} ${style.glow} rounded-xl px-5 py-3 min-w-[90px] text-center`}
        style={{
          borderColor: style.border,
          backgroundColor: style.bg,
        }}
        animate={{ scale: isActive ? [1, 1.03, 1] : 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        <div
          className={`text-[11px] ${isActive ? "font-bold" : "font-medium"} leading-tight`}
          style={{ color: style.text }}
        >
          {label as string}
        </div>
        {(nodeType === "input" || nodeType === "output") && (
          <div className="text-[9px] text-terminal-muted mt-0.5 tracking-wider uppercase">
            {nodeType}
          </div>
        )}
      </motion.div>

      {/* Source handles - all 4 positions available */}
      <Handle
        type="source"
        position={Position.Top}
        id="source-top"
        className="!bg-terminal-dim !w-1.5 !h-1.5 !rounded-full !border-0"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="source-right"
        className="!bg-terminal-dim !w-1.5 !h-1.5 !rounded-full !border-0"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="source-bottom"
        className="!bg-terminal-dim !w-1.5 !h-1.5 !rounded-full !border-0"
      />
      <Handle
        type="source"
        position={Position.Left}
        id="source-left"
        className="!bg-terminal-dim !w-1.5 !h-1.5 !rounded-full !border-0"
      />
    </>
  );
}
