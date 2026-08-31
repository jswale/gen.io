import { prisma } from "@/lib/db/prisma";
import { messages } from "@/i18n/messages";
import { notFound } from "next/navigation";
import { parseName } from "@/lib/domain/names/persist";
import { CreatePersonForm } from "@/features/persons/CreatePersonForm";
import { PersonList } from "@/features/persons/PersonList";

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

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{tree.name}</h1>
        <p className="page-subtitle">{messages.trees.personsTitle}</p>
      </header>
      <CreatePersonForm treeId={tree.id} />
      <PersonList persons={persons} />
    </section>
  );
}