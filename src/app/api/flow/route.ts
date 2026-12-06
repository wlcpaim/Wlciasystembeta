import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { scopeFromReq } from "@/lib/scope";

export const dynamic = "force-dynamic";

/** Fluxo visual por escopo (robô + fluxo). Sem escopo = fluxo principal legado. */
const findFlow = (scope: string | null) =>
  scope
    ? prisma.flow.findFirst({ where: { name: `scope:${scope}` } })
    : prisma.flow.findFirst({ where: { isActive: true, NOT: { name: { startsWith: "scope:" } } }, orderBy: { updatedAt: "desc" } });

export async function GET(req: NextRequest) {
  try {
    const flow = await findFlow(scopeFromReq(req));
    if (!flow) return NextResponse.json({ nodes: [], edges: [] });
    return NextResponse.json({ nodes: JSON.parse(flow.nodes), edges: JSON.parse(flow.edges) });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ nodes: [], edges: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const scope = scopeFromReq(req);
    const nodes = JSON.stringify(body.nodes || []);
    const edges = JSON.stringify(body.edges || []);

    const existing = await findFlow(scope);
    if (existing) {
      await prisma.flow.update({ where: { id: existing.id }, data: { nodes, edges } });
    } else {
      await prisma.flow.create({ data: { name: scope ? `scope:${scope}` : "Fluxo Principal", nodes, edges, isActive: true } });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
