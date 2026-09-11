// Générations d'un arbre : profondeur du plus long chemin parent → enfant,
// calculée par un tri topologique (Kahn) sur le graphe orienté des relations
// PARENT_CHILD — O(V+E), donc praticable même sur les arbres de plusieurs
// milliers de personnes importés depuis un GEDCOM.

export type ParentChildEdge = { parentId: string; childId: string };

/** Profondeur (0-based) de chaque personne dans le graphe parent → enfant :
 * 0 pour une personne sans parent connu dans l'arbre, sinon 1 + la
 * profondeur maximale de ses parents. Les personnes prises dans une boucle
 * aberrante (données malformées) n'atteignent jamais un in-degree nul et
 * restent simplement absentes du résultat — même garde que
 * `buildGenealogyForest`. */
function computeDepths(edges: ParentChildEdge[]): Map<string, number> {
  const childrenOf = new Map<string, Set<string>>();
  const parentsOf = new Map<string, Set<string>>();
  const nodes = new Set<string>();

  for (const { parentId, childId } of edges) {
    nodes.add(parentId);
    nodes.add(childId);
    if (!childrenOf.has(parentId)) childrenOf.set(parentId, new Set());
    childrenOf.get(parentId)!.add(childId);
    if (!parentsOf.has(childId)) parentsOf.set(childId, new Set());
    parentsOf.get(childId)!.add(parentId);
  }

  const remainingParents = new Map<string, number>();
  const depth = new Map<string, number>();
  const queue: string[] = [];
  for (const node of nodes) {
    const count = parentsOf.get(node)?.size ?? 0;
    remainingParents.set(node, count);
    if (count === 0) {
      depth.set(node, 0);
      queue.push(node);
    }
  }

  while (queue.length > 0) {
    const node = queue.shift()!;
    const nodeDepth = depth.get(node) ?? 0;
    for (const child of childrenOf.get(node) ?? []) {
      const candidateDepth = nodeDepth + 1;
      if (candidateDepth > (depth.get(child) ?? -1)) depth.set(child, candidateDepth);
      const remaining = (remainingParents.get(child) ?? 0) - 1;
      remainingParents.set(child, remaining);
      if (remaining === 0) queue.push(child);
    }
  }

  return depth;
}

export function computeGenerationCount(edges: ParentChildEdge[]): number {
  if (edges.length === 0) return 0;
  const depths = computeDepths(edges);
  let maxDepth = 0;
  for (const depth of depths.values()) maxDepth = Math.max(maxDepth, depth);
  return maxDepth + 1;
}

/** Numéro de génération (1-based) de chaque personne présente dans au moins
 * une relation parent-enfant de l'arbre. */
export function computePersonGenerations(edges: ParentChildEdge[]): Map<string, number> {
  const depths = computeDepths(edges);
  const generations = new Map<string, number>();
  for (const [personId, depth] of depths) generations.set(personId, depth + 1);
  return generations;
}
