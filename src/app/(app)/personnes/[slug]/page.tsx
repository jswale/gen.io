import { prisma } from "@/lib/db/prisma";
import { messages } from "@/i18n/messages";
import { notFound } from "next/navigation";
import { parseName } from "@/lib/domain/names/persist";
import { isDateRange } from "@/lib/domain/dates/date";
import { isLiving } from "@/lib/domain/security/living";
import { Card } from "@/features/ui/Card";
import { PersonIdentity } from "@/features/persons/PersonIdentity";
import { EditPersonNameForm } from "@/features/persons/EditPersonNameForm";
import { PersonHistory } from "@/features/persons/PersonHistory";
import { CreateEventForm } from "@/features/events/CreateEventForm";
import { Timeline } from "@/features/events/Timeline";
import { CreateSourceForm } from "@/features/sources/CreateSourceForm";
import { CreateAssertionForm } from "@/features/sources/CreateAssertionForm";
import { AssertionList } from "@/features/sources/AssertionList";
import { MediaGallery } from "@/features/media/MediaGallery";
import { CommentSection } from "@/features/collaboration/CommentSection";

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

  const [places, sources, citations, assertions, media] = tree
    ? await Promise.all([
        prisma.place.findMany({
          where: { treeId: tree.id },
          orderBy: { name: "asc" },
        }),
        prisma.source.findMany({
          where: { treeId: tree.id },
          include: { _count: { select: { assertions: true } } },
          orderBy: { title: "asc" },
        }),
        prisma.citation.findMany({
          where: { source: { treeId: tree.id } },
          orderBy: { createdAt: "desc" },
        }),
        prisma.assertion.findMany({
          where: { subjectId: person.id },
          include: { source: true, citation: true },
          orderBy: { createdAt: "desc" },
        }),
        prisma.media.findMany({
          where: { treeId: tree.id, personId: person.id },
          orderBy: { createdAt: "desc" },
        }),
      ])
    : [[], [], [], [], []];

  const changes = await prisma.change.findMany({
    where: { objectType: "PERSON", objectId: person.id },
    orderBy: { createdAt: "desc" },
  });

  const living = isLiving({
    eventTypes: person.eventParticipations.map((p) => p.event.type),
    assertionPredicates: assertions.map((a) => a.predicate),
  });

  const comments = await prisma.comment.findMany({
    where: { objectType: "PERSON", objectId: person.id },
    include: { author: { select: { id: true, email: true, displayName: true } } },
    orderBy: { createdAt: "asc" },
  });

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{name.displayForm}</h1>
      </header>

      <h2 className="section-title">{messages.persons.identityTitle}</h2>
      <PersonIdentity name={name} living={living} />
      <EditPersonNameForm personId={person.id} name={name} />

      <h2 className="section-title">{messages.persons.historyTitle}</h2>
      <PersonHistory
        personId={person.id}
        items={changes.map((change) => {
          const previous = (change.previousValue as { name?: unknown } | null)
            ?.name;
          const next = (change.newValue as { name?: unknown } | null)?.name;
          return {
            id: change.id,
            action: change.action,
            actor: change.actor,
            createdAt: change.createdAt.toISOString(),
            previousName: previous ? parseName(previous) : undefined,
            newName: next ? parseName(next) : undefined,
          };
        })}
      />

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

      {tree && (
        <>
          <h2 className="section-title">{messages.media.title}</h2>
          <MediaGallery
            treeId={tree.id}
            personId={person.id}
            items={media.map((m) => ({
              id: m.id,
              filename: m.filename,
              type: m.type,
              mimeType: m.mimeType,
              size: m.size,
              title: m.title ?? undefined,
              sensitivity: m.sensitivity,
            }))}
          />
        </>
      )}

      <h2 className="section-title">{messages.sources.title}</h2>
      {tree ? (
        <>
          <CreateSourceForm treeId={tree.id} />
          <CreateAssertionForm
            treeId={tree.id}
            personId={person.id}
            sources={sources.map((source) => ({
              id: source.id,
              title: source.title,
            }))}
            citations={citations.map((citation) => ({
              id: citation.id,
              location: citation.location,
            }))}
          />
        </>
      ) : (
        <div className="empty-state">
          <p>{messages.persons.noTree}</p>
        </div>
      )}

      <h2 className="section-title">{messages.sources.assertionsTitle}</h2>
      <AssertionList
        assertions={assertions.map((assertion) => ({
          id: assertion.id,
          predicate: assertion.predicate,
          value: assertion.value,
          confidence: assertion.confidence,
          notes: assertion.notes ?? undefined,
          source: { id: assertion.source.id, title: assertion.source.title },
          citation: assertion.citation
            ? { id: assertion.citation.id, location: assertion.citation.location }
            : null,
        }))}
      />

      {tree && (
        <div className="comment-block">
          <h2 className="section-title">{messages.collaboration.commentsTitle}</h2>
          <CommentSection
            treeId={tree.id}
            objectType="PERSON"
            objectId={person.id}
            items={comments.map((c) => ({
              id: c.id,
              body: c.body,
              author: c.author.displayName ?? c.author.email,
              createdAt: c.createdAt.toISOString(),
            }))}
          />
        </div>
      )}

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