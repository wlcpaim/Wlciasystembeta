import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const flow = await prisma.flow.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: "desc" },
    });
    if (!flow) {
      return NextResponse.json({ nodes: [], edges: [] });
    }
    return NextResponse.json({
      nodes: JSON.parse(flow.nodes),
      edges: JSON.parse(flow.edges),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ nodes: [], edges: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const nodes = JSON.stringify(body.nodes || []);
    const edges = JSON.stringify(body.edges || []);

    const existing = await prisma.flow.findFirst({ where: { isActive: true } });
    if (existing) {
      await prisma.flow.update({
        where: { id: existing.id },
        data: { nodes, edges },
      });
    } else {
      await prisma.flow.create({
        data: {
          name: "Fluxo Principal",
          nodes,
          edges,
          isActive: true,
        },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
