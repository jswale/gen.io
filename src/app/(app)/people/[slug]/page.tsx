import Link from "next/link";
import { Info, Users, Images, BookOpen, CirclePlus, Network, MapPin, ListChecks, FileText } from "lucide-react";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getServerMessages } from "@/i18n/server";
import { notFound } from "next/navigation";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { can, PERMISSIONS, type TreeRole } from "@/lib/domain/permissions/permissions";
import { kinshipLabelFromGraph, loadKinshipGraph } from "@/lib/domain/genealogy/load-kinship";
import { resolveGenealogyCenter } from "@/lib/domain/genealogy/fetch-neighborhood";
import { parseName } from "@/lib/domain/names/persist";
import { CountryFlag } from "@/lib/domain/places/country-flag";
import { PlaceMatchBadge } from "@/features/places/PlaceMatchBadge";
import { simplifyPlaceName } from "@/lib/domain/places/simplify-name";
import { isDateRange, formatDateValue } from "@/lib/domain/dates/date";
import { isLiving } from "@/lib/domain/security/living";
import { EVENT_TYPES } from "@/lib/domain/events/event";
import { EVENT_TYPE_LABELS } from "@/lib/domain/events/event-labels";
import { ASSERTION_PREDICATES } from "@/lib/domain/sources/source";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import { Button } from "@/features/ui/Button";
import { RootPersonStar } from "@/features/persons/RootPersonStar";
import { EditPersonModal } from "@/features/persons/EditPersonModal";
import { MergePersonModal } from "@/features/persons/MergePersonModal";
import { PersonPortraitPicker } from "@/features/persons/PersonPortraitPicker";
import { PersonSummaryTabs } from "@/features/persons/PersonSummaryTabs";
import { AddRelationButton } from "@/features/persons/AddRelationButton";
import { PersonChronology } from "@/features/events/PersonChronology";
import { PersonPlacesMap } from "@/features/places/PersonPlacesMap";
import { AddContentButton } from "@/features/events/AddContentButton";
import { AssertionList } from "@/features/sources/AssertionList";
import { CommentSection } from "@/features/collaboration/CommentSection";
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

/** Années naissance-décès affichées sous le nom dans les puces de relation —
 * même format que `PersonChip`/`yearsOf` de l'arbre (`GenealogyPersonPanel`) :
 * "?" pour l'année manquante, rien du tout si aucune des deux n'est connue. */
function formatYears(birthYear?: number, deathYear?: number): string | null {
  if (birthYear === undefined && deathYear === undefined) return null;
  return `${birthYear ?? "?"} – ${deathYear ?? "?"}`;
}

/** Nom du lieu suivi du drapeau de son pays (déduit du géocodage) en
 * exposant, quand connu — même principe que sur la carte de chaleur des
 * lieux de l'arbre. Une correspondance de renommage suggérée par Nominatim,
 * non encore appliquée ni ignorée, s'affiche en icône cliquable pour
 * l'appliquer directement depuis la fiche personne. */
function PlaceValue({
  place,
}: {
  place:
    | {
        id: string;
        name: string;
        countryCode: string | null;
        normalizedName: string | null;
        normalizedNameDismissed: boolean;
      }
    | undefined;
}) {
  if (!place?.name) return null;
  const suggestion =
    place.normalizedName && place.normalizedName !== place.name && !place.normalizedNameDismissed
      ? place.normalizedName
      : null;
  return (
    <span className="place-value" title={place.name}>
      {simplifyPlaceName(place.name)}
      <CountryFlag countryCode={place.countryCode} className="place-value-flag" />
      {suggestion && <PlaceMatchBadge placeId={place.id} normalizedName={suggestion} />}
    </span>
  );
}

