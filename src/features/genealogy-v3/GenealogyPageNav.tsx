"use client";

// Navigation commune aux pages de la section arbre autres que la page Arbre
// elle-même (voir `(overview)/layout.tsx`) : même toolbar (sélecteur
// d'arbre, compteurs, recherche) et même sous-menu que sur la page Arbre,
// en pleine largeur comme elle — demande utilisateur.
// Contrairement à la toolbar de la page Arbre, il n'y a ici ni panneau
// latéral (pas de canevas à replier) ni réglage du mode de clic ; la
// recherche navigue donc directement vers la page Arbre, centrée sur la
// personne choisie, plutôt que de changer un pivot déjà affiché sur place.
//
// Pleine largeur via `marginLeft`/`width` mesurés en JS (pas la technique
// CSS `100vw`/`-50vw` utilisée par `.genealogy-loader`) : ces pages ont un
// ascenseur vertical (contenu plus grand que l'écran), et `100vw` inclut sa
// largeur dans la plupart des navigateurs alors que `clientWidth`/
// `getBoundingClientRect` non — l'écart (~la largeur de l'ascenseur)
// décalait le sous-menu de quelques pixels et laissait un filet d'espace
// sur le bord droit, perceptible au raz de la toolbar générale au-dessus.
// Mesurer directement le décalage réel du conteneur par rapport à la
// fenêtre évite ce biais quel que soit le navigateur/OS.

import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { GenealogyToolbar } from "./GenealogyToolbar";
import { GenealogySubmenu } from "./GenealogySubmenu";
import { messages } from "@/i18n/messages";

export function GenealogyPageNav({
  treeId,
  treeSlug,
  treeName,
  personCount,
  generations,
  canManageMembers,
}: {
  treeId: string;
  treeSlug: string;
  treeName: string;
  personCount: number;
  generations: number;
  canManageMembers?: boolean;
}) {
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [bleed, setBleed] = useState<{ marginLeft: number; width: number } | null>(null);

  useLayoutEffect(() => {
    function measure() {
      const parent = wrapperRef.current?.parentElement;
      if (!parent) return;
      setBleed({
        marginLeft: -parent.getBoundingClientRect().left,
        width: document.documentElement.clientWidth,
      });
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  return (
    <div
      ref={wrapperRef}
      className="genealogy-page-nav"
      style={bleed ? { marginLeft: bleed.marginLeft, width: bleed.width } : undefined}
    >
      <GenealogyToolbar
        treeId={treeId}
        treeName={treeName}
        personCountLabel={messages.trees.personCount.replace("{count}", String(personCount))}
        generationLabel={
          generations > 0
            ? messages.trees.generationCount.replace("{count}", String(generations))
            : undefined
        }
        onSearchSelect={(_personId, slug) =>
          router.push(`/trees/${treeSlug}/tree?person=${slug}`)
        }
      />
      <GenealogySubmenu treeSlug={treeSlug} canManageMembers={canManageMembers} />
    </div>
  );
}
