"use client";

// Rendu de comparaison : la même forêt généalogique que « Arbre
// généalogique » (`GenealogyTree`), mais positionnée par un algorithme de
// layout de graphe générique (dagre) plutôt que le moteur maison
// (`layout.ts`). Volontairement minimal (pas de boutons d'extension/bascule,
// pas de tronc partagé par famille) : sert à comparer la qualité du
// placement automatique face aux cas particuliers du moteur maison (voir
// `roadmap.md`, itérations 16a-16d).

import Link from "next/link";
import { Mars, Venus, User } from "lucide-react";
import {
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import { messages } from "@/i18n/messages";
import { layoutGenealogyWithDagre } from "@/lib/domain/genealogy/dagre-layout";
import type { GenealogyFamily, GenealogyPerson } from "@/lib/domain/genealogy/tree";

type DagreFlowNode = Node<{ person: GenealogyPerson }, "person">;

function DagrePersonNode({ data }: NodeProps<DagreFlowNode>) {
  const { person } = data;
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
    <div className="genealogy-person-cell">
      <Link href={`/people/${person.slug}`} className="genealogy-person-box">
        <Handle
          type="target"
          position={Position.Top}
          id="top"
          style={{ background: "transparent", border: "none", width: 0, height: 0 }}
        />
        <Handle
          type="source"
          position={Position.Bottom}
          id="bottom"
          style={{ background: "transparent", border: "none", width: 0, height: 0 }}
        />
        <Handle
          type="source"
          position={Position.Right}
          id="right"
          style={{ background: "transparent", border: "none", width: 0, height: 0 }}
        />
        <Handle
          type="target"
          position={Position.Left}
          id="left"
          style={{ background: "transparent", border: "none", width: 0, height: 0 }}
        />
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

const nodeTypes = { person: DagrePersonNode } satisfies NodeTypes;

export function GenealogyTreeDagre({ forest }: { forest: GenealogyFamily[] }) {
  if (forest.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-genealogy-dagre">
        <p>{messages.trees.genealogyEmpty}</p>
      </div>
    );
  }

  const layout = layoutGenealogyWithDagre(forest);
  const nodes: DagreFlowNode[] = layout.nodes.map((node) => ({
    id: node.id,
    type: "person",
    position: { x: node.x, y: node.y },
    data: { person: node.person },
  }));
  const edges: Edge[] = layout.edges.map((edge) =>
    edge.kind === "union"
      ? {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: "straight",
          className: "genealogy-union-edge",
          sourceHandle: "right",
          targetHandle: "left",
        }
      : {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: "smoothstep",
          className: "genealogy-child-edge",
          sourceHandle: "bottom",
          targetHandle: "top",
        },
  );

  return (
    <div className="genealogy-flow" data-testid="genealogy-tree-dagre">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesConnectable={false}
        elementsSelectable={false}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
      >
        <Controls position="bottom-right" />
      </ReactFlow>
    </div>
  );
}