function RelationGroup({
  label,
  people,
  empty,
}: {
  label: string;
  people: { id: string; slug: string; displayForm: string; birthYear?: number; deathYear?: number }[];
  empty: string;
}) {
  return (
    <div className="person-relations-group">
      <p className="person-relations-group-label">{label}</p>
      {people.length === 0 ? (
        <p className="person-relations-empty">{empty}</p>
      ) : (
        <div className="person-relations-chips">
          {people.map((person) => {
            const years = formatYears(person.birthYear, person.deathYear);
            return (
              <Link key={person.id} href={`/people/${person.slug}`} className="person-relation-chip">
                <span
                  className="person-relation-chip-avatar"
                  style={{ background: `oklch(0.52 0.1 ${hueFromId(person.id)})` }}
                  aria-hidden="true"
                >
                  {initialsOf(person.displayForm)}
                </span>
                <span className="person-relation-chip-info">
                  <span className="person-relation-chip-name">{person.displayForm}</span>
                  {years && <span className="person-relation-chip-years">{years}</span>}
                </span>
              </Link>
            );
          })}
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

  let treeHeader: { canEdit: boolean; canMerge: boolean } | null = null;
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
    treeHeader = {
      canEdit: role ? can(role, PERMISSIONS.EDIT) : false,
      canMerge: role ? can(role, PERMISSIONS.DELETE) : false,
    };
  }

  // Numéro Sosa (voir `lib/domain/genealogy/sosa.ts`) : absent si la personne
  // n'est pas un ascendant direct de la personne centrale de l'arbre (ou si
  // aucune personne centrale n'est définie).
  const sosaNumber = tree
    ? (await loadTreeSosaNumbers(tree.id, tree.rootPersonId)).get(person.id)
    : undefined;

  // Lien de parenté avec la personne source de l'arbre (« Votre père »,
  // « Cousin germain »…), même calcul que le panneau latéral de l'arbre
  // (voir `GenealogyPersonPanel`/`kinship.ts`) — hors ascendance directe
  // (donc complémentaire du numéro Sosa ci-dessus), affiché sur la fiche
  // même sans y avoir ouvert l'arbre.
  let kinshipLabel: string | null = null;
  if (tree) {
    const genealogyCenterId = await resolveGenealogyCenter(tree.id, tree.rootPersonId);
    if (genealogyCenterId && genealogyCenterId !== person.id) {
      const graph = await loadKinshipGraph(tree.id);
      kinshipLabel = kinshipLabelFromGraph(graph, genealogyCenterId, person.id);
    }
  }

  const events = person.eventParticipations.map((p) => ({
    id: p.event.id,
    type: p.event.type,
    title: p.event.title ?? undefined,
    date: isDateRange(p.event.date) ? p.event.date : undefined,
    description: p.event.description ?? undefined,
    place: p.event.place,
  }));

  const eventIds = events.map((e) => e.id);

  // Lieux connus de la personne : uniquement ceux de ses propres événements
  // (pas ceux des proches, affichés dans la chronologie familiale). Pour
  // chaque lieu, on garde la liste de ses faits (type + date) à afficher
  // dans l'info-bulle de la carte, et l'ordre chronologique des lieux (à
  // partir des faits datés) pour tracer le trajet de vie sous forme de
  // flèches.
  type PersonPlaceEvent = { type: string; dateLabel?: string };
  const personPlacesById = new Map<
    string,
    { id: string; name: string; latitude: number | null; longitude: number | null; events: PersonPlaceEvent[] }
  >();
  const datedPlaceSequence: { placeId: string; year: number }[] = [];
  for (const event of events) {
    if (!event.place) continue;
    const entry = personPlacesById.get(event.place.id) ?? {
      id: event.place.id,
      name: event.place.name,
      latitude: event.place.latitude,
      longitude: event.place.longitude,
      events: [],
    };
    const typeLabel =
      event.type === EVENT_TYPES.CUSTOM_EVENT && event.title
        ? event.title
        : (EVENT_TYPE_LABELS[event.type] ?? event.type);
    entry.events.push({
      type: typeLabel,
      dateLabel: event.date ? formatDateValue(event.date.start ?? event.date.end!) : undefined,
    });
    personPlacesById.set(event.place.id, entry);

    const year = event.date?.start?.year ?? event.date?.end?.year;
    if (year !== undefined) datedPlaceSequence.push({ placeId: event.place.id, year });
  }
  const personPlaces = [...personPlacesById.values()];
  datedPlaceSequence.sort((a, b) => a.year - b.year);
  const personPlaceOrder: string[] = [];
  for (const { placeId } of datedPlaceSequence) {
    if (personPlaceOrder[personPlaceOrder.length - 1] !== placeId) personPlaceOrder.push(placeId);
  }

  const [places, assertions, media, stories, treeMemberships, ownParticipations] = tree
    ? await Promise.all([
        prisma.place.findMany({
          where: { treeId: tree.id },
          orderBy: { name: "asc" },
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
    : [[], [], [], [], [], []];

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

  type RelationRef = {
    id: string;
    slug: string;
    displayForm: string;
    gender: string;
    birthYear?: number;
    deathYear?: number;
  };
  const toRelationRef = (p: (typeof relationParticipations)[number]["relation"]["participations"][number]): RelationRef => ({
    id: p.person.id,
    slug: p.person.slug,
    displayForm: parseName(p.person.name).displayForm,
    gender: p.person.gender,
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

  // Années naissance/décès des proches (parents/conjoint(e)s/enfants),
  // affichées sous leur nom dans les puces de relation — même information que
  // celle déjà montrée sous chaque proche dans le panneau de l'arbre v3
  // (voir `PersonChip`/`yearsOf`, `GenealogyPersonPanel.tsx`).
  const relativeYearsById = new Map<string, { birthYear?: number; deathYear?: number }>();
  const relativeIdsForYears = [...new Set([...parents, ...spouses, ...children].map((r) => r.id))];
  if (relativeIdsForYears.length > 0) {
    const relativeBirthDeathEvents = await prisma.eventParticipation.findMany({
      where: {
        personId: { in: relativeIdsForYears },
        event: { type: { in: [EVENT_TYPES.BIRTH, EVENT_TYPES.DEATH] } },
      },
      include: { event: true },
    });
    for (const participation of relativeBirthDeathEvents) {
      if (!isDateRange(participation.event.date)) continue;
      const year = participation.event.date.start?.year ?? participation.event.date.end?.year;
      if (year === undefined) continue;
      const entry = relativeYearsById.get(participation.personId) ?? {};
      if (participation.event.type === EVENT_TYPES.BIRTH) entry.birthYear = year;
      if (participation.event.type === EVENT_TYPES.DEATH) entry.deathYear = year;
      relativeYearsById.set(participation.personId, entry);
    }
  }
  for (const ref of [...parents, ...spouses, ...children]) {
    Object.assign(ref, relativeYearsById.get(ref.id));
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
    place: event.place
      ? {
          id: event.place.id,
          name: event.place.name,
          normalizedName:
            event.place.normalizedName &&
            event.place.normalizedName !== event.place.name &&
            !event.place.normalizedNameDismissed
              ? event.place.normalizedName
              : null,
        }
      : undefined,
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
  const personDeathYear = living
    ? undefined
    : (deathEvent?.date?.start?.year ?? deathEvent?.date?.end?.year);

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
      if (year === undefined || personBirthYear === undefined) return false;
      if (year < personBirthYear) return false;
      if (personDeathYear !== undefined && year > personDeathYear) return false;
      return true;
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

  return (
    <section>
      {tree && (
        <nav className="person-breadcrumb" aria-label={t.persons.breadcrumbLabel}>
          <Link href={treeBase!} className="person-breadcrumb-link">
            {tree.name}
          </Link>
          <span className="person-breadcrumb-sep" aria-hidden="true">
            /
          </span>
          <span className="person-breadcrumb-current">{name.displayForm}</span>
        </nav>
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
              <p className="person-summary-place">
                <MapPin aria-hidden="true" size={13} />
                <PlaceValue place={birthEvent.place} />
              </p>
            )}
            <div className="person-summary-badges">
              <Badge className="badge-neutral person-summary-gender-badge">{genderLabel}</Badge>
              {sosaNumber !== undefined && (
                <Badge className="person-summary-sosa-badge" data-testid="person-sosa-badge">
                  {t.persons.sosaLabel.replace("{number}", String(sosaNumber))}
                </Badge>
              )}
            </div>
            {kinshipLabel && (
              <p className="person-summary-kinship" data-testid="person-kinship-label">
                {kinshipLabel}
              </p>
            )}
            {treeBase && (
              <>
                <div className="person-summary-divider" />
                <Link
                  href={`${treeBase}/tree?person=${person.slug}`}
                  className="btn btn-outline person-summary-view-in-tree"
                  data-testid="person-view-in-tree"
                >
                  <Network aria-hidden="true" size={16} />
                  {t.persons.viewInTreeAction}
                </Link>
              </>
            )}
          </Card>

          <Card className="person-summary-stats-card" padded>
            <h3 className="person-summary-card-title person-summary-card-title-compact">
              <Images aria-hidden="true" />
              {t.persons.summaryContentTitle}
            </h3>
            <div className="person-summary-stats">
              <div>
                <p className="person-summary-stat-value">{photoCount}</p>
                <p className="person-summary-stat-label">{t.persons.summaryPhotos}</p>
              </div>
              <div>
                <p className="person-summary-stat-value">{documentCount}</p>
                <p className="person-summary-stat-label">{t.persons.summaryDocuments}</p>
              </div>
              <div>
                <p className="person-summary-stat-value">{sourceList.length}</p>
                <p className="person-summary-stat-label">{t.persons.summarySources}</p>
              </div>
            </div>
          </Card>
        </div>

        <div className="person-summary-main">
          <PersonSummaryTabs
            overview={
              <div className="person-summary-tabpanel-stack">
                <Card padded>
                  <div className="person-chronology-header">
                    <h3 className="person-summary-card-title">
                      <Info aria-hidden="true" />
                      {t.persons.summaryInfoTitle}
                    </h3>
                    <div className="person-header-actions">
                      {tree && treeHeader?.canMerge && (
                        <MergePersonModal personId={person.id} treeId={tree.id} />
                      )}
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
                  </div>
                  <div className="person-info-grid">
                    <div>
                      <p className="person-info-item-label">{t.persons.summaryBirthDate}</p>
                      <p
                        className={
                          birthEvent?.date
                            ? "person-info-item-value"
                            : "person-info-item-value person-info-item-value-empty"
                        }
                      >
                        {birthEvent?.date ? formatDateValue(birthEvent.date.start ?? birthEvent.date.end!) : t.persons.missing}
                      </p>
                    </div>
                    <div>
                      <p className="person-info-item-label">{t.persons.summaryBirthPlace}</p>
                      <p
                        className={
                          birthEvent?.place?.name
                            ? "person-info-item-value"
                            : "person-info-item-value person-info-item-value-empty"
                        }
                      >
                        {birthEvent?.place?.name ? <PlaceValue place={birthEvent.place} /> : t.persons.missing}
                      </p>
                    </div>
                    <div>
                      <p className="person-info-item-label">{t.persons.summaryDeathDate}</p>
                      <p
                        className={
                          deathEvent?.date
                            ? "person-info-item-value"
                            : "person-info-item-value person-info-item-value-empty"
                        }
                      >
                        {deathEvent?.date
                          ? formatDateValue(deathEvent.date.start ?? deathEvent.date.end!)
                          : t.persons.missing}
                      </p>
                    </div>
                    <div>
                      <p className="person-info-item-label">{t.persons.summaryDeathPlace}</p>
                      <p
                        className={
                          deathEvent?.place?.name
                            ? "person-info-item-value"
                            : "person-info-item-value person-info-item-value-empty"
                        }
                      >
                        {deathEvent?.place?.name ? <PlaceValue place={deathEvent.place} /> : t.persons.missing}
                      </p>
                    </div>
                    <div>
                      <p className="person-info-item-label">{t.persons.summaryBurial}</p>
                      <p
                        className={
                          burialEvent?.place?.name
                            ? "person-info-item-value"
                            : "person-info-item-value person-info-item-value-empty"
                        }
                      >
                        {burialEvent?.place?.name ? <PlaceValue place={burialEvent.place} /> : t.persons.missing}
                      </p>
                    </div>
                    <div>
                      <p className="person-info-item-label">{t.persons.summaryProfession}</p>
                      <p
                        className={
                          professionAssertion?.value
                            ? "person-info-item-value"
                            : "person-info-item-value person-info-item-value-empty"
                        }
                      >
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
                          birthYear,
                          deathYear,
                        }}
                        hasFather={parents.some((parent) => parent.gender === "MALE")}
                        hasMother={parents.some((parent) => parent.gender === "FEMALE")}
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
              </div>
            }
            chronology={
              tree ? (
                <PersonChronology
                  treeId={tree.id}
                  personId={person.id}
                  personName={name.displayForm}
                  events={allChronologyEvents}
                  places={places.map((place) => ({ id: place.id, name: place.name }))}
                  otherPersons={otherPersons}
                  canEdit={treeHeader?.canEdit ?? false}
                />
              ) : (
                <p className="person-relations-empty">{t.persons.summarySourcesEmpty}</p>
              )
            }
            places={
              <div className="person-summary-tabpanel-stack">
                {tree && <PersonPlacesMap places={personPlaces} placeOrder={personPlaceOrder} />}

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
              </div>
            }
            sources={
              <div className="person-summary-tabpanel-stack">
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
                        <li key={source.id}>
                          <FileText aria-hidden="true" size={14} />
                          {source.title}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card padded>
                  <h3 className="person-summary-card-title">
                    <ListChecks aria-hidden="true" />
                    {t.sources.assertionsTitle}
                  </h3>
                  <AssertionList
                    subjectName={name.displayForm}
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
                </Card>
              </div>
            }
          />

          {tree && (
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
          )}
        </div>
      </div>
    </section>
  );
}