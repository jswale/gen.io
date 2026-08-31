import { prisma } from "@/lib/db/prisma";
import { messages } from "@/i18n/messages";
import { notFound } from "next/navigation";
import { parseName } from "@/lib/domain/names/persist";
import { isDateRange } from "@/lib/domain/dates/date";
import { Card } from "@/features/ui/Card";
import { PersonIdentity } from "@/features/persons/PersonIdentity";
import { CreateEventForm } from "@/features/events/CreateEventForm";
import { Timeline } from "@/features/events/Timeline";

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
      eventParticipations: {
        include: { event: { include: { place: true } } },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!person) notFound();

  const name = parseName(person.name);
  const tree = person.memberships[0]?.tree ?? null;

  const events = person.eventParticipations.map((p) => ({
    id: p.event.id,
    type: p.event.type,
    date: isDateRange(p.event.date) ? p.event.date : undefined,
    description: p.event.description ?? undefined,
    place: p.event.place,
  }));

  const places = tree
    ? await prisma.place.findMany({
        where: { treeId: tree.id },
        orderBy: { name: "asc" },
      })
    : [];

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{name.displayForm}</h1>
      </header>

      <h2 className="section-title">{messages.persons.identityTitle}</h2>
      <PersonIdentity name={name} />

      <h2 className="section-title">{messages.events.title}</h2>
      {tree ? (
        <CreateEventForm
          treeId={tree.id}
          personId={person.id}
          places={places.map((place) => ({ id: place.id, name: place.name }))}
        />
      ) : (
        <div className="empty-state">
          <p>{messages.persons.noTree}</p>
        </div>
      )}

      <h2 className="section-title">{messages.events.timelineTitle}</h2>
      <Timeline events={events} />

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