import { prisma } from "@/lib/db/prisma";
import { messages } from "@/i18n/messages";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { parseName } from "@/lib/domain/names/persist";
import { buildFamilyView, type PersonRef, type RelationRef } from "@/lib/domain/relations/family";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { can, PERMISSIONS, type TreeRole } from "@/lib/domain/permissions/permissions";
import { CreatePersonForm } from "@/features/persons/CreatePersonForm";
import { PaginatedPersonList } from "@/features/persons/PaginatedPersonList";
import { CreateRelationForm } from "@/features/relations/CreateRelationForm";
import { FamilyView } from "@/features/relations/FamilyView";
import { SourceList } from "@/features/sources/SourceList";
import { AddMemberForm } from "@/features/members/AddMemberForm";
import { ImportExportPanel } from "@/features/import-export/ImportExportPanel";

export const dynamic = "force-dynamic";

export default async function TreeDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const session = token
    ? await prisma.session.findUnique({
        where: { tokenHash: hashToken(token) },
        include: { user: true },
      })
    : null;
  if (!session || session.expiresAt < new Date()) redirect("/connexion");

  const tree = await prisma.tree.findUnique({
    where: { slug },
    include: {
      memberships: {
        include: { person: true },
        orderBy: { createdAt: "desc" },
      },
      relations: {
        include: {
          participations: {
            include: { person: true },
            orderBy: { sequence: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!tree) notFound();

  // vérification de l'accès : le membre doit exister
  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId: tree.id, userId: session.userId } },
    include: { user: true },
  });
  if (!membership) redirect("/arbres");

  const role = membership.role as TreeRole;
  const canManageMembers = can(role, PERMISSIONS.MANAGE_MEMBERS);
  const members = canManageMembers
    ? await prisma.treeMember.findMany({
        where: { treeId: tree.id },
        include: { user: true },
        orderBy: { createdAt: "asc" },
      })
    : [];

  const persons = tree.memberships.map((m) => {
    const name = parseName(m.person.name);
    return {
      id: m.person.id,
      slug: m.person.slug,
      displayForm: name.displayForm,
      originalForm: name.originalForm,
    };
  });

  const refById = new Map<string, PersonRef>(
    persons.map((p) => [p.id, p]),
  );

  const relationRefs: RelationRef[] = tree.relations.map((r) => ({
    id: r.id,
    type: r.type,
    certainty: r.certainty,
    participations: r.participations
      .map((p) => {
        const person = refById.get(p.personId);
        return person
          ? { person, role: p.role }
          : null;
      })
      .filter((p): p is { person: PersonRef; role: string } => p !== null),
  }));

  const familyUnits = buildFamilyView(relationRefs);

  const sources = await prisma.source.findMany({
    where: { treeId: tree.id },
    include: { _count: { select: { assertions: true } } },
    orderBy: { title: "asc" },
  });

  const recentImport = await prisma.import.findFirst({
    where: { treeId: tree.id, status: "CONFIRMED" },
    orderBy: { createdAt: "desc" },
  });

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{tree.name}</h1>
        <p className="page-subtitle">{messages.trees.personsTitle}</p>
      </header>
      <CreatePersonForm treeId={tree.id} />
      <PaginatedPersonList treeId={tree.id} refreshKey={persons.length} />

      <h2 className="section-title">{messages.sources.treeSourcesTitle}</h2>
      <SourceList
        sources={sources.map((source) => ({
          id: source.id,
          title: source.title,
          type: source.type,
          reference: source.reference ?? undefined,
          repository: source.repository ?? undefined,
          assertionCount: source._count.assertions,
        }))}
      />

      <h2 className="section-title">{messages.relations.addTitle}</h2>
      <CreateRelationForm treeId={tree.id} persons={persons} />

      <h2 className="section-title">{messages.importExport.title}</h2>
      <ImportExportPanel
        treeId={tree.id}
        recentImportId={recentImport?.id ?? null}
      />

      <h2 className="section-title">{messages.relations.title}</h2>
      <FamilyView units={familyUnits} />

      {canManageMembers && (
        <>
          <h2 className="section-title">{messages.members.title}</h2>
          <AddMemberForm treeId={tree.id} />
          <ul className="list-clean">
            {members.map((m) => (
              <li key={m.userId}>
                <div className="list-item card">
                  <div className="source-list-main">
                    <span className="list-item-name">
                      {m.user.displayName ?? m.user.email}
                    </span>
                    <span className="list-item-meta">{m.role}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}