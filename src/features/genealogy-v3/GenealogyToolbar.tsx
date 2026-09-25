"use client";

// Toolbar de l'arbre (sélecteur d'arbre, compteurs, recherche), extraite de
// `GenealogyTreeLoader` pour être réutilisée par `GenealogyPageNav` sur les
// autres pages de la section arbre — demande utilisateur (même toolbar
// partout, pas seulement sur la page Arbre). `leading`/`trailing` couvrent
// ce qui reste propre au canevas (bouton chevron du panneau latéral, réglage
// du mode de clic) : `undefined` sur les autres pages, qui n'en ont pas
// besoin.

import type { ReactNode } from "react";
import { GenealogyTreeSwitcher } from "./GenealogyTreeSwitcher";
import { GenealogyTreeSearch } from "./GenealogyTreeSearch";

export function GenealogyToolbar({
  treeId,
  treeName,
  personCountLabel,
  generationLabel,
  onSearchSelect,
  leading,
  trailing,
}: {
  treeId: string;
  treeName: string;
  personCountLabel: string;
  generationLabel?: string;
  onSearchSelect: (personId: string, slug: string, label: string) => void;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="genealogy-toolbar">
      <div className="genealogy-toolbar-left">
        {leading}
        <GenealogyTreeSwitcher currentTreeId={treeId} currentTreeName={treeName} />
        <span className="genealogy-person-count" data-testid="genealogy-person-count">
          {personCountLabel}
        </span>
        {generationLabel && (
          <span className="genealogy-generation-count" data-testid="genealogy-generation-count">
            {generationLabel}
          </span>
        )}
      </div>
      <div className="genealogy-toolbar-right">
        <GenealogyTreeSearch treeId={treeId} onSelect={onSearchSelect} />
        {trailing}
      </div>
    </div>
  );
}
