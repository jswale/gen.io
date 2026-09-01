import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

export async function GET(request: NextRequest) {
  const treeId = request.nextUrl.searchParams.get("treeId");
  if (!treeId) {
    return NextResponse.json({ error: "treeId requis." }, { status: 400 });
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const activities = await prisma.activity.findMany({
    where: { treeId },
    include: { actor: { select: { id: true, email: true, displayName: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({
    activities: activities.map((a) => ({
      id: a.id,
      type: a.type,
      objectType: a.objectType,
      objectId: a.objectId,
      createdAt: a.createdAt.toISOString(),
      actor: a.actor.displayName ?? a.actor.email,
    })),
  });
}