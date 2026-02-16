import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  type EdgeProps,
} from "@xyflow/react";

export function CustomEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
}: EdgeProps) {
  const d = data as Record<string, unknown> | undefined;
  const label = d?.label as string | undefined;
  const condition = d?.condition as string | undefined;
  const isActive = d?.active as boolean | undefined;
  const edgeStyle = (d?.edgeStyle as string) ?? "step";
  const isBackEdge = d?.isBackEdge as boolean | undefined;
  const customColor = d?.color as string | undefined;

  // Use spread port coordinates if available, otherwise fall back to React Flow's handle positions
  const sourcePortData = d?.sourcePort as { x: number; y: number } | undefined;
  const targetPortData = d?.targetPort as { x: number; y: number } | undefined;

  const overrideSourceX = sourcePortData ? sourcePortData.x : sourceX;
  const overrideSourceY = sourcePortData ? sourcePortData.y : sourceY;
  const overrideTargetX = targetPortData ? targetPortData.x : targetX;
  const overrideTargetY = targetPortData ? targetPortData.y : targetY;

  const pathArgs = {
    sourceX: overrideSourceX,
    sourceY: overrideSourceY,
    sourcePosition,
    targetX: overrideTargetX,
    targetY: overrideTargetY,
    targetPosition,
  };

  let edgePath: string;
  let labelX: number;
  let labelY: number;

  if (edgeStyle === "bezier") {
    [edgePath, labelX, labelY] = getBezierPath(pathArgs);
  } else {
    const offset = isBackEdge ? 40 : 0;
    [edgePath, labelX, labelY] = getSmoothStepPath({
      ...pathArgs,
      borderRadius: 8,
      offset,
    });
  }

  const defaultActiveColor = "#6c9fff";
  const activeColor = customColor || defaultActiveColor;
  const strokeColor = isActive ? activeColor : "#4a5568";
  const strokeWidth = isActive ? 3 : 1;
  const markerColor = isActive ? activeColor : "#4a5568";

  return (
    <>
      {isActive && (
        <BaseEdge
          id={`${id}-glow`}
          path={edgePath}
          style={{
            stroke: activeColor,
            strokeWidth: 8,
            opacity: 0.12,
            filter: "blur(4px)",
          }}
        />
      )}
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: strokeColor,
          strokeWidth,
          transition: "stroke 0.3s, stroke-width 0.3s",
          strokeDasharray: isBackEdge ? "6 3" : undefined,
        }}
      />
      {isActive && (
        <circle r="3" fill={activeColor}>
          <animateMotion dur="0.6s" repeatCount="1" path={edgePath} />
        </circle>
      )}
      {(label || condition) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: "all",
              backgroundColor: isActive ? `${activeColor}26` : undefined,
              borderColor: isActive ? `${activeColor}4d` : undefined,
              color: isActive ? activeColor : undefined,
            }}
            className={`text-[9px] px-1.5 py-0.5 rounded-md tracking-wide transition-colors ${
              isActive
                ? "border"
                : "bg-terminal-surface/80 text-terminal-muted border border-terminal-border"
            }`}
          >
            {label}
            {condition && (
              <span className={`ml-1 ${isActive ? "text-terminal-cyan" : "text-terminal-yellow"}`}>
                [{condition}]
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
      <defs>
        <marker
          id={`${id}-marker`}
          viewBox="0 0 10 10"
          refX="10"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill={markerColor} />
        </marker>
      </defs>
    </>
  );
}
