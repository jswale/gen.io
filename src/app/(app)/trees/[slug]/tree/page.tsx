import { getServerMessages } from "@/i18n/server";
import { GenealogyTreeLoader } from "@/features/genealogy-v3/GenealogyTreeLoader";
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

  return (
    <>
      <h2 className="section-title tree-tab-title">{t.trees.genealogyTitle}</h2>
      <GenealogyTreeLoader treeId={tree.id} initial={initialNeighborhood} />
    </>
  );
}
