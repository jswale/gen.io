import { prisma } from "@/lib/db/prisma";
import { messages } from "@/i18n/messages";
import { notFound } from "next/navigation";
import { parseName } from "@/lib/domain/names/persist";
import { Card } from "@/features/ui/Card";
import { PersonIdentity } from "@/features/persons/PersonIdentity";

export const dynamic = "force-dynamic";

export default async function PersonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const person = await prisma.person.findUnique({
    where: { slug },
    include: {
      memberships: { include: { tree: true } },
    },
  });

  if (!person) notFound();

  const name = parseName(person.name);

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{name.displayForm}</h1>
      </header>

      <h2 className="section-title">{messages.persons.identityTitle}</h2>
      <PersonIdentity name={name} />

      <h2 className="section-title">{messages.persons.treesTitle}</h2>
      <ul className="list-clean">
        {person.memberships.map((membership) => (
          <li key={membership.treeId}>
            <Card padded={false} className="list-item">
              <span className="list-item-name">{membership.tree.name}</span>
            </Card>
          </li>
        ))}
        {person.memberships.length === 0 && (
          <li>
            <p className="empty-state">{messages.persons.noTree}</p>
          </li>
        )}
      </ul>
    </section>
  );
}