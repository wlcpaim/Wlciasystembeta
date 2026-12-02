"use client";

import Link from "next/link";
import { FullScreen } from "@/components/Modal";
import { IconArrowLeft } from "@/components/icons";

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

function N8nInner() {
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
    <div className="flex h-full w-full flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-ink-700 px-4 py-3 md:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 rounded-xl border border-ink-600 px-3 py-2 text-sm font-medium transition-colors hover:bg-ink-800"
          >
            <IconArrowLeft className="h-4 w-4" />
            Voltar
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold tracking-tight sm:text-lg">Fluxo de automação</h1>
            <p className="hidden text-xs text-grok-muted sm:block">Início → IA</p>
          </div>
        </div>
        <button
          onClick={saveFlow}
          className="rounded-xl bg-grok-accent px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
        >
          {saved ? "Salvo ✓" : "Salvar fluxo"}
        </button>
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

export default function N8nPage() {
  return (
    <FullScreen label="Fluxo de automação">
      <N8nInner />
    </FullScreen>
  );
}
