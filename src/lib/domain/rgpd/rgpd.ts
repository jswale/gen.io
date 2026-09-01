// Durcissement RGPD (voir plan.md §12, itération 12).
// Droits : accès, rectification, effacement, portabilité. La suppression d'un
// compte ne supprime pas les données généalogiques partagées.

export type PortabilityData = {
  account: {
    email: string;
    displayName?: string | null;
    createdAt: string;
  };
  memberships: {
    treeId: string;
    treeName: string;
    role: string;
  }[];
};

/** Construit le payload de portabilité (export des données de l'utilisateur). */
export function buildPortability(payload: PortabilityData): string {
  return JSON.stringify(payload, null, 2);
}

/**
 * Décide si la suppression de compte peut être complète (aucune donnée
 * partagée) ou si elle doit être limitée au compte (les arbres restent).
 */
export function deletionStrategy(sharedTreeCount: number): {
  deleteTrees: boolean;
  reason: string;
} {
  if (sharedTreeCount === 0) {
    return {
      deleteTrees: true,
      reason: "Aucun arbre partagé : le compte et ses arbres peuvent être purgés.",
    };
  }
  return {
    deleteTrees: false,
    reason: "Arbres partagés : le compte est supprimé, les données généalogiques restent.",
  };
}