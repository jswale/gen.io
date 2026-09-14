import Link from "next/link";
import { Info, Users, Images, BookOpen, CirclePlus } from "lucide-react";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getServerMessages } from "@/i18n/server";
import { notFound } from "next/navigation";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { can, PERMISSIONS, type TreeRole } from "@/lib/domain/permissions/permissions";
import { parseName } from "@/lib/domain/names/persist";
import { isDateRange, formatDateValue } from "@/lib/domain/dates/date";
import { isLiving } from "@/lib/domain/security/living";
import { EVENT_TYPES } from "@/lib/domain/events/event";
import { ASSERTION_PREDICATES } from "@/lib/domain/sources/source";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import { Button } from "@/features/ui/Button";
import { RootPersonStar } from "@/features/persons/RootPersonStar";
import { EditPersonModal } from "@/features/persons/EditPersonModal";
import { PersonPortraitPicker } from "@/features/persons/PersonPortraitPicker";
import { AddRelationButton } from "@/features/persons/AddRelationButton";
import { PersonChronology } from "@/features/events/PersonChronology";
import { AddContentButton } from "@/features/events/AddContentButton";
import { CreateSourceForm } from "@/features/sources/CreateSourceForm";
import { CreateAssertionForm } from "@/features/sources/CreateAssertionForm";
import { AssertionList } from "@/features/sources/AssertionList";
import { CommentSection } from "@/features/collaboration/CommentSection";
import { TreeDetailHeader } from "@/features/trees/TreeDetailHeader";
import { TreeTabs } from "@/features/trees/TreeTabs";
import { loadTreeHeaderStats } from "@/lib/domain/trees/tree-detail-context";
import { loadTreeSosaNumbers } from "@/lib/domain/genealogy/load-tree-sosa";

function hueFromId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

