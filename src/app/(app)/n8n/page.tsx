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
  Handle,
  Position,
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  useReactFlow,
  type EdgeProps,
  type NodeProps,
} from "@xyflow/react";
import { FlowSelect } from "@/components/FlowSelect";
import "@xyflow/react/dist/style.css";

/** Nó da IA: entrada à esquerda e SAÍDA visível à direita */
function IaNode({ data }: NodeProps) {
  return (
    <div style={{ background: "#1a1a1a", border: "2px solid #f43f5e", borderRadius: 12, color: "#ececec", padding: "12px 22px", minWidth: 150, fontWeight: 500, position: "relative" }}>
      <Handle type="target" position={Position.Left} style={{ width: 12, height: 12, background: "#10a37f" }} />
      {String((data as { label?: string })?.label ?? "IA")}
      <span style={{ position: "absolute", right: 14, bottom: 2, fontSize: 9, color: "#f43f5e" }}>saída</span>
      <Handle type="source" position={Position.Right} style={{ width: 16, height: 16, background: "#f43f5e", border: "2px solid #fff" }} />
    </div>
  );
}

/** Conexão com "x" no meio para cortar */
function CutEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, style, markerEnd }: EdgeProps) {
  const { setEdges } = useReactFlow();
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  return (
    <>
      <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} />
      <EdgeLabelRenderer>
        <button
          aria-label="Cortar conexão"
          onClick={() => setEdges((eds) => eds.filter((e) => e.id !== id))}
          className="nodrag nopan"
          style={{ position: "absolute", transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`, pointerEvents: "all", width: 22, height: 22, borderRadius: 11, border: "1px solid #f43f5e", background: "#1a1a1a", color: "#f43f5e", fontSize: 13, lineHeight: "20px", cursor: "pointer" }}
        >
          ×
        </button>
      </EdgeLabelRenderer>
    </>
  );
}

const nodeTypes = { ia: IaNode };
const edgeTypes = { cut: CutEdge };
const nodeBox = { background: "#1a1a1a", border: "2px solid #333", borderRadius: 12, color: "#ececec", padding: 12, minWidth: 140, fontWeight: 500 };
const EXTRA_NODES = ["Cognitive HOT", "Pix", "Remarketing", "Entrega"];
const cogStyle = { ...nodeBox, border: "2px solid #d946ef" };
const nodeStyleFor = (label: string) => (label === "Cognitive HOT" ? cogStyle : nodeBox);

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
    type: "ia",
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

const chain = [
  { id: "cog", label: "Cognitive HOT", x: 720, style: cogStyle },
  { id: "remk", label: "Remarketing", x: 1020, style: nodeBox },
  { id: "entrega", label: "Entrega", x: 1320, style: nodeBox },
];
for (const c of chain) initialNodes.push({ id: c.id, position: { x: c.x, y: 180 }, data: { label: c.label }, style: c.style });
const edgeStyle = { stroke: "#10a37f", strokeWidth: 2 };
const initialEdges: Edge[] = [["start", "ia"], ["ia", "cog"], ["cog", "remk"], ["remk", "entrega"]].map(([source, target]) => ({
  id: `e-${source}-${target}`, source, target, type: "cut", animated: true, style: edgeStyle, markerEnd: { type: MarkerType.ArrowClosed, color: "#10a37f" },
}));

function N8nInner() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [saved, setSaved] = useState(false);
  const [treeOpen, setTreeOpen] = useState(false);
  const [treeText, setTreeText] = useState("");
  const [treeMsg, setTreeMsg] = useState("");

  async function openTree() {
    setTreeMsg("");
    try {
      const r = await fetch("/api/cognitive-hot");
      const d = await r.json();
      const hasCustom = d?.custom && Object.keys(d.custom).length > 0;
      setTreeText(JSON.stringify(hasCustom ? d.custom : d.defaults, null, 2));
    } catch {
      setTreeText("{}");
    }
    setTreeOpen(true);
  }
  async function saveTree() {
    try {
      const tree = JSON.parse(treeText);
      const r = await fetch("/api/cognitive-hot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tree }) });
      setTreeMsg(r.ok ? "Árvore salva ✓" : "Não foi possível salvar");
    } catch {
      setTreeMsg("JSON inválido");
    }
  }

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/flow");
        if (res.ok) {
          const data = await res.json();
          if (data.nodes?.length) setNodes(data.nodes.map((n: Node) => (n.id === "ia" ? { ...n, type: "ia" } : n)));
          if (data.edges?.length) setEdges(data.edges.map((e: Edge) => ({ ...e, type: "cut" })));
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
            type: "cut",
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

  function addNode(label: string) {
    setNodes((ns) => [...ns, { id: `n${Date.now().toString(36)}`, position: { x: 700, y: 80 + ns.length * 70 }, data: { label }, style: nodeStyleFor(label) }]);
  }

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
            <p className="hidden text-xs text-grok-muted sm:block">Início → IA → Cognitive HOT → Remarketing → Entrega</p>
          </div>
        </div>
        <button
          onClick={saveFlow}
          className="rounded-xl bg-grok-accent px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
        >
          {saved ? "Salvo ✓" : "Salvar fluxo"}
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 px-4 py-2 md:px-8">
        <div className="min-w-[220px] flex-1"><FlowSelect /></div>
        <button onClick={openTree} className="rounded-lg border border-fuchsia-500 bg-ink-900 px-2.5 py-1.5 text-xs text-fuchsia-300">Árvore Cognitive HOT</button>
        {EXTRA_NODES.map((l) => (
          <button key={l} onClick={() => addNode(l)} className="rounded-lg border border-ink-700 bg-ink-900 px-2.5 py-1.5 text-xs text-grok-text">＋ {l}</button>
        ))}
      </div>

      {treeOpen && (
        <div className="border-b border-ink-700 bg-ink-900 px-4 py-3 md:px-8">
          <p className="mb-2 text-xs text-grok-muted">
            Assume quando a IA falha várias vezes. Formato: intenção → fria/morna/quente (cold/warm/hot) → react (reação), pull (puxada) e close (fechamento). Suas linhas têm prioridade sobre o padrão.
          </p>
          <textarea value={treeText} onChange={(e) => setTreeText(e.target.value)} spellCheck={false} className="h-56 w-full rounded-lg border border-ink-700 bg-ink-950 p-2 font-mono text-xs text-grok-text" />
          <div className="mt-2 flex items-center gap-2">
            <button onClick={saveTree} className="rounded-lg bg-grok-accent px-3 py-1.5 text-xs font-medium text-white">Salvar árvore</button>
            <button onClick={() => setTreeOpen(false)} className="rounded-lg border border-ink-700 px-3 py-1.5 text-xs text-grok-text">Fechar</button>
            <span className="text-xs text-grok-muted">{treeMsg}</span>
          </div>
        </div>
      )}

      <div className="flex-1">
        <ReactFlow
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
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
              if (n.id === "cog") return "#d946ef";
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
