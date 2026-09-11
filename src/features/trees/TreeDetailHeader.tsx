import Link from "next/link";
import { getServerMessages } from "@/i18n/server";
import { TreeMoreMenu } from "@/features/trees/TreeMoreMenu";

/** En-tête commun aux pages liées à un arbre (onglets de l'arbre, fiche
 * personne, etc.) : retour, nom de l'arbre, statistiques et menu « … ».
 * Ne contient volontairement pas de bouton « Ajouter une personne » — cette
 * action reste propre à la vue d'ensemble de l'arbre. */
export async function TreeDetailHeader({
  tree,
  base,
  personCount,
  generations,
  canManageMembers,
  canDeleteTree,
}: {
  tree: { id: string; name: string };
  base: string;
  personCount: number;
  generations: number;
  canManageMembers: boolean;
  canDeleteTree: boolean;
}) {
  const t = await getServerMessages();

  return (
    <div className="tree-detail-header">
      <div className="tree-detail-heading">
        <Link href="/trees" className="tree-detail-back" aria-label={t.trees.title}>
          ←
        </Link>
        <div>
          <h1 className="page-title">{tree.name}</h1>
          <p className="tree-detail-meta">
            {t.trees.personCount.replace("{count}", String(personCount))}
            {generations > 0 &&
              ` · ${t.trees.generationCount.replace("{count}", String(generations))}`}
          </p>
        </div>
      </div>
      <div className="tree-detail-actions">
        <TreeMoreMenu
          treeId={tree.id}
          treeName={tree.name}
          base={base}
          canManageMembers={canManageMembers}
          canDeleteTree={canDeleteTree}
        />
      </div>
    </div>
  );
}
