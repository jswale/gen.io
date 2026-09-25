"use client";

import Link from "next/link";
import { useLocale, useMessages } from "@/i18n/locale-context";

type Collaborator = {
  id: string;
  displayName: string | null;
  email: string;
};

export type TreeListItem = {
  id: string;
  slug: string;
  name: string;
  personCount?: number;
  generations?: number;
  updatedAt?: string;
  collaborators?: Collaborator[];
};

const MAX_VISIBLE_COLLABORATORS = 3;

/** Teinte pastel déterministe par arbre (bandeau de couverture), dérivée de
 * son id : stable d'un rendu à l'autre sans stocker de couleur en base. */
function hueFromId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

/** Sépare les milliers ("3301" → "3 301") en respectant la locale active. */
function formatCount(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}

function initialsOf({ displayName, email }: Collaborator): string {
  if (displayName) {
    return displayName
      .split(" ")
      .map((word) => word[0] ?? "")
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }
  return email.slice(0, 2).toUpperCase();
}

export function TreeList({ trees }: { trees: TreeListItem[] }) {
  const t = useMessages();
  const { locale } = useLocale();
  if (trees.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-trees">
        <p>{t.trees.empty}</p>
      </div>
    );
  }

  return (
    <ul className="tree-grid" data-testid="tree-list">
      {trees.map((tree) => {
        const hue = hueFromId(tree.id);
        const collaborators = tree.collaborators ?? [];
        const visibleCollaborators = collaborators.slice(0, MAX_VISIBLE_COLLABORATORS);
        const extraCollaborators = collaborators.length - visibleCollaborators.length;
        return (
          <li key={tree.id}>
            <Link href={`/trees/${tree.slug}/tree`} className="tree-card">
              <div
                className="tree-card-cover"
                style={{
                  background: `repeating-linear-gradient(135deg, oklch(0.93 0.02 ${hue}) 0px, oklch(0.93 0.02 ${hue}) 12px, oklch(0.88 0.03 ${hue}) 12px, oklch(0.88 0.03 ${hue}) 24px)`,
                }}
              >
                <span className="tree-card-cover-label">{t.trees.coverPlaceholder}</span>
              </div>
              <div className="tree-card-body">
                <span className="tree-card-name">{tree.name}</span>
                {typeof tree.personCount === "number" && (
                  <span className="tree-card-meta">
                    {t.trees.personCount.replace(
                      "{count}",
                      formatCount(tree.personCount, locale),
                    )}
                    {typeof tree.generations === "number" &&
                      tree.generations > 0 &&
                      ` · ${t.trees.generationCount.replace(
                        "{count}",
                        formatCount(tree.generations, locale),
                      )}`}
                  </span>
                )}
                {tree.updatedAt && (
                  <span className="tree-card-updated">
                    {t.trees.updatedAt.replace(
                      "{date}",
                      new Date(tree.updatedAt).toLocaleDateString(locale),
                    )}
                  </span>
                )}
                <span className="tree-card-footer">
                  {visibleCollaborators.length > 0 && (
                    <span className="tree-card-collaborators">
                      {visibleCollaborators.map((collaborator) => (
                        <span
                          key={collaborator.id}
                          className="tree-card-collaborator"
                          title={collaborator.displayName ?? collaborator.email}
                        >
                          {initialsOf(collaborator)}
                        </span>
                      ))}
                      {extraCollaborators > 0 && (
                        <span className="tree-card-collaborator tree-card-collaborator-more">
                          +{extraCollaborators}
                        </span>
                      )}
                    </span>
                  )}
                  <span className="tree-card-open">{t.trees.open}</span>
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
