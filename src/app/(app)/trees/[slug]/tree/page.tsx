import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { parseName } from "@/lib/domain/names/persist";
import { extractEventYears } from "@/lib/domain/persons/event-years";
import { buildGenealogyForest, type GenealogyRelation } from "@/lib/domain/genealogy/tree";
import { GenealogyTreeLoader } from "@/features/genealogy/GenealogyTreeLoader";
import { FamilyChart } from "@/features/genealogy/FamilyChart";
import { GenealogyTreeDagre } from "@/features/genealogy/GenealogyTreeDagre";
import { GenealogyTreeRelativesTree } from "@/features/genealogy/GenealogyTreeRelativesTree";
import {
  fetchGenealogyNeighborhood,
  resolveGenealogyCenter,
} from "@/lib/domain/genealogy/fetch-neighborhood";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreeGenealogyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { tree } = await loadTreeDetailContext(slug);

  // Chargement borné de l'arbre généalogique (itération 15) : seules
  // quelques générations (n-2/n+2) autour de la personne centrale sont
  // chargées ici, le reste étant chargé de façon asynchrone au clic sur un
  // bloc en bordure (voir GenealogyTreeLoader).
  const genealogyCenterId = await resolveGenealogyCenter(tree.id, tree.rootPersonId);
  const initialNeighborhood = genealogyCenterId
    ? await fetchGenealogyNeighborhood(tree.id, genealogyCenterId, 2, 2)
    : { centerId: null, persons: [], relations: [], boundary: {}, totalPersons: 0 };

  const [memberships, relations] = await Promise.all([
    prisma.membership.findMany({
      where: { treeId: tree.id },
      include: {
        person: { include: { eventParticipations: { include: { event: true } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.relation.findMany({
      where: { treeId: tree.id },
      include: {
        participations: { include: { person: true }, orderBy: { sequence: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const persons = memberships.map((m) => {
    const name = parseName(m.person.name);
    const { birthYear, deathYear } = extractEventYears(m.person.eventParticipations);
    return {
      id: m.person.id,
      slug: m.person.slug,
      displayForm: name.displayForm,
      givenNames: name.givenNames,
      surnameParts: name.surnameParts,
      gender: m.person.gender,
      birthYear,
      deathYear,
    };
  });

  const genealogyRelations: GenealogyRelation[] = relations.map((r) => ({
    id: r.id,
    type: r.type,
    participations: r.participations.map((p) => ({
      personId: p.personId,
      role: p.role,
    })),
  }));

  const genealogyForest = buildGenealogyForest(persons, genealogyRelations);

  return (
    <>
      <h2 className="section-title tree-tab-title">{t.trees.genealogyTitle}</h2>
      <GenealogyTreeLoader treeId={tree.id} initial={initialNeighborhood} />

      <details className="tree-dev-tools">
        <summary>{t.trees.devToolsTitle}</summary>

        <h2 className="section-title">{t.trees.familyChartComparisonTitle}</h2>
        <p className="page-subtitle">{t.trees.familyChartComparisonSubtitle}</p>
        <FamilyChart forest={genealogyForest} />

        <h2 className="section-title">{t.trees.dagreComparisonTitle}</h2>
        <p className="page-subtitle">{t.trees.dagreComparisonSubtitle}</p>
        <GenealogyTreeDagre forest={genealogyForest} />

        <h2 className="section-title">{t.trees.relativesTreeComparisonTitle}</h2>
        <p className="page-subtitle">{t.trees.relativesTreeComparisonSubtitle}</p>
        <GenealogyTreeRelativesTree forest={genealogyForest} />
      </details>
    </>
  );
}
