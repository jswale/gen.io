import { prisma } from "@/lib/db/prisma";
import { messages } from "@/i18n/messages";
import { notFound } from "next/navigation";
import { parseName } from "@/lib/domain/names/persist";
import { buildFamilyView, type PersonRef, type RelationRef } from "@/lib/domain/relations/family";
import { CreatePersonForm } from "@/features/persons/CreatePersonForm";
import { PersonList } from "@/features/persons/PersonList";
import { CreateRelationForm } from "@/features/relations/CreateRelationForm";
import { FamilyView } from "@/features/relations/FamilyView";
import { SourceList } from "@/features/sources/SourceList";

export const dynamic = "force-dynamic";

export default async function TreeDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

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

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{tree.name}</h1>
        <p className="page-subtitle">{messages.trees.personsTitle}</p>
      </header>
      <CreatePersonForm treeId={tree.id} />
      <PersonList persons={persons} />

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

      <h2 className="section-title">{messages.relations.title}</h2>
      <FamilyView units={familyUnits} />
    </section>
  );
}