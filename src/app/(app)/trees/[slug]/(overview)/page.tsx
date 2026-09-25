import Link from "next/link";
import { Users, GitBranch, Heart, Images, FileText, Network, ListChecks, Hourglass } from "lucide-react";
import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { Card } from "@/features/ui/Card";
import { EVENT_TYPES } from "@/lib/domain/events/event";
import { GENDERS } from "@/lib/domain/persons/gender";
import { RELATION_CERTAINTY, RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import {
  fetchGenealogyNeighborhood,
  resolveGenealogyCenter,
} from "@/lib/domain/genealogy/fetch-neighborhood";
import { loadTreeDetailContext, loadTreeHeaderStats } from "@/lib/domain/trees/tree-detail-context";
import { extractEventYears } from "@/lib/domain/persons/event-years";
import { parseName } from "@/lib/domain/names/persist";
import { kinshipLabelFromGraph, loadKinshipGraph } from "@/lib/domain/genealogy/load-kinship";

export const dynamic = "force-dynamic";

export default async function TreeOverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ merged?: string; updated?: string; added?: string }>;
}) {
  const { slug } = await params;
  const { merged, updated, added } = await searchParams;
  const t = await getServerMessages();
  const { session, tree } = await loadTreeDetailContext(slug);
  const base = `/trees/${slug}`;

  const [
    { personCount, generations },
    familyCount,
    photoCount,
    documentCount,
    personsForCompletion,
    relationsToConfirmCount,
    placesWithSuggestion,
    genealogyCenterId,
    personsWithBirth,
  ] = await Promise.all([
    loadTreeHeaderStats(tree.id),
    prisma.relation.count({ where: { treeId: tree.id, type: RELATION_TYPES.UNION } }),
    prisma.media.count({ where: { treeId: tree.id, type: "PHOTO" } }),
    prisma.media.count({ where: { treeId: tree.id, type: { not: "PHOTO" } } }),
    prisma.person.findMany({
      where: { memberships: { some: { treeId: tree.id } } },
      select: {
        id: true,
        gender: true,
        eventParticipations: {
          where: { event: { type: EVENT_TYPES.BIRTH } },
          select: { id: true },
          take: 1,
        },
      },
    }),
    prisma.relation.count({
      where: { treeId: tree.id, certainty: RELATION_CERTAINTY.UNKNOWN },
    }),
    prisma.place.findMany({
      where: { treeId: tree.id, normalizedNameDismissed: false, normalizedName: { not: null } },
      select: { name: true, normalizedName: true },
    }),
    resolveGenealogyCenter(tree.id, tree.rootPersonId),
    prisma.person.findMany({
      where: { memberships: { some: { treeId: tree.id } } },
      select: {
        id: true,
        slug: true,
        name: true,
        eventParticipations: {
          where: { event: { type: EVENT_TYPES.BIRTH } },
          select: { event: { select: { type: true, date: true } } },
        },
      },
    }),
  ]);

  const placesToValidateCount = placesWithSuggestion.filter(
    (place) => place.normalizedName !== place.name,
  ).length;

  const missingBirthCount = personsForCompletion.filter(
    (p) => p.eventParticipations.length === 0,
  ).length;
  const missingGenderCount = personsForCompletion.filter(
    (p) => p.gender === GENDERS.UNKNOWN,
  ).length;

  const completionItems: { key: string; label: string; href?: string }[] = [
    missingBirthCount > 0 && {
      key: "birth",
      label: t.trees.completionMissingBirth.replace("{count}", String(missingBirthCount)),
    },
    missingGenderCount > 0 && {
      key: "gender",
      label: t.trees.completionMissingGender.replace("{count}", String(missingGenderCount)),
    },
    relationsToConfirmCount > 0 && {
      key: "relations",
      label: t.trees.completionRelationsToConfirm.replace("{count}", String(relationsToConfirmCount)),
      href: `${base}/relations-to-confirm`,
    },
    placesToValidateCount > 0 && {
      key: "places",
      label: t.trees.completionPlacesToValidate.replace("{count}", String(placesToValidateCount)),
      href: `${base}/places`,
    },
  ].filter((item): item is { key: string; label: string; href?: string } => Boolean(item));

  // Aperçu compact de l'entourage direct de la personne centrale (parents,
  // conjoint·es, enfants) — dérivé du même voisinage borné n-1/n+1 que
  // l'onglet « Arbre », sans reconstruire la forêt complète.
  const neighborhood = genealogyCenterId
    ? await fetchGenealogyNeighborhood(tree.id, genealogyCenterId, 1, 1)
    : null;
  const personById = new Map((neighborhood?.persons ?? []).map((p) => [p.id, p]));
  const spouseIds = new Set<string>();
  for (const relation of neighborhood?.relations ?? []) {
    if (relation.type !== RELATION_TYPES.UNION) continue;
    const involvesCenter = relation.participations.some((p) => p.personId === genealogyCenterId);
    if (involvesCenter) {
      for (const p of relation.participations) {
        if (p.personId !== genealogyCenterId) spouseIds.add(p.personId);
      }
    }
  }

  // Les parents affichés sont ceux de la personne centrale ou, à défaut (si
  // elle n'a aucun parent connu), ceux de son ou sa conjoint·e — pour
  // maximiser les chances de montrer une lignée complète avec des données
  // réelles plutôt que de laisser la rangée vide.
  const coupleIds = new Set<string>(genealogyCenterId ? [genealogyCenterId] : []);
  for (const spouseId of spouseIds) coupleIds.add(spouseId);

  const parentIds = new Set<string>();
  const childIds = new Set<string>();
  for (const relation of neighborhood?.relations ?? []) {
    if (relation.type !== RELATION_TYPES.PARENT_CHILD) continue;
    const childParticipantIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.CHILD)
      .map((p) => p.personId);
    const parentParticipantIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.PARENT)
      .map((p) => p.personId);
    if (childParticipantIds.some((id) => coupleIds.has(id))) {
      for (const id of parentParticipantIds) parentIds.add(id);
    }
    if (parentParticipantIds.some((id) => coupleIds.has(id))) {
      for (const id of childParticipantIds) childIds.add(id);
    }
  }
  const centerPerson = genealogyCenterId ? personById.get(genealogyCenterId) : undefined;

  // Personnes la plus ancienne (année de naissance la plus basse) et la plus
  // jeune (année de naissance la plus haute) de l'arbre, pour un aperçu rapide
  // de l'étendue générationnelle sans avoir à ouvrir l'arbre complet.
  const birthYearsByPerson = personsWithBirth
    .map((p) => ({
      id: p.id,
      slug: p.slug,
      displayForm: parseName(p.name).displayForm,
      birthYear: extractEventYears(p.eventParticipations).birthYear,
    }))
    .filter(
      (p): p is typeof p & { birthYear: number } => p.birthYear !== undefined,
    );
  const oldestPerson = birthYearsByPerson.reduce<(typeof birthYearsByPerson)[number] | undefined>(
    (oldest, p) => (!oldest || p.birthYear < oldest.birthYear ? p : oldest),
    undefined,
  );
  const youngestPerson = birthYearsByPerson.reduce<(typeof birthYearsByPerson)[number] | undefined>(
    (youngest, p) => (!youngest || p.birthYear > youngest.birthYear ? p : youngest),
    undefined,
  );

  // Lien de parenté entre ces deux personnes et la personne source de
  // l'arbre (même racine que la numérotation Sosa — voir `kinship.ts`).
  const kinshipGraph = genealogyCenterId ? await loadKinshipGraph(tree.id) : null;
  const kinshipLabelOf = (personId: string | undefined) =>
    kinshipGraph && genealogyCenterId && personId
      ? kinshipLabelFromGraph(kinshipGraph, genealogyCenterId, personId)
      : null;
  const oldestPersonKinship = kinshipLabelOf(oldestPerson?.id);
  const youngestPersonKinship = kinshipLabelOf(youngestPerson?.id);

  return (
    <>
      {merged === "1" && (
        <p role="status" className="status-msg status-success">
          {t.gedcomMerge.appliedMessage
            .replace("{updated}", updated ?? "0")
            .replace("{added}", added ?? "0")}
        </p>
      )}

      <div className="tree-overview-head">
        <p className="tree-overview-subtitle">{t.trees.overviewSubtitle}</p>
      </div>

      <div className="tree-stat-grid">
        <div className="tree-stat-card">
          <Users className="tree-stat-icon" aria-hidden="true" size={20} />
          <div className="tree-stat-value">{personCount}</div>
          <div className="tree-stat-label">{t.trees.personsTitle}</div>
        </div>
        <div className="tree-stat-card">
          <GitBranch className="tree-stat-icon" aria-hidden="true" size={20} />
          <div className="tree-stat-value">{generations}</div>
          <div className="tree-stat-label">{t.trees.generationsLabel}</div>
        </div>
        <div className="tree-stat-card">
          <Heart className="tree-stat-icon" aria-hidden="true" size={20} />
          <div className="tree-stat-value">{familyCount}</div>
          <div className="tree-stat-label">{t.trees.familiesLabel}</div>
        </div>
        <div className="tree-stat-card">
          <Images className="tree-stat-icon" aria-hidden="true" size={20} />
          <div className="tree-stat-value">{photoCount}</div>
          <div className="tree-stat-label">{t.trees.photosLabel}</div>
        </div>
        <div className="tree-stat-card">
          <FileText className="tree-stat-icon" aria-hidden="true" size={20} />
          <div className="tree-stat-value">{documentCount}</div>
          <div className="tree-stat-label">{t.trees.documentsLabel}</div>
        </div>
      </div>

      <div className="tree-overview-columns">
        <div className="tree-overview-col">
          <Card>
            <div className="tree-overview-card-title">
              <Network className="tree-overview-card-icon" aria-hidden="true" size={18} />
              {t.trees.previewTitle}
            </div>
            {centerPerson ? (
              <div className="tree-preview-rows">
                {parentIds.size > 0 && (
                  <div className="tree-preview-row">
                    {[...parentIds].map((id) => (
                      <span key={id} className="tree-preview-pill">
                        {personById.get(id)?.displayForm}
                      </span>
                    ))}
                  </div>
                )}
                {parentIds.size > 0 && <div className="tree-preview-divider" />}
                <div className="tree-preview-row">
                  <span className="tree-preview-center">{centerPerson.displayForm}</span>
                  {[...spouseIds].map((id) => (
                    <span key={id} className="tree-preview-pill">
                      {personById.get(id)?.displayForm}
                    </span>
                  ))}
                </div>
                {childIds.size > 0 && <div className="tree-preview-divider" />}
                {childIds.size > 0 && (
                  <div className="tree-preview-row">
                    {[...childIds].map((id) => (
                      <span key={id} className="tree-preview-pill">
                        {personById.get(id)?.displayForm}
                      </span>
                    ))}
                  </div>
                )}
                <Link href={`${base}/tree`} className="btn btn-primary tree-preview-explore">
                  {t.trees.exploreTree} →
                </Link>
              </div>
            ) : (
              <p className="tree-overview-card-subtitle">{t.trees.previewEmpty}</p>
            )}
          </Card>

          <Card>
            <div className="tree-overview-card-title">
              <ListChecks className="tree-overview-card-icon" aria-hidden="true" size={18} />
              {t.trees.completionTitle}
            </div>
            <p className="tree-overview-card-subtitle">{t.trees.completionSubtitle}</p>
            {completionItems.length > 0 ? (
              <ul className="tree-completion-list">
                {completionItems.map((item) => (
                  <li key={item.key} className="tree-completion-item">
                    <span className="tree-completion-dot" aria-hidden="true" />
                    {item.href ? <Link href={item.href}>{item.label}</Link> : item.label}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="tree-overview-card-subtitle">{t.trees.completionDone}</p>
            )}
          </Card>
        </div>

        <div className="tree-overview-col">
          {(oldestPerson || youngestPerson) && (
            <Card>
              <div className="tree-overview-card-title">
                <Hourglass className="tree-overview-card-icon" aria-hidden="true" size={18} />
                {t.trees.extremesTitle}
              </div>
              <div className="tree-extremes-grid">
                {oldestPerson && (
                  <Link href={`/people/${oldestPerson.slug}`} className="tree-extremes-item">
                    <div className="tree-extremes-label">{t.trees.extremesOldest}</div>
                    <div className="tree-extremes-name">{oldestPerson.displayForm}</div>
                    <div className="tree-extremes-year">{oldestPerson.birthYear}</div>
                    {oldestPersonKinship && (
                      <div className="tree-extremes-kinship">{oldestPersonKinship}</div>
                    )}
                  </Link>
                )}
                {youngestPerson && (
                  <Link href={`/people/${youngestPerson.slug}`} className="tree-extremes-item">
                    <div className="tree-extremes-label">{t.trees.extremesYoungest}</div>
                    <div className="tree-extremes-name">{youngestPerson.displayForm}</div>
                    <div className="tree-extremes-year">{youngestPerson.birthYear}</div>
                    {youngestPersonKinship && (
                      <div className="tree-extremes-kinship">{youngestPersonKinship}</div>
                    )}
                  </Link>
                )}
              </div>
            </Card>
          )}

        </div>
      </div>
    </>
  );
}