function initialsOf(displayForm: string): string {
  const parts = displayForm.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function RelationGroup({
  label,
  people,
  empty,
}: {
  label: string;
  people: { id: string; slug: string; displayForm: string }[];
  empty: string;
}) {
  return (
    <div className="person-relations-group">
      <p className="person-relations-group-label">{label}</p>
      {people.length === 0 ? (
        <p className="person-relations-empty">{empty}</p>
      ) : (
        <div className="person-relations-chips">
          {people.map((person) => (
            <Link key={person.id} href={`/people/${person.slug}`} className="person-relation-chip">
              <span
                className="person-relation-chip-avatar"
                style={{ background: `oklch(0.52 0.1 ${hueFromId(person.id)})` }}
                aria-hidden="true"
              >
                {initialsOf(person.displayForm)}
              </span>
              {person.displayForm}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export const dynamic = "force-dynamic";

export default async function PersonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const t = await getServerMessages();

  const person = await prisma.person.findUnique({
    where: { slug },
    include: {
      memberships: { include: { tree: true } },
      eventParticipations: {
        include: { event: { include: { place: true } } },
        orderBy: { createdAt: "desc" },
      },
      portraitMedia: true,
    },
  });

  if (!person) notFound();

  const name = parseName(person.name);
  const tree = person.memberships[0]?.tree ?? null;

  let treeHeader: {
    personCount: number;
    generations: number;
    canManageMembers: boolean;
    canDeleteTree: boolean;
    canEdit: boolean;
  } | null = null;
  if (tree) {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    const session = token
      ? await prisma.session.findUnique({ where: { tokenHash: hashToken(token) } })
      : null;
    const membership =
      session && session.expiresAt >= new Date()
        ? await prisma.treeMember.findUnique({
            where: { treeId_userId: { treeId: tree.id, userId: session.userId } },
          })
        : null;
    const role = membership?.role as TreeRole | undefined;
    const { personCount, generations } = await loadTreeHeaderStats(tree.id);
    treeHeader = {
      personCount,
      generations,
      canManageMembers: role ? can(role, PERMISSIONS.MANAGE_MEMBERS) : false,
      canDeleteTree: role ? can(role, PERMISSIONS.DELETE) : false,
      canEdit: role ? can(role, PERMISSIONS.EDIT) : false,
    };
  }

  // Numéro Sosa (voir `lib/domain/genealogy/sosa.ts`) : absent si la personne
  // n'est pas un ascendant direct de la personne centrale de l'arbre (ou si
  // aucune personne centrale n'est définie).
  const sosaNumber = tree
    ? (await loadTreeSosaNumbers(tree.id, tree.rootPersonId)).get(person.id)
    : undefined;

  const events = person.eventParticipations.map((p) => ({
    id: p.event.id,
    type: p.event.type,
    title: p.event.title ?? undefined,
    date: isDateRange(p.event.date) ? p.event.date : undefined,
    description: p.event.description ?? undefined,
    place: p.event.place,
  }));

  const eventIds = events.map((e) => e.id);

  const [places, sources, citations, assertions, media, stories, treeMemberships, ownParticipations] = tree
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
        eventIds.length > 0
          ? prisma.story.findMany({
              where: { eventId: { in: eventIds } },
              orderBy: { createdAt: "desc" },
            })
          : Promise.resolve([]),
        prisma.membership.findMany({
          where: { treeId: tree.id, personId: { not: person.id } },
          include: { person: true },
          orderBy: { createdAt: "desc" },
        }),
        eventIds.length > 0
          ? prisma.eventParticipation.findMany({
              where: { eventId: { in: eventIds } },
              include: { person: true },
            })
          : Promise.resolve([]),
      ])
    : [[], [], [], [], [], [], [], []];

  const living = isLiving({
    eventTypes: person.eventParticipations.map((p) => p.event.type),
    assertionPredicates: assertions.map((a) => a.predicate),
  });

  const comments = await prisma.comment.findMany({
    where: { objectType: "PERSON", objectId: person.id },
    include: { author: { select: { id: true, email: true, displayName: true } } },
    orderBy: { createdAt: "asc" },
  });

  const relationParticipations = await prisma.relationParticipation.findMany({
    where: { personId: person.id },
    include: {
      relation: {
        include: { participations: { include: { person: true } } },
      },
    },
  });

  type RelationRef = { id: string; slug: string; displayForm: string };
  const toRelationRef = (p: (typeof relationParticipations)[number]["relation"]["participations"][number]): RelationRef => ({
    id: p.person.id,
    slug: p.person.slug,
    displayForm: parseName(p.person.name).displayForm,
  });

  const parents: RelationRef[] = [];
  const spouses: RelationRef[] = [];
  const children: RelationRef[] = [];
  for (const rp of relationParticipations) {
    const others = rp.relation.participations.filter((p) => p.personId !== person.id);
    if (rp.relation.type === "PARENT_CHILD" && rp.role === "CHILD") {
      parents.push(...others.filter((p) => p.role === "PARENT").map(toRelationRef));
    }
    if (rp.relation.type === "PARENT_CHILD" && rp.role === "PARENT") {
      children.push(...others.filter((p) => p.role === "CHILD").map(toRelationRef));
    }
    if (rp.relation.type === "UNION" && rp.role === "SPOUSE") {
      spouses.push(...others.filter((p) => p.role === "SPOUSE").map(toRelationRef));
    }
  }

  const birthEvent = events.find((e) => e.type === EVENT_TYPES.BIRTH);
  const deathEvent = events.find((e) => e.type === EVENT_TYPES.DEATH);
  const burialEvent = events.find((e) => e.type === EVENT_TYPES.BURIAL);
  const professionAssertion = assertions.find(
    (a) => a.predicate === ASSERTION_PREDICATES.OCCUPATION,
  );

  // Autres personnes rattachées à un fait (conjoint(e) d'un mariage, personne
  // associée à un événement personnalisé…), pour l'affichage « {fait} avec
  // {noms} » dans la chronologie.
  const ownParticipantsByEvent = new Map<string, typeof ownParticipations>();
  for (const p of ownParticipations) {
    const list = ownParticipantsByEvent.get(p.eventId) ?? [];
    list.push(p);
    ownParticipantsByEvent.set(p.eventId, list);
  }

  const chronologyEvents = events.map((event) => ({
    id: event.id,
    eventId: event.id,
    subjectId: person.id,
    type: event.type,
    title: event.title,
    date: event.date,
    place: event.place ? { id: event.place.id, name: event.place.name } : undefined,
    description: event.description,
    otherParticipants: (ownParticipantsByEvent.get(event.id) ?? [])
      .filter((p) => p.personId !== person.id)
      .map((p) => ({
        id: p.personId,
        slug: p.person.slug,
        displayForm: parseName(p.person.name).displayForm,
      })),
    photos: media
      .filter((m) => m.eventId === event.id && m.type === "PHOTO")
      .map((m) => ({ id: m.id, title: m.title ?? m.filename })),
    documents: media
      .filter((m) => m.eventId === event.id && m.type !== "PHOTO")
      .map((m) => ({ id: m.id, title: m.title ?? m.filename })),
    sources: assertions
      .filter((a) => a.eventId === event.id)
      .map((a) => ({ id: a.id, label: a.value })),
    stories: stories
      .filter((s) => s.eventId === event.id)
      .map((s) => ({ id: s.id, title: s.title ?? "", body: s.body })),
  }));

  // Chronologie familiale : les événements des parents, conjoint(e)s et
  // enfants de la personne, à partir de sa propre naissance (avant, ce sont
  // des événements d'avant sa vie, hors sujet pour sa fiche).
  const relativeRefs = [...parents, ...spouses, ...children];
  const relativeIds = relativeRefs.map((r) => r.id);
  const relativeRefById = new Map(relativeRefs.map((r) => [r.id, r]));
  const personBirthYear = birthEvent?.date?.start?.year ?? birthEvent?.date?.end?.year;

  const relativeParticipations =
    relativeIds.length > 0 && personBirthYear !== undefined
      ? await prisma.eventParticipation.findMany({
          where: { personId: { in: relativeIds } },
          include: { event: true },
        })
      : [];

  const ownEventIds = new Set(events.map((e) => e.id));
  const relativeEventIds = [...new Set(relativeParticipations.map((p) => p.eventId))];
  // Le contenu ajouté sur l'événement d'un proche est rattaché à ce proche
  // (subjectId/personId = le proche, pas la personne consultée) : on le
  // requête séparément, par eventId, plutôt que de réutiliser
  // `media`/`assertions`/`stories` qui ne portent que sur cette personne.
  const [relativeMedia, relativeAssertions, relativeStories, relativeEventParticipants] =
    relativeEventIds.length > 0
      ? await Promise.all([
          prisma.media.findMany({ where: { eventId: { in: relativeEventIds } } }),
          prisma.assertion.findMany({ where: { eventId: { in: relativeEventIds } } }),
          prisma.story.findMany({ where: { eventId: { in: relativeEventIds } } }),
          prisma.eventParticipation.findMany({
            where: { eventId: { in: relativeEventIds } },
            include: { person: true },
          }),
        ])
      : [[], [], [], []];

  const relativeParticipantsByEvent = new Map<string, typeof relativeEventParticipants>();
  for (const p of relativeEventParticipants) {
    const list = relativeParticipantsByEvent.get(p.eventId) ?? [];
    list.push(p);
    relativeParticipantsByEvent.set(p.eventId, list);
  }

  const relativeChronologyEvents = relativeParticipations
    // Un événement partagé (ex. le mariage de la personne elle-même) est déjà
    // affiché comme son propre événement ; on ne le duplique pas ici.
    .filter((participation) => !ownEventIds.has(participation.eventId))
    .map((participation) => ({
      participation,
      date: isDateRange(participation.event.date) ? participation.event.date : undefined,
    }))
    .filter(({ date }) => {
      const year = date?.start?.year ?? date?.end?.year;
      return year !== undefined && personBirthYear !== undefined && year >= personBirthYear;
    })
    .map(({ participation, date }) => ({
      id: `${participation.eventId}-${participation.personId}`,
      eventId: participation.eventId,
      subjectId: participation.personId,
      type: participation.event.type,
      title: participation.event.title ?? undefined,
      date,
      relativePerson: relativeRefById.get(participation.personId),
      otherParticipants: (relativeParticipantsByEvent.get(participation.eventId) ?? [])
        .filter((p) => p.personId !== participation.personId)
        .map((p) => ({
          id: p.personId,
          slug: p.person.slug,
          displayForm: parseName(p.person.name).displayForm,
        })),
      photos: relativeMedia
        .filter((m) => m.eventId === participation.eventId && m.type === "PHOTO")
        .map((m) => ({ id: m.id, title: m.title ?? m.filename })),
      documents: relativeMedia
        .filter((m) => m.eventId === participation.eventId && m.type !== "PHOTO")
        .map((m) => ({ id: m.id, title: m.title ?? m.filename })),
      sources: relativeAssertions
        .filter((a) => a.eventId === participation.eventId)
        .map((a) => ({ id: a.id, label: a.value })),
      stories: relativeStories
        .filter((s) => s.eventId === participation.eventId)
        .map((s) => ({ id: s.id, title: s.title ?? "", body: s.body })),
    }));

  const allChronologyEvents = [...chronologyEvents, ...relativeChronologyEvents];

  const photoCount = media.filter((m) => m.type === "PHOTO").length;
  const documentCount = media.length - photoCount;
  const sourceSeen = new Set<string>();
  const sourceList: { id: string; title: string }[] = [];
  for (const a of assertions) {
    if (!sourceSeen.has(a.source.id)) {
      sourceSeen.add(a.source.id);
      sourceList.push({ id: a.source.id, title: a.source.title });
    }
  }
  const otherPersons = treeMemberships.map((m) => ({
    id: m.person.id,
    displayForm: parseName(m.person.name).displayForm,
  }));

  // La photo de profil est un choix explicite (voir PersonPortraitPicker),
  // jamais déduite automatiquement d'une photo ajoutée à un fait.
  const portrait = person.portraitMedia;
  const personPhotos = media.filter((m) => m.type === "PHOTO");

  const genderLabel =
    person.gender === "MALE"
      ? t.treeNew.genderMale
      : person.gender === "FEMALE"
        ? t.treeNew.genderFemale
        : person.gender === "NONBINARY"
          ? t.treeNew.genderNonbinary
          : t.treeNew.genderUnknown;

  const birthYear = birthEvent?.date?.start?.year;
  const deathYear = living ? undefined : deathEvent?.date?.start?.year;

  const treeBase = tree ? `/trees/${tree.slug}` : null;
  const treeTabs = treeBase
    ? [
        { href: treeBase, label: t.trees.overviewTitle },
        { href: `${treeBase}/tree`, label: t.trees.genealogyTitle },
        { href: `${treeBase}/people`, label: t.trees.personsTitle },
        { href: `${treeBase}/timeline`, label: t.events.timelineTitle },
        { href: `${treeBase}/media`, label: t.trees.mediaTitle },
        { href: `${treeBase}/places`, label: t.trees.placesTitle },
        { href: `${treeBase}/activity`, label: t.trees.activityTitle },
        { href: `${treeBase}/sources`, label: t.sources.treeSourcesTitle },
      ]
    : [];

  return (
    <section>
      {tree && treeHeader && (
        <>
          <TreeDetailHeader
            tree={tree}
            base={treeBase!}
            personCount={treeHeader.personCount}
            generations={treeHeader.generations}
            canManageMembers={treeHeader.canManageMembers}
            canDeleteTree={treeHeader.canDeleteTree}
          />
          <TreeTabs tabs={treeTabs} ariaLabel={t.trees.title} activeHref={`${treeBase}/people`} />
        </>
      )}

      <div className="person-summary">
        <div className="person-summary-sidebar">
          <Card className="person-summary-card" padded>
            {tree && (
              <div className="person-summary-root-star">
                <RootPersonStar
                  treeId={tree.id}
                  personId={person.id}
                  isRootPerson={tree.rootPersonId === person.id}
                />
              </div>
            )}
            <PersonPortraitPicker
              treeId={tree?.id ?? ""}
              personId={person.id}
              displayName={name.displayForm}
              portraitId={portrait?.id}
              photos={personPhotos.map((p) => ({ id: p.id, title: p.title ?? undefined }))}
              canEdit={treeHeader?.canEdit ?? false}
            />
            <h2 className="person-summary-name">{name.displayForm}</h2>
            {(birthYear || deathYear) && (
              <p className="person-summary-years">
                {birthYear ?? "?"} – {deathYear ?? (living ? "" : "?")}
              </p>
            )}
            {birthEvent?.place?.name && (
              <p className="person-summary-place">{birthEvent.place.name}</p>
            )}
            <Badge className="badge-neutral person-summary-gender-badge">{genderLabel}</Badge>
            {sosaNumber !== undefined && (
              <Badge className="person-summary-sosa-badge" data-testid="person-sosa-badge">
                {t.persons.sosaLabel.replace("{number}", String(sosaNumber))}
              </Badge>
            )}
          </Card>
        </div>

        <div className="person-summary-main">
          <Card padded>
            <div className="person-chronology-header">
              <h3 className="person-summary-card-title">
                <Info aria-hidden="true" />
                {t.persons.summaryInfoTitle}
              </h3>
              <EditPersonModal
                personId={person.id}
                givenNames={name.givenNames}
                surnameParts={name.surnameParts}
                prefix={name.prefix}
                suffix={name.suffix}
                gender={person.gender}
                living={living}
                birthDate={birthEvent?.date}
                birthPlace={birthEvent?.place?.name}
                deathDate={deathEvent?.date}
                deathPlace={deathEvent?.place?.name}
              />
            </div>
            <div className="person-info-grid">
              <div>
                <p className="person-info-item-label">{t.persons.summaryBirthDate}</p>
                <p className="person-info-item-value">
                  {birthEvent?.date ? formatDateValue(birthEvent.date.start ?? birthEvent.date.end!) : t.persons.missing}
                </p>
              </div>
              <div>
                <p className="person-info-item-label">{t.persons.summaryBirthPlace}</p>
                <p className="person-info-item-value">
                  {birthEvent?.place?.name ?? t.persons.missing}
                </p>
              </div>
              <div>
                <p className="person-info-item-label">{t.persons.summaryDeathDate}</p>
                <p className="person-info-item-value">
                  {deathEvent?.date
                    ? formatDateValue(deathEvent.date.start ?? deathEvent.date.end!)
                    : t.persons.missing}
                </p>
              </div>
              <div>
                <p className="person-info-item-label">{t.persons.summaryDeathPlace}</p>
                <p className="person-info-item-value">
                  {deathEvent?.place?.name ?? t.persons.missing}
                </p>
              </div>
              <div>
                <p className="person-info-item-label">{t.persons.summaryBurial}</p>
                <p className="person-info-item-value">
                  {burialEvent?.place?.name ?? t.persons.missing}
                </p>
              </div>
              <div>
                <p className="person-info-item-label">{t.persons.summaryProfession}</p>
                <p className="person-info-item-value">
                  {professionAssertion?.value ?? t.persons.missing}
                </p>
              </div>
            </div>
          </Card>

          <Card padded>
            <div className="person-chronology-header">
              <h3 className="person-summary-card-title">
                <Users aria-hidden="true" />
                {t.persons.summaryRelationsTitle}
              </h3>
              {tree ? (
                <AddRelationButton
                  treeId={tree.id}
                  person={{
                    id: person.id,
                    slug: person.slug,
                    displayForm: name.displayForm,
                    gender: person.gender,
                    givenNames: name.givenNames,
                    surnameParts: name.surnameParts,
                  }}
                  canAddSibling={parents.length > 0}
                  activeSpouseId={spouses[0]?.id}
                  isCenter={tree.rootPersonId === person.id}
                />
              ) : (
                <Button variant="accent-soft" disabled>
                  <CirclePlus aria-hidden="true" size={16} />
                  {t.persons.addRelationAction}
                </Button>
              )}
            </div>
            <RelationGroup label={t.persons.summaryParents} people={parents} empty={t.persons.summaryNoParents} />
            <RelationGroup label={t.persons.summarySpouse} people={spouses} empty={t.persons.summaryNoSpouse} />
            <RelationGroup label={t.persons.summaryChildren} people={children} empty={t.persons.summaryNoChildren} />
          </Card>

          {tree && (
            <PersonChronology
              treeId={tree.id}
              personId={person.id}
              personName={name.displayForm}
              events={allChronologyEvents}
              places={places.map((place) => ({ id: place.id, name: place.name }))}
              otherPersons={otherPersons}
              canEdit={treeHeader?.canEdit ?? false}
            />
          )}

          <Card padded>
            <div className="person-chronology-header">
              <h3 className="person-summary-card-title">
                <Images aria-hidden="true" />
                {t.persons.summaryContentTitle}
              </h3>
              {tree && treeHeader?.canEdit && (
                <AddContentButton
                  treeId={tree.id}
                  personId={person.id}
                  personName={name.displayForm}
                  events={allChronologyEvents}
                />
              )}
            </div>
            <div className="person-content-stats">
              <div className="person-content-stat">
                <p className="person-content-stat-value">{photoCount}</p>
                <p className="person-content-stat-label">{t.persons.summaryPhotos}</p>
              </div>
              <div className="person-content-stat">
                <p className="person-content-stat-value">{documentCount}</p>
                <p className="person-content-stat-label">{t.persons.summaryDocuments}</p>
              </div>
              <div className="person-content-stat">
                <p className="person-content-stat-value">{sourceList.length}</p>
                <p className="person-content-stat-label">{t.persons.summarySources}</p>
              </div>
            </div>
          </Card>

          <Card padded>
            <h3 className="person-summary-card-title">
              <BookOpen aria-hidden="true" />
              {t.persons.summarySourcesTitle}
            </h3>
            {sourceList.length === 0 ? (
              <p className="person-relations-empty">{t.persons.summarySourcesEmpty}</p>
            ) : (
              <ul className="person-sources-list">
                {sourceList.map((source) => (
                  <li key={source.id}>{source.title}</li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <h2 className="section-title">{t.sources.title}</h2>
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
          <p>{t.persons.noTree}</p>
        </div>
      )}

      <h2 className="section-title">{t.sources.assertionsTitle}</h2>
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
          <h2 className="section-title">{t.collaboration.commentsTitle}</h2>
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
    </section>
  );
}