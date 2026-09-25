import { GenealogyTreeLoader } from "@/features/genealogy-v3/GenealogyTreeLoader";
import {
  fetchGenealogyNeighborhood,
  resolveGenealogyCenter,
} from "@/lib/domain/genealogy/fetch-neighborhood";
import { loadTreeDetailContext, loadTreeHeaderStats } from "@/lib/domain/trees/tree-detail-context";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export default async function TreeGenealogyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ person?: string }>;
}) {
  const { slug } = await params;
  const { person: personSlug } = await searchParams;
  const { tree, canManageMembers } = await loadTreeDetailContext(slug);

  // Chargement borné de l'arbre généalogique (itération 15) : seules
  // quelques générations (n-2/n+2) autour de la personne centrale sont
  // chargées ici, le reste étant chargé de façon asynchrone au clic sur un
  // bloc en bordure (voir GenealogyTreeLoader) — un chargement complet
  // (`fetchEntireGenealogy`) est bien trop coûteux pour les grands arbres
  // (des centaines de personnes) et bloque le rendu. Une personne peut être
  // demandée explicitement comme centre via `?person=<slug>` (lien « Voir
  // dans l'arbre » depuis sa fiche détail, ou changement d'arbre via le
  // sélecteur de la toolbar) — sinon, centre par défaut de l'arbre.
  const requestedCenterId = personSlug
    ? (
        await prisma.person.findFirst({
          where: { slug: personSlug, memberships: { some: { treeId: tree.id } } },
          select: { id: true },
        })
      )?.id ?? null
    : null;
  const genealogyCenterId =
    requestedCenterId ?? (await resolveGenealogyCenter(tree.id, tree.rootPersonId));
  const [initialNeighborhood, { generations }] = await Promise.all([
    genealogyCenterId
      ? fetchGenealogyNeighborhood(tree.id, genealogyCenterId, 2, 2)
      : Promise.resolve({ centerId: null, persons: [], relations: [], boundary: {}, totalPersons: 0 }),
    loadTreeHeaderStats(tree.id),
  ]);

  return (
    <GenealogyTreeLoader
      treeId={tree.id}
      treeSlug={slug}
      treeName={tree.name}
      generations={generations}
      initial={initialNeighborhood}
      canManageMembers={canManageMembers}
    />
  );
}
