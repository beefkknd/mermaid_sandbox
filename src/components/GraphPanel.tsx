import { useMemo, useEffect } from "react";
import {
  ReactFlow,
  Background,
  type Node,
  type Edge,
  useNodesState,
  useEdgesState,
  useReactFlow,
  ReactFlowProvider,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useSandboxState } from "../context/SandboxContext";
import { CustomNode } from "./nodes/CustomNode";
import { CustomEdge } from "./nodes/CustomEdge";
import { layoutGraph } from "../engine/layout-engine";
import type { LayoutConfig } from "../types";

const nodeTypes = { custom: CustomNode };
const edgeTypes = { custom: CustomEdge };

function GraphPanelInner() {
  const { graph, activeNodes, activeEdges, theme } = useSandboxState();
  const { fitView } = useReactFlow();

  const layoutConfig: LayoutConfig = useMemo(() => {
    return graph?.layout ?? {};
  }, [graph]);

  const direction = layoutConfig.direction ?? "TB";
  const edgeStyle = layoutConfig.edge_style ?? "step";

  const layoutResult = useMemo(() => {
    if (!graph) return null;
    return layoutGraph(graph.graph.nodes, graph.graph.edges, layoutConfig);
  }, [graph, layoutConfig]);

  const initialNodes = useMemo((): Node[] => {
    if (!layoutResult) return [];
    return layoutResult.nodes
      .filter((n) => !n.isDummy)
      .map((n) => ({
        id: n.id,
        type: "custom",
        position: { x: n.x, y: n.y },
        data: { label: n.label, nodeType: n.type ?? "default", direction },
      }));
  }, [layoutResult, direction]);

  const initialEdges = useMemo((): Edge[] => {
    if (!graph || !layoutResult) return [];
    return graph.graph.edges.map((e, i) => {
      const edgeKey = `${e.from}->${e.to}`;
      const portAssignment = layoutResult.portAssignments.get(edgeKey);
      return {
        id: `e-${e.from}-${e.to}-${i}`,
        source: e.from,
        target: e.to,
        sourceHandle: portAssignment?.sourceHandle ?? null,
        targetHandle: portAssignment?.targetHandle ?? null,
        type: "custom",
        data: {
          label: e.label,
          condition: e.condition,
          active: false,
          edgeStyle,
          isBackEdge: layoutResult.reversedEdges.has(edgeKey),
        },
        markerEnd: { type: "arrowclosed" as const, color: "#4a5568" },
      };
    });
  }, [graph, layoutResult, edgeStyle]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
    setTimeout(() => fitView({ padding: 0.3 }), 50);
  }, [initialNodes, initialEdges, setNodes, setEdges, fitView]);

  const displayNodes = useMemo(() => {
    return nodes.map((node) => ({
      ...node,
      data: {
        ...node.data,
        activation: activeNodes.get(node.id) ?? undefined,
      },
    }));
  }, [nodes, activeNodes]);

  const displayEdges = useMemo(() => {
    return edges.map((edge) => {
      const edgeKey = `${edge.source}->${edge.target}`;
      const isActive = activeEdges.has(edgeKey);
      const sourceNode = activeNodes.get(edge.source);
      const customColor = sourceNode?.color;
      const activeColor = customColor || "#6c9fff";
      return {
        ...edge,
        data: { ...edge.data, active: isActive, color: customColor },
        markerEnd: {
          type: "arrowclosed" as const,
          color: isActive ? activeColor : "#4a5568",
        },
      };
    });
  }, [edges, activeEdges]);

  if (!graph) {
    return (
      <div className="flex-1 flex items-center justify-center text-terminal-muted text-[11px]">
        Load a graph to get started
      </div>
    );
  }

  const bgColor = theme === "light" ? "#909090" : "#2a2a4a";
  const colorMode = theme === "light" ? "light" : "dark";

  return (
    <div className="w-full h-full">
      <ReactFlow
        nodes={displayNodes}
        edges={displayEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        proOptions={{ hideAttribution: true }}
        colorMode={colorMode}
      >
        {theme !== "none" && (
          <Background color={bgColor} gap={24} size={1} />
        )}
      </ReactFlow>
    </div>
  );
}

export function GraphPanel() {
  return (
    <ReactFlowProvider>
      <GraphPanelInner />
    </ReactFlowProvider>
  );
}
