import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { slugify, uniqueSlug } from "@/lib/domain/slugs/slug";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { currentUserFromToken, unauthorizedResponse, SESSION_COOKIE } from "@/lib/security/auth";
import { parsePersonDraft } from "@/lib/domain/persons/person-draft";
import { createTreeFromWizard, type WizardParents } from "@/lib/domain/persons/create-tree-wizard";

export async function GET(request: NextRequest) {
  const user = await currentUserFromToken(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  if (!user) return unauthorizedResponse();

  const trees = await prisma.tree.findMany({
    where: { treeMembers: { some: { userId: user.id } } },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, slug: true },
  });
  return NextResponse.json({ trees });
}

export async function POST(request: NextRequest) {
  const user = await currentUserFromToken(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  if (!user) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const hasRootPerson = body?.rootPerson !== undefined;
  const name = typeof body?.name === "string" ? body.name.trim() : "";

  // Avec une personne souche, valide d'abord la souche et les parents
  // optionnels : toute erreur est rejetée avant la transaction afin de ne
  // rien créer.
  let draft = null;
  if (hasRootPerson) {
    draft = parsePersonDraft(body.rootPerson);
    if (!draft) {
      return NextResponse.json(
        { error: "Personne souche invalide (prénoms et nom requis)." },
        { status: 400 },
      );
    }
  }

  const parents: WizardParents = {};
  const rawParents = body?.parents;
  if (typeof rawParents === "object" && rawParents !== null) {
    for (const slot of ["father", "mother"] as const) {
      const raw = rawParents[slot];
      if (raw === undefined || raw === null) continue;
      const parsed = parsePersonDraft(raw);
      if (!parsed) {
        return NextResponse.json(
          { error: `Parent invalide (slot « ${slot} ») : prénoms et nom requis.` },
          { status: 400 },
        );
      }
      parents[slot] = parsed;
    }
  } else if (rawParents !== undefined) {
    return NextResponse.json(
      { error: "Parents invalides : attendu un objet { father?, mother? }." },
      { status: 400 },
    );
  }

  // Sans personne souche, le nom de l'arbre est obligatoire (comportement
  // historique).
  if (!draft && !name) {
    return NextResponse.json(
      { error: "Le nom de l'arbre est requis." },
      { status: 400 },
    );
  }

  // Parcours « assistant » : l'arbre, la souche et (si fournis) les parents
  // sont créés en une seule transaction, avec les relations PARENT_CHILD.
  if (draft) {
    const created = await createTreeFromWizard({
      name: name || undefined,
      rootPerson: draft,
      ...(Object.keys(parents).length > 0 ? { parents } : {}),
      ownerUserId: user.id,
    });
    return NextResponse.json(created, { status: 201 });
  }

  // Parcours historique (sans personne) : le nom est obligatoire.
  const finalName = name;

  const slug = await uniqueSlug(slugify(finalName), async (candidate) => {
    const existing = await prisma.tree.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    return existing !== null;
  });

  const tree = await prisma.tree.create({
    data: {
      name: finalName,
      slug,
      treeMembers: { create: [{ userId: user.id, role: "OWNER" }] },
    },
  });

  await recordChange({
    treeId: tree.id,
    objectType: OBJECT_TYPES.TREE,
    objectId: tree.id,
    action: CHANGE_ACTIONS.CREATE,
    actor: user.id,
    newValue: { name: finalName, slug },
  });

  return NextResponse.json({ tree }, { status: 201 });
}