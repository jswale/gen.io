import Link from "next/link";
import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { Card } from "@/features/ui/Card";
import { EmptyState } from "@/features/ui/EmptyState";
import { ConfirmRelationButton } from "@/features/relations/ConfirmRelationButton";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";
import { parseName } from "@/lib/domain/names/persist";
import { can, PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { RELATION_CERTAINTY, RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";

export const dynamic = "force-dynamic";

export default async function RelationsToConfirmPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { tree, role } = await loadTreeDetailContext(slug);
  const canEdit = can(role, PERMISSIONS.EDIT);

  const relations = await prisma.relation.findMany({
    where: { treeId: tree.id, certainty: RELATION_CERTAINTY.UNKNOWN },
    include: {
      participations: {
        include: { person: { select: { id: true, slug: true, name: true } } },
        orderBy: { sequence: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <div className="tree-overview-head">
        <p className="tree-overview-subtitle">{t.trees.relationsToConfirmSubtitle}</p>
      </div>

      {relations.length === 0 ? (
        <EmptyState
          testId="empty-relations-to-confirm"
          title={t.trees.relationsToConfirmEmpty}
        />
      ) : (
        <ul className="relations-confirm-list" data-testid="relations-to-confirm-list">
          {relations.map((relation) => {
            const parents = relation.participations.filter((p) => p.role === RELATION_ROLES.PARENT);
            const children = relation.participations.filter((p) => p.role === RELATION_ROLES.CHILD);
            const spouses = relation.participations.filter((p) => p.role === RELATION_ROLES.SPOUSE);

            const typeLabel =
              relation.type === RELATION_TYPES.UNION
                ? t.trees.relationTypeUnion
                : relation.type === RELATION_TYPES.PARENT_CHILD
                  ? t.trees.relationTypeParentChild
                  : relation.type;

            return (
              <li key={relation.id}>
                <Card className="relations-confirm-card">
                  <div className="relations-confirm-card-head">
                    <span className="relations-confirm-type">{typeLabel}</span>
                    {canEdit && <ConfirmRelationButton relationId={relation.id} />}
                  </div>
                  {spouses.length > 0 && (
                    <PersonLinks people={spouses.map((p) => p.person)} />
                  )}
                  {(parents.length > 0 || children.length > 0) && (
                    <div className="relations-confirm-parent-child">
                      <div>
                        <span className="relations-confirm-role-label">
                          {t.trees.relationParentsLabel}
                        </span>
                        <PersonLinks people={parents.map((p) => p.person)} />
                      </div>
                      <div>
                        <span className="relations-confirm-role-label">
                          {t.trees.relationChildrenLabel}
                        </span>
                        <PersonLinks people={children.map((p) => p.person)} />
                      </div>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function PersonLinks({ people }: { people: { id: string; slug: string; name: unknown }[] }) {
  return (
    <span className="relations-confirm-people">
      {people.map((person, index) => (
        <span key={person.id}>
          <Link href={`/people/${person.slug}`} className="relations-confirm-person-link">
            {parseName(person.name).displayForm}
          </Link>
          {index < people.length - 1 ? ", " : ""}
        </span>
      ))}
    </span>
  );
}
