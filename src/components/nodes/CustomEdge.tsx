import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  type EdgeProps,
} from "@xyflow/react";

const BORDER_RADIUS = 8;

function buildTrunkPath(
  sx: number, sy: number,
  tx: number, ty: number,
  trunk: { axis: "x" | "y"; value: number }
): { path: string; labelX: number; labelY: number } | null {
  const r = BORDER_RADIUS;

  // Verify trunk is between source and target
  if (trunk.axis === "x") {
    const minX = Math.min(sx, tx);
    const maxX = Math.max(sx, tx);
    if (trunk.value <= minX || trunk.value >= maxX) {
      // Trunk is outside the source-target range — fall back to direct path
      return null;
    }
  } else {
    const minY = Math.min(sy, ty);
    const maxY = Math.max(sy, ty);
    if (trunk.value <= minY || trunk.value >= maxY) {
      return null;
    }
  }

  if (trunk.axis === "x") {
    // Vertical trunk at trunk.value
    const trunkX = trunk.value;
    const dy = ty - sy;
    const dirY = dy > 0 ? 1 : dy < 0 ? -1 : 0;

    if (dirY === 0) {
      // Same Y — simple horizontal with a bump through trunk
      return {
        path: `M ${sx},${sy} L ${tx},${ty}`,
        labelX: (sx + tx) / 2,
        labelY: sy,
      };
    }

    // Horizontal to trunk, then vertical along trunk, then horizontal to target
    // With rounded corners at the two bends
    const path = [
      `M ${sx},${sy}`,
      `L ${trunkX - r},${sy}`,
      `Q ${trunkX},${sy} ${trunkX},${sy + dirY * r}`,
      `L ${trunkX},${ty - dirY * r}`,
      `Q ${trunkX},${ty} ${trunkX + r},${ty}`,
      `L ${tx},${ty}`,
    ].join(" ");

    return { path, labelX: trunkX, labelY: (sy + ty) / 2 };
  } else {
    // Horizontal trunk at trunk.value
    const trunkY = trunk.value;
    const dx = tx - sx;
    const dirX = dx > 0 ? 1 : dx < 0 ? -1 : 0;

    if (dirX === 0) {
      return {
        path: `M ${sx},${sy} L ${tx},${ty}`,
        labelX: sx,
        labelY: (sy + ty) / 2,
      };
    }

    const path = [
      `M ${sx},${sy}`,
      `L ${sx},${trunkY - dirX * r}`,
      `Q ${sx},${trunkY} ${sx + dirX * r},${trunkY}`,
      `L ${tx - dirX * r},${trunkY}`,
      `Q ${tx},${trunkY} ${tx},${trunkY + r}`,
      `L ${tx},${ty}`,
    ].join(" ");

    return { path, labelX: (sx + tx) / 2, labelY: trunkY };
  }
}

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
  const trunk = d?.trunk as { axis: "x" | "y"; value: number } | undefined;

  const pathArgs = {
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  };

  let edgePath: string;
  let labelX: number;
  let labelY: number;

  // Try trunk-based path for bundled edges (not bezier, not back-edges)
  if (trunk && edgeStyle !== "bezier" && !isBackEdge) {
    const result = buildTrunkPath(sourceX, sourceY, targetX, targetY, trunk);
    if (result) {
      edgePath = result.path;
      labelX = result.labelX;
      labelY = result.labelY;
    } else {
      // Fall back to getSmoothStepPath if trunk is out of range
      const offset = isBackEdge ? 40 : 0;
      [edgePath, labelX, labelY] = getSmoothStepPath({
        ...pathArgs,
        borderRadius: 8,
        offset,
      });
    }
  } else if (edgeStyle === "bezier") {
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
