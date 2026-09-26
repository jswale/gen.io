"use client";

// Fusion d'un doublon depuis la fiche d'une personne : recherche de l'autre
// fiche, comparaison champ par champ (l'utilisateur choisit la valeur à
// garder quand elles diffèrent), aperçu des proches réunis, puis fusion
// (voir `lib/domain/persons/merge.ts`).

import { useEffect, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { GitMerge } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";
import { Button } from "@/features/ui/Button";
import { TextField } from "@/features/ui/TextField";
import { formatDateRange, type DateRange } from "@/lib/domain/dates/date";
import type {
  MergeChoices,
  MergeField,
  MergePreview,
} from "@/lib/domain/persons/merge";

type SearchResult = {
  id: string;
  name: string;
  slug: string;
  birthYear?: number;
  deathYear?: number;
};

function yearsText(r: SearchResult): string {
  if (!r.birthYear && !r.deathYear) return "";
  return `${r.birthYear ?? "?"} – ${r.deathYear ?? ""}`.trim();
}
type LifeEvent = { date?: DateRange; place?: string } | undefined;

function lifeText(event: LifeEvent): string {
  if (!event) return "";
  return [event.date ? formatDateRange(event.date) : "", event.place ?? ""]
    .filter(Boolean)
    .join(" · ");
}

export function MergePersonModal({
  personId,
  treeId,
  renderTrigger,
  onMerged,
}: {
  personId: string;
  treeId: string;
  /** Bouton d'ouverture personnalisé (ex. action du panneau de l'arbre) ;
   * par défaut, le bouton « Fusionner » de la fiche. */
  renderTrigger?: (openModal: () => void) => ReactNode;
  /** Appelé après une fusion réussie (l'arbre recharge ses données). */
  onMerged?: () => void;
}) {
  const t = useMessages();
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [choices, setChoices] = useState<MergeChoices | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "saving" | "error">(
    "idle",
  );

  function reset() {
    setQuery("");
    setResults(null);
    setPreview(null);
    setChoices(null);
    setStatus("idle");
  }

  useEffect(() => {
    if (!open || preview || query.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/v1/search?type=person&treeId=${encodeURIComponent(treeId)}&q=${encodeURIComponent(query.trim())}`,
          { signal: controller.signal },
        );
        if (!response.ok) return;
        const body = (await response.json()) as { results: SearchResult[] };
        setResults(body.results.filter((r) => r.id !== personId));
      } catch {
        // requête annulée : rien à faire
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, preview, query, treeId, personId]);

  async function choose(otherId: string) {
    setStatus("loading");
    try {
      const response = await fetch(
        `/api/v1/persons/${personId}/merge?otherId=${encodeURIComponent(otherId)}`,
      );
      if (!response.ok) throw new Error();
      const body = (await response.json()) as MergePreview;
      setPreview(body);
      // Par défaut : on garde cette fiche, sauf si elle n'a rien à proposer
      // pour un champ que l'autre renseigne.
      setChoices({
        name: "keep",
        gender:
          body.keep.gender === "UNKNOWN" && body.other.gender !== "UNKNOWN"
            ? "other"
            : "keep",
        birth: !body.keep.birth && body.other.birth ? "other" : "keep",
        death: !body.keep.death && body.other.death ? "other" : "keep",
        portrait:
          !body.keep.hasPortrait && body.other.hasPortrait ? "other" : "keep",
      });
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  async function submit() {
    if (!preview || !choices) return;
    setStatus("saving");
    try {
      const response = await fetch(`/api/v1/persons/${personId}/merge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otherId: preview.other.id, choices }),
      });
      if (!response.ok) throw new Error();
      setOpen(false);
      reset();
      router.refresh();
      onMerged?.();
    } catch {
      setStatus("error");
    }
  }

  function openModal() {
    reset();
    setOpen(true);
  }

  const genderLabels: Record<string, string> = {
    MALE: t.treeNew.genderMale,
    FEMALE: t.treeNew.genderFemale,
    NONBINARY: t.treeNew.genderNonbinary,
    UNKNOWN: t.treeNew.genderUnknown,
  };

  function rows(
    p: MergePreview,
  ): { field: MergeField; label: string; keep: string; other: string }[] {
    return [
      {
        field: "name",
        label: t.persons.mergeFieldName,
        keep: p.keep.displayForm,
        other: p.other.displayForm,
      },
      {
        field: "gender",
        label: t.persons.mergeFieldGender,
        keep: genderLabels[p.keep.gender] ?? "",
        other: genderLabels[p.other.gender] ?? "",
      },
      {
        field: "birth",
        label: t.persons.mergeFieldBirth,
        keep: lifeText(p.keep.birth),
        other: lifeText(p.other.birth),
      },
      {
        field: "death",
        label: t.persons.mergeFieldDeath,
        keep: lifeText(p.keep.death),
        other: lifeText(p.other.death),
      },
      {
        field: "portrait",
        label: t.persons.mergeFieldPortrait,
        keep: p.keep.hasPortrait ? t.persons.mergePortraitYes : "",
        other: p.other.hasPortrait ? t.persons.mergePortraitYes : "",
      },
    ];
  }

  const shownResults = query.trim().length >= 2 ? results : null;
  const busy = status === "saving";

  return (
    <>
      {renderTrigger ? (
        renderTrigger(openModal)
      ) : (
        <Button
          variant="accent-soft"
          onClick={openModal}
          data-testid="merge-person-open"
        >
          <GitMerge aria-hidden="true" size={16} />
          {t.persons.mergeAction}
        </Button>
      )}
      {open &&
        // Portail : le panneau latéral de l'arbre est transformé (translateX), ce
        // qui y enfermerait un `position: fixed` — la fenêtre doit couvrir la page.
        createPortal(
          <div
            className="modal-backdrop"
            role="presentation"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !busy) setOpen(false);
            }}
          >
            <div
              className="modal modal-lg merge-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              data-testid="merge-person-modal"
            >
              <h3 id={titleId} className="event-content-modal-title">
                {t.persons.mergeTitle}
              </h3>
              <div className="modal-body">
                {!preview || !choices ? (
                  <>
                    <TextField
                      label={t.persons.mergeSearchLabel}
                      placeholder={t.persons.mergeSearchPlaceholder}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      autoFocus
                      data-testid="merge-search-input"
                    />
                    {shownResults && shownResults.length === 0 && (
                      <p className="field-hint">{t.persons.mergeNoResult}</p>
                    )}
                    {shownResults && shownResults.length > 0 && (
                      <ul className="merge-results">
                        {shownResults.map((result) => (
                          <li key={result.id}>
                            <button
                              type="button"
                              className="merge-result"
                              onClick={() => choose(result.id)}
                              disabled={status === "loading"}
                              data-testid="merge-result"
                            >
                              {result.name}
                              {yearsText(result) && (
                                <span className="merge-result-years">
                                  {" "}
                                  ({yearsText(result)})
                                </span>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <>
                    <p>{t.persons.mergeIntro}</p>
                    <table className="merge-table">
                      <thead>
                        <tr>
                          <th />
                          <th scope="col">{t.persons.mergeKeepColumn}</th>
                          <th scope="col">{t.persons.mergeOtherColumn}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows(preview).map((row) => {
                          const same = row.keep === row.other;
                          return (
                            <tr
                              key={row.field}
                              data-testid={`merge-row-${row.field}`}
                            >
                              <th scope="row">{row.label}</th>
                              {(["keep", "other"] as const).map((side) => (
                                <td key={side}>
                                  {same ? (
                                    <span>
                                      {row[side] || "—"}
                                      {side === "other" && row.keep && (
                                        <em> ({t.persons.mergeIdentical})</em>
                                      )}
                                    </span>
                                  ) : (
                                    <label className="merge-choice">
                                      <input
                                        type="radio"
                                        name={`merge-${row.field}`}
                                        checked={choices[row.field] === side}
                                        onChange={() =>
                                          setChoices({
                                            ...choices,
                                            [row.field]: side,
                                          })
                                        }
                                        data-testid={`merge-${row.field}-${side}`}
                                      />
                                      {row[side] || "—"}
                                    </label>
                                  )}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                        <tr>
                          <th scope="row">{t.persons.mergeRelativesTitle}</th>
                          {(["keep", "other"] as const).map((side) => {
                            const summary = preview[side];
                            const groups: [string, string[]][] = [
                              [
                                t.persons.mergeParents,
                                summary.relatives.parents,
                              ],
                              [
                                t.persons.mergeSpouses,
                                summary.relatives.spouses,
                              ],
                              [
                                t.persons.mergeChildren,
                                summary.relatives.children,
                              ],
                            ];
                            return (
                              <td key={side}>
                                {groups.map(([label, names]) => (
                                  <div key={label}>
                                    <strong>{label} :</strong>{" "}
                                    {names.length
                                      ? names.join(", ")
                                      : t.persons.mergeNoneRelatives}
                                  </div>
                                ))}
                                <div className="field-hint">
                                  {t.persons.mergeFacts.replace(
                                    "{count}",
                                    String(summary.eventCount),
                                  )}{" "}
                                  ·{" "}
                                  {t.persons.mergeMedia.replace(
                                    "{count}",
                                    String(summary.mediaCount),
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      </tbody>
                    </table>
                  </>
                )}
              </div>
              <div className="modal-actions">
                {preview && (
                  <Button
                    variant="ghost"
                    onClick={reset}
                    disabled={busy}
                    className="fact-delete-button"
                  >
                    {t.persons.mergeBack}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  onClick={() => setOpen(false)}
                  disabled={busy}
                >
                  {t.treeNew.cancel}
                </Button>
                {preview && (
                  <Button
                    type="button"
                    onClick={submit}
                    disabled={busy}
                    data-testid="merge-submit"
                  >
                    {busy ? t.persons.mergeMerging : t.persons.mergeConfirm}
                  </Button>
                )}
              </div>
              {status === "error" && (
                <p role="alert" className="status-msg status-error">
                  {t.persons.mergeError}
                </p>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
