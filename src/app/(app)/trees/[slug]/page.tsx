import Link from "next/link";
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

export const dynamic = "force-dynamic";

function initialsOf(user: { displayName: string | null; email: string }): string {
  if (user.displayName) {
    return user.displayName
      .split(" ")
      .map((word) => word[0] ?? "")
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }
  return user.email.slice(0, 2).toUpperCase();
}

export default async function TreeOverviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { session, tree, canManageMembers } = await loadTreeDetailContext(slug);
  const base = `/trees/${slug}`;

  const [
    { personCount, generations },
    familyCount,
    photoCount,
    documentCount,
    personsForCompletion,
    relationsToConfirmCount,
    activities,
    genealogyCenterId,
  ] = await Promise.all([
    loadTreeHeaderStats(tree.id),
    prisma.relation.count({ where: { treeId: tree.id, type: RELATION_TYPES.UNION } }),
    prisma.media.count({ where: { treeId: tree.id, type: "PHOTO" } }),
    prisma.media.count({ where: { treeId: tree.id, type: { not: "PHOTO" } } }),
    prisma.person.findMany({
      where: { memberships: { some: { treeId: tree.id } } },
      select: {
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
    prisma.activity.findMany({
      where: { treeId: tree.id },
      include: { actor: { select: { displayName: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    resolveGenealogyCenter(tree.id, tree.rootPersonId),
  ]);

  const missingBirthCount = personsForCompletion.filter(
    (p) => p.eventParticipations.length === 0,
  ).length;
  const missingGenderCount = personsForCompletion.filter(
    (p) => p.gender === GENDERS.UNKNOWN,
  ).length;

  const completionItems = [
    missingBirthCount > 0 && t.trees.completionMissingBirth.replace("{count}", String(missingBirthCount)),
    missingGenderCount > 0 && t.trees.completionMissingGender.replace("{count}", String(missingGenderCount)),
    relationsToConfirmCount > 0 &&
      t.trees.completionRelationsToConfirm.replace("{count}", String(relationsToConfirmCount)),
  ].filter((item): item is string => Boolean(item));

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

  return (
    <>
      <div className="tree-overview-head">
        <p className="tree-overview-subtitle">{t.trees.overviewSubtitle}</p>
        <div className="tree-overview-actions">
          <Link href={`${base}/people`} className="btn btn-outline">
            {t.persons.addTitle}
          </Link>
          {canManageMembers && (
            <Link href={`${base}/members`} className="btn btn-outline">
              {t.members.inviteAction}
            </Link>
          )}
        </div>
      </div>

      <div className="tree-stat-grid">
        <div className="tree-stat-card">
          <div className="tree-stat-value">{personCount}</div>
          <div className="tree-stat-label">{t.trees.personsTitle}</div>
        </div>
        <div className="tree-stat-card">
          <div className="tree-stat-value">{generations}</div>
          <div className="tree-stat-label">{t.trees.generationsLabel}</div>
        </div>
        <div className="tree-stat-card">
          <div className="tree-stat-value">{familyCount}</div>
          <div className="tree-stat-label">{t.trees.familiesLabel}</div>
        </div>
        <div className="tree-stat-card">
          <div className="tree-stat-value">{photoCount}</div>
          <div className="tree-stat-label">{t.trees.photosLabel}</div>
        </div>
        <div className="tree-stat-card">
          <div className="tree-stat-value">{documentCount}</div>
          <div className="tree-stat-label">{t.trees.documentsLabel}</div>
        </div>
      </div>

      <div className="tree-overview-columns">
        <div className="tree-overview-col">
          <Card>
            <div className="tree-overview-card-title">{t.trees.previewTitle}</div>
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
            <div className="tree-overview-card-title">{t.trees.completionTitle}</div>
            <p className="tree-overview-card-subtitle">{t.trees.completionSubtitle}</p>
            {completionItems.length > 0 ? (
              <ul className="tree-completion-list">
                {completionItems.map((item) => (
                  <li key={item} className="tree-completion-item">
                    <span className="tree-completion-dot" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="tree-overview-card-subtitle">{t.trees.completionDone}</p>
            )}
          </Card>
        </div>

        <div className="tree-overview-col">
          <Card>
            <div className="tree-overview-card-title">{t.collaboration.activityTitle}</div>
            {activities.length > 0 ? (
              <ul className="tree-activity-list">
                {activities.map((activity) => (
                  <li key={activity.id} className="tree-activity-item">
                    <span className="tree-activity-avatar" aria-hidden="true">
                      {initialsOf(activity.actor)}
                    </span>
                    <div>
                      <div className="tree-activity-text">
                        {activity.type} —{" "}
                        {t.collaboration.actorOn.replace(
                          "{actor}",
                          activity.actor.displayName ?? activity.actor.email,
                        )}
                      </div>
                      <div className="tree-activity-time">
                        {activity.createdAt.toLocaleDateString(session.user.language)}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="tree-overview-card-subtitle">{t.collaboration.activityEmpty}</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
