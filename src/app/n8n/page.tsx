"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  Connection,
  Node,
  Edge,
  BackgroundVariant,
  MarkerType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import Link from "next/link";
import { Logo } from "@/components/Logo";

const initialNodes: Node[] = [
  {
    id: "start",
    type: "input",
    position: { x: 120, y: 180 },
    data: { label: "Start" },
    style: {
      background: "#1a1a1a",
      border: "2px solid #10a37f",
      borderRadius: 12,
      color: "#ececec",
      padding: 12,
      minWidth: 140,
      fontWeight: 500,
    },
  },
  {
    id: "ia",
    position: { x: 420, y: 180 },
    data: { label: "IA (HOT / MKT)" },
    style: {
      background: "#1a1a1a",
      border: "2px solid #f43f5e",
      borderRadius: 12,
      color: "#ececec",
      padding: 12,
      minWidth: 140,
      fontWeight: 500,
    },
  },
];

const initialEdges: Edge[] = [];

export default function N8nPage() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/flow");
        if (res.ok) {
          const data = await res.json();
          if (data.nodes?.length) setNodes(data.nodes);
          if (data.edges?.length) setEdges(data.edges);
        }
      } catch {
        // keep defaults
      }
    }
    load();
  }, [setNodes, setEdges]);

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            animated: true,
            style: { stroke: "#10a37f", strokeWidth: 2 },
            markerEnd: { type: MarkerType.ArrowClosed, color: "#10a37f" },
          },
          eds
        )
      );
    },
    [setEdges]
  );

  async function saveFlow() {
    try {
      await fetch("/api/flow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodes, edges }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <div className="flex h-full w-full flex-col bg-grok-bg">
      <header className="flex items-center justify-between border-b border-grok-border px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Logo size={28} />
          <span className="text-sm font-medium text-grok-text">Editor de Automação</span>
          <span className="rounded bg-grok-border px-2 py-0.5 text-xs text-grok-muted">
            Start → IA
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={saveFlow}
            className="rounded-lg bg-grok-accent px-4 py-1.5 text-sm font-medium text-white hover:bg-[#0d8a6a] transition"
          >
            {saved ? "Salvo ✓" : "Salvar fluxo"}
          </button>
          <Link href="/configurar" className="text-sm text-grok-muted hover:text-grok-text">
            Configurar
          </Link>
          <Link href="/check" className="text-sm text-grok-muted hover:text-grok-text">
            Check
          </Link>
          <Link href="/" className="text-sm text-grok-muted hover:text-grok-text">
            Início
          </Link>
        </div>
      </header>

      <div className="flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
          attributionPosition="bottom-left"
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1f1f1f" />
          <Controls />
          <MiniMap
            nodeColor={(n) => {
              if (n.id === "start") return "#10a37f";
              if (n.id === "ia") return "#f43f5e";
              return "#333";
            }}
            maskColor="rgba(0,0,0,0.7)"
          />
        </ReactFlow>
      </div>
    </div>
  );
}
