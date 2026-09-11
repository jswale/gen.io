// Mise en page alternative de la forêt généalogique via un algorithme de
// layout de graphe générique ([dagre](https://github.com/dagrejs/dagre),
// Sugiyama-style layered layout) plutôt que le moteur maison (`layout.ts`).
//
// Sert de comparaison : le moteur maison calcule à la main la position de
// chaque génération/fratrie/ascendance, ce qui multiplie les cas particuliers
// (voir le journal des correctifs dans `roadmap.md`, itérations 16a-16d).
// dagre résout génériquement le placement par rang (génération) et
// l'ordonnancement au sein d'un rang (minimisation des croisements) — sans
// connaissance du domaine généalogique, juste un graphe orienté couples/
// parents-enfants. Ne reproduit PAS le tronc partagé par famille du moteur
// maison (`childTrunkEdge`) : chaque parent a son propre trait vers l'enfant,
// comme le ferait n'importe quel graphe dagre générique.
import dagre from "dagre";
import type { GenealogyFamily, GenealogyPerson } from "./tree";
import { NODE_HEIGHT, NODE_WIDTH, type GenealogyLayout, type GenealogyLayoutEdge } from "./layout";

type CollectedEdge = { id: string; source: string; target: string; kind: "union" | "child" };

/**
 * Parcourt la forêt (déjà construite par `buildGenealogyForest`, garantie
 * sans doublon de famille — voir `placedFamilies`) pour en extraire un
 * graphe simple : une personne par nœud, une arête par lien union/parent-
 * enfant. `visited` (par clé de famille) protège contre une famille
 * atteinte deux fois par des chemins différents (ancêtre partagé).
 */
function collectGraph(forest: GenealogyFamily[]): {
  persons: Map<string, GenealogyPerson>;
  edges: CollectedEdge[];
} {
  const persons = new Map<string, GenealogyPerson>();
  const edges: CollectedEdge[] = [];
  const visited = new Set<string>();

  const visit = (family: GenealogyFamily): void => {
    if (visited.has(family.key)) return;
    visited.add(family.key);

    for (const adult of family.adults) persons.set(adult.id, adult);
    if (family.adults.length === 2) {
      edges.push({
        id: `union:${family.adults[0].id}:${family.adults[1].id}`,
        source: family.adults[0].id,
        target: family.adults[1].id,
        kind: "union",
      });
    }

    for (const child of family.children) {
      // "elsewhere" : ce lien de filiation existe bel et bien (garde
      // l'arête vers ce pivot, déjà rendu ailleurs — sans elle, dagre ne
      // sait pas que cette ascendance a un lien avec le reste de l'arbre) ;
      // seule sa personne (déjà connue) et sa récursion (déjà faite côté
      // pivot) sont sautées, pour ne jamais la traiter deux fois.
      if (child.kind !== "elsewhere") persons.set(child.person.id, child.person);
      for (const adult of family.adults) {
        edges.push({
          id: `child:${family.key}:${adult.id}:${child.person.id}`,
          source: adult.id,
          target: child.person.id,
          kind: "child",
        });
      }
      if (child.kind === "family") visit(child.family);
    }

    for (const ref of family.parents) visit(ref.family);
  };

  for (const family of forest) visit(family);
  return { persons, edges };
}

/**
 * Calcule la mise en page de la forêt via dagre. Rendu compatible avec
 * `GenealogyLayout` (`layout.ts`) : réutilisable par n'importe quel composant
 * qui sait déjà afficher des nœuds/arêtes positionnés, à ceci près que les
 * arêtes "child" n'ont jamais de `trunk` (pas de tronc partagé ici).
 */
export function layoutGenealogyWithDagre(forest: GenealogyFamily[]): GenealogyLayout {
  const { persons, edges } = collectGraph(forest);

  const graph = new dagre.graphlib.Graph();
  graph.setGraph({ rankdir: "TB", nodesep: 40, ranksep: 90 });
  graph.setDefaultEdgeLabel(() => ({}));

  for (const person of persons.values()) {
    graph.setNode(person.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }
  for (const edge of edges) {
    // minlen 0 sur les unions : encourage dagre à garder un couple sur le
    // même rang (génération) plutôt que de le laisser dériver d'un cran.
    graph.setEdge(edge.source, edge.target, edge.kind === "union" ? { minlen: 0, weight: 50 } : {});
  }

  dagre.layout(graph);

  const nodes = [...persons.values()].map((person) => {
    const node = graph.node(person.id);
    return {
      id: person.id,
      x: Math.round(node.x - NODE_WIDTH / 2),
      y: Math.round(node.y - NODE_HEIGHT / 2),
      person,
    };
  });

  const seenEdgeIds = new Set<string>();
  const layoutEdges: GenealogyLayoutEdge[] = edges
    .filter((edge) => {
      if (seenEdgeIds.has(edge.id)) return false;
      seenEdgeIds.add(edge.id);
      return true;
    })
    .map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, kind: edge.kind }));

  return { nodes, edges: layoutEdges };
}
