"use client";

// Rendu de comparaison : la même forêt généalogique complète, positionnée
// par `relatives-tree`/`react-family-tree` — bibliothèque spécifiquement
// conçue pour les arbres généalogiques (fratrie, conjoints multiples,
// remariages), contrairement à dagre (graphe générique) ou family-chart
// (limité à l'ascendance/descendance d'une seule "main person"). Voir
// `relatives-tree-data.ts` pour la conversion et `roadmap.md` (itération
// 16f) pour le contexte de cette comparaison.

import type { CSSProperties } from "react";
import Link from "next/link";
import ReactFamilyTree from "react-family-tree";
import type { ExtNode, Node as RelativesNode } from "relatives-tree/lib/types";
import { Mars, Venus, User } from "lucide-react";
import { messages } from "@/i18n/messages";
import { NODE_HEIGHT, NODE_WIDTH } from "@/lib/domain/genealogy/layout";
import { toRelativesTreeNodes } from "@/lib/domain/genealogy/relatives-tree-data";
import type { GenealogyFamily, GenealogyPerson } from "@/lib/domain/genealogy/tree";

/** Toutes les personnes de la forêt (y compris les pivots "elsewhere", déjà
 * rendus ailleurs dans la forêt maison mais qui ont bien leur propre nœud
 * ici) — nécessaire pour résoudre le nom/genre affiché à partir du seul id
 * fourni par `ExtNode`. */
function collectPersons(forest: GenealogyFamily[]): Map<string, GenealogyPerson> {
  const byId = new Map<string, GenealogyPerson>();
  const visit = (families: GenealogyFamily[]): void => {
    for (const family of families) {
      for (const adult of family.adults) byId.set(adult.id, adult);
      for (const child of family.children) {
        if (child.kind !== "elsewhere") byId.set(child.person.id, child.person);
      }
      visit(family.parents.map((ref) => ref.family));
      visit(family.children.filter((c) => c.kind === "family").map((c) => c.family));
    }
  };
  visit(forest);
  return byId;
}

function PersonCard({ person, style }: { person: GenealogyPerson; style: CSSProperties }) {
  const Icon = person.gender === "MALE" ? Mars : person.gender === "FEMALE" ? Venus : User;
  const sexClass =
    person.gender === "MALE"
      ? "genealogy-person-male"
      : person.gender === "FEMALE"
        ? "genealogy-person-female"
        : "";
  const given = person.givenNames?.join(" ") ?? "";
  const surname = person.surnameParts?.join(" ") ?? "";
  return (
    <div className="genealogy-person-cell" style={style}>
      <Link href={`/people/${person.slug}`} className="genealogy-person-box">
        <span className={`genealogy-person-head${sexClass ? ` ${sexClass}` : ""}`}>
          <Icon aria-hidden="true" />
        </span>
        <span className="genealogy-person-text">
          <span className="genealogy-person-name" title={given || person.displayForm}>
            {given || person.displayForm}
          </span>
          {surname && (
            <span className="genealogy-person-surname" title={surname}>
              {surname}
            </span>
          )}
        </span>
      </Link>
    </div>
  );
}

/**
 * Rend UN arbre `react-family-tree` pour UNE seule famille racine (donc une
 * seule composante connexe — voir `GenealogyTreeRelativesTree`). `null` si
 * elle ne contient aucun nœud reliable (ne devrait pas arriver pour une
 * famille non vide, garde défensive).
 */
function SingleFamilyTree({
  family,
  personById,
}: {
  family: GenealogyFamily;
  personById: ReadonlyMap<string, GenealogyPerson>;
}) {
  const { nodes, rootId } = toRelativesTreeNodes([family]);
  if (!rootId) return null;
  return (
    <ReactFamilyTree
      // `RelType`/`Gender` sont des `const enum` (types uniquement, valeurs
      // inlinées à la compilation) : un import valeur échoue sous
      // isolatedModules (Turbopack/SWC) ; nos chaînes littérales ("blood",
      // "married", "male", "female") correspondent exactement à leurs
      // valeurs sérialisées, d'où ce cast plutôt qu'un import runtime.
      nodes={nodes as unknown as readonly RelativesNode[]}
      rootId={rootId}
      width={NODE_WIDTH}
      height={NODE_HEIGHT}
      renderNode={(node: ExtNode) => {
        const person = personById.get(node.id);
        if (!person) return null;
        return (
          <PersonCard
            key={node.id}
            person={person}
            style={{
              position: "absolute",
              width: NODE_WIDTH,
              height: NODE_HEIGHT,
              transform: `translate(${node.left * (NODE_WIDTH / 2)}px, ${node.top * (NODE_HEIGHT / 2)}px)`,
            }}
          />
        );
      }}
    />
  );
}

export function GenealogyTreeRelativesTree({ forest }: { forest: GenealogyFamily[] }) {
  if (forest.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-genealogy-relatives">
        <p>{messages.trees.genealogyEmpty}</p>
      </div>
    );
  }

  const personById = collectPersons(forest);

  return (
    <div
      className="genealogy-flow genealogy-flow-scroll genealogy-flow-stack"
      data-testid="genealogy-tree-relatives"
    >
      {/* `react-family-tree` n'affiche qu'UNE seule composante connexe par
          instance (une racine, un `rootId`) — contrairement à React Flow
          (dagre ou le moteur maison), qui peut rendre plusieurs arbres
          disjoints côte à côte dans un même canevas. Chaque famille de
          premier niveau de `forest` est déjà une composante connexe
          indépendante (garanti par `buildGenealogyForest`) : une instance
          par famille, empilées, pour ne perdre aucune branche déconnectée
          (ex. un conjoint non actif dont la propre ascendance forme alors
          un arbre séparé — voir itération 16a). */}
      {forest.map((family) => (
        <SingleFamilyTree key={family.key} family={family} personById={personById} />
      ))}
    </div>
  );
}
