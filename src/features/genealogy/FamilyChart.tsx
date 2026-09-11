"use client";

/* eslint-disable @typescript-eslint/no-explicit-any -- l'API family-chart est peu typée */

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { toFamilyChartData } from "@/features/genealogy/family-chart-data";
import type { GenealogyFamily } from "@/lib/domain/genealogy/tree";
import "family-chart/styles/family-chart.css";

/**
 * Vue d'ensemble de la famille basée sur family-chart (d3).
 *
 * La bibliothèque manipule le DOM directement (SVG + cartes HTML) : elle est
 * donc chargée dynamiquement côté client seulement, puis initialisée sur le
 * conteneur. Un clic sur une carte redirige vers la fiche de la personne.
 * Tout le conteneur est re-rendu à chaque changement de forêt.
 */
export function FamilyChart({ forest }: { forest: GenealogyFamily[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    void import("family-chart").then((f3) => {
      if (disposed) return;
      container.replaceChildren();
      const chart = f3.createChart(container, toFamilyChartData(forest));
      chart.setOrientationVertical();
      chart.setSingleParentEmptyCard(false);
      chart.setCardXSpacing(460);
      chart.setCardYSpacing(200);
      chart.setAncestryDepth(30);
      chart.setProgenyDepth(30);
      const card = chart.setCardHtml();
      card.setCardDim({ w: 140, h: 60, text_x: 10, text_y: 12, img_w: 40, img_h: 40, img_x: 3, img_y: 3 });
      card.setCardDisplay([["first name", "last name"], ["years"]]);
      card.setOnCardClick((event: any, datum: any) => {
        event.stopPropagation();
        const slug = datum.data.data?.slug;
        if (typeof slug === "string" && slug.length > 0) {
          router.push(`/people/${slug}`);
        }
      });
      chart.updateTree({ initial: true, tree_position: "main_to_middle" });
    });

    return () => {
      disposed = true;
    };
  }, [forest, router]);

  if (forest.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-family-chart">
        <p>{messages.trees.genealogyEmpty}</p>
      </div>
    );
  }

  return (
    <div
      className="family-chart-flow f3"
      data-testid="family-chart"
      ref={containerRef}
    />
  );
}