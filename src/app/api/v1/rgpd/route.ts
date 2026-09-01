import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { buildPortability, deletionStrategy } from "@/lib/domain/rgpd/rgpd";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }

  const memberships = await prisma.treeMember.findMany({
    where: { userId: session.userId },
    include: { tree: { select: { id: true, name: true } } },
  });

  const payload = {
    account: {
      email: session.user.email,
      displayName: session.user.displayName,
      createdAt: session.user.createdAt.toISOString(),
    },
    memberships: memberships.map((m) => ({
      treeId: m.treeId,
      treeName: m.tree.name,
      role: m.role,
    })),
  };

  return new NextResponse(buildPortability(payload), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="portabilite.json"`,
    },
  });
}

// Suppression de compte : le compte est supprimé ; les arbres partagés avec
// d'autres utilisateurs restent (les données généalogiques ne sont pas détruites).
export async function DELETE(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }

  // Combien d'arbres l'utilisateur possède et sont partagés avec d'autres ?
  const owned = await prisma.treeMember.findMany({
    where: { userId: session.userId, role: "OWNER" },
    select: { treeId: true },
  });
  let sharedCount = 0;
  for (const { treeId } of owned) {
    const others = await prisma.treeMember.count({
      where: { treeId, userId: { not: session.userId } },
    });
    if (others > 0) sharedCount += 1;
  }
  const strategy = deletionStrategy(sharedCount);

  // Toujours supprimer le compte, ses sessions, commentaires, activités, notifications.
  await prisma.comment.deleteMany({ where: { authorId: session.userId } });
  await prisma.activity.deleteMany({ where: { actorId: session.userId } });
  await prisma.notification.deleteMany({ where: { userId: session.userId } });
  await prisma.session.deleteMany({ where: { userId: session.userId } });
  await prisma.treeMember.deleteMany({ where: { userId: session.userId } });
  await prisma.user.delete({ where: { id: session.userId } });

  // Si aucun arbre partagé, on supprime aussi les arbres créés (données orphelines).
  if (strategy.deleteTrees) {
    const ownedIds = owned.map((o) => o.treeId);
    await prisma.tree.deleteMany({ where: { id: { in: ownedIds } } });
  }

  return NextResponse.json({
    ok: true,
    reason: strategy.reason,
    treesDeleted: strategy.deleteTrees,
  });
}