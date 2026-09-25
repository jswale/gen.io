"use client";

// Écran de comparaison et fusion (écran 2) : restitution du rapprochement
// calculé côté serveur à l'import du fichier (voir `gedcom-merge.ts`).
// Toute l'interactivité (choix par champ, personnes à inclure) vit ici, en
// mémoire, jusqu'à la validation — rien n'est appliqué avant le clic sur
// « Valider la fusion » (voir `apply/route.ts`).

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck, Plus, TriangleAlert } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";
import { Card } from "@/features/ui/Card";
import { Button } from "@/features/ui/Button";
import { StatChip } from "@/features/import-export/StatChip";
import { PersonDiffCard } from "@/features/import-export/PersonDiffCard";
import { PersonDetailsToggle } from "@/features/import-export/PersonDetailsToggle";
import { NewPersonRow } from "@/features/import-export/NewPersonRow";
import { ParentConflictRow, type ParentConflictChoice } from "@/features/import-export/ParentConflictRow";
import type { FieldKey, GedcomMergeDiff } from "@/lib/domain/import-export/gedcom-merge";

type Status = "idle" | "submitting" | "error";

function isDefined<T>(value: T | undefined): value is T {
  return value !== undefined;
}

export function GedcomMergeReview({
  sessionId,
  treeSlug,
  diff,
}: {
  sessionId: string;
  treeSlug: string;
  diff: GedcomMergeDiff;
}) {
  const router = useRouter();
  const t = useMessages();
  const base = `/trees/${treeSlug}`;

  const [fieldChoices, setFieldChoices] = useState<Record<string, "existing" | "import">>(() => {
    const initial: Record<string, "existing" | "import"> = {};
    for (const personDiff of diff.personDiffs) {
      for (const field of personDiff.fields) {
        initial[`${personDiff.personId}:${field.key}`] = field.chosenSource;
      }
    }
    return initial;
  });
  const [included, setIncluded] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const candidate of diff.newPersonCandidates) initial[candidate.tempId] = candidate.included;
    return initial;
  });
  // Fiche existante choisie par nouvelle personne (`null` : la créer).
  const [attachChoices, setAttachChoices] = useState<Record<string, string | null>>(() => {
    const initial: Record<string, string | null> = {};
    for (const candidate of diff.newPersonCandidates) initial[candidate.tempId] = candidate.suggestedPersonId ?? null;
    return initial;
  });
  // Source retenue par champ pour les personnes rattachées à une fiche
  // existante : clé `${tempId}:${champ}` (les défauts viennent de l'option).
  const [attachFieldChoices, setAttachFieldChoices] = useState<Record<string, "existing" | "import">>({});
  const [conflictChoices, setConflictChoices] = useState<Record<string, ParentConflictChoice>>({});
  const [status, setStatus] = useState<Status>("idle");

  // Les candidats fusionnés dans une fiche existante ne créent aucune personne.
  const includedCount = useMemo(
    () =>
      diff.newPersonCandidates.filter((c) => included[c.tempId] && !attachChoices[c.tempId]).length,
    [included, attachChoices, diff.newPersonCandidates],
  );

  function setField(personId: string, key: FieldKey, source: "existing" | "import") {
    setFieldChoices((prev) => ({ ...prev, [`${personId}:${key}`]: source }));
  }

  function bulkChoosePerson(personId: string, fields: FieldKey[], source: "existing" | "import") {
    setFieldChoices((prev) => {
      const next = { ...prev };
      for (const key of fields) next[`${personId}:${key}`] = source;
      return next;
    });
  }

  function setAllIncluded(value: boolean) {
    setIncluded((prev) => {
      const next = { ...prev };
      for (const candidate of diff.newPersonCandidates) next[candidate.tempId] = value;
      return next;
    });
  }

  const groups = (diff.childGroups ?? []).filter((g) => g.candidateXrefs.length > 0);
  const candidateById = new Map(diff.newPersonCandidates.map((c) => [c.tempId, c]));
  const groupedXrefs = new Set(groups.flatMap((g) => g.candidateXrefs));
  const ungrouped = diff.newPersonCandidates.filter((c) => !groupedXrefs.has(c.tempId));
  const attachedByPerson = new Map<string, string>();
  for (const candidate of diff.newPersonCandidates) {
    const target = attachChoices[candidate.tempId];
    if (target) attachedByPerson.set(target, candidate.displayForm);
  }

  function renderCandidate(candidate: GedcomMergeDiff["newPersonCandidates"][number]) {
    return (
      <NewPersonRow
        key={candidate.tempId}
        candidate={candidate}
        included={included[candidate.tempId] ?? candidate.included}
        onToggle={(value) => setIncluded((prev) => ({ ...prev, [candidate.tempId]: value }))}
        attachedDiff={renderAttachedDiff(candidate)}
        attachedTo={attachChoices[candidate.tempId] ?? null}
        onAttach={(personId) => setAttachChoices((prev) => ({ ...prev, [candidate.tempId]: personId }))}
      />
    );
  }

  function renderAttachedDiff(candidate: GedcomMergeDiff["newPersonCandidates"][number]) {
    const option = candidate.existingOptions?.find((o) => o.personId === attachChoices[candidate.tempId]);
    if (!option) return null;
    const keyOf = (field: FieldKey) => `${candidate.tempId}:${field}`;
    const words = option.displayForm.split(/\s+/).filter(Boolean);
    return (
      <PersonDiffCard
        personDiff={{
          importedXref: candidate.tempId,
          personId: option.personId,
          slug: option.slug,
          displayForm: option.displayForm,
          datesLabel: option.datesLabel,
          avatarInitials: (words[0]?.[0] ?? "") + (words[1]?.[0] ?? ""),
          identicalFieldKeys: option.identicalFieldKeys,
          fields: option.fields.map((f) => ({ ...f, chosenSource: attachFieldChoices[keyOf(f.key)] ?? f.chosenSource })),
        }}
        onFieldChange={(key, source) => setAttachFieldChoices((prev) => ({ ...prev, [keyOf(key)]: source }))}
        onBulkChoose={(source) =>
          setAttachFieldChoices((prev) => {
            const next = { ...prev };
            for (const f of option.fields) next[keyOf(f.key)] = source;
            return next;
          })
        }
      />
    );
  }

  async function handleValidate() {
    setStatus("submitting");
    try {
      const response = await fetch(`/api/v1/gedcom-merge-sessions/${sessionId}/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fieldChoices,
          includedTempIds: Object.entries(included)
            .filter(([, value]) => value)
            .map(([tempId]) => tempId),
          attachFieldChoices,
          parentConflictChoices: Object.fromEntries(
            Object.entries(conflictChoices).filter((entry): entry is [string, string] => entry[1] !== null),
          ),
          mergeIntoExisting: Object.fromEntries(
            diff.newPersonCandidates.filter((c) => attachChoices[c.tempId]).map((c) => [c.tempId, attachChoices[c.tempId]!]),
          ),
        }),
      });
      if (!response.ok) throw new Error("apply-failed");
      const result = (await response.json()) as { updatedCount: number; addedCount: number };
      router.push(`${base}?merged=1&updated=${result.updatedCount}&added=${result.addedCount}`);
    } catch {
      setStatus("error");
    }
  }

  function handleCancel() {
    router.push(`${base}/admin`);
  }

  const stickyValidateLabel = status === "submitting" ? t.gedcomMerge.validating : t.gedcomMerge.validate;

  return (
    <>
      <h2 className="section-title">{t.gedcomMerge.reviewTitle}</h2>

      <div className="gedcom-merge-stats">
        <StatChip
          icon={<Plus size={17} aria-hidden="true" />}
          count={diff.newPersonCandidates.length}
          label={t.gedcomMerge.statNewPersons}
          variant="new"
        />
        <StatChip
          icon={<TriangleAlert size={17} aria-hidden="true" />}
          count={diff.personDiffs.length}
          label={t.gedcomMerge.statToReview}
          variant="review"
        />
        <StatChip
          icon={<CircleCheck size={17} aria-hidden="true" />}
          count={diff.identicalCount}
          label={t.gedcomMerge.statIdentical}
          variant="identical"
        />
      </div>

      <div className="gedcom-merge-actions">
        <Button variant="outline" onClick={handleCancel} disabled={status === "submitting"}>
          {t.gedcomMerge.cancel}
        </Button>
        <Button onClick={handleValidate} disabled={status === "submitting"} aria-busy={status === "submitting"}>
          {status === "submitting" ? t.gedcomMerge.validating : t.gedcomMerge.validate}
        </Button>
      </div>

      {status === "error" && (
        <p role="alert" className="status-msg status-error">
          {t.gedcomMerge.validateError}
        </p>
      )}

      <div className="gedcom-merge-sections">
        {diff.personDiffs.length > 0 && (
          <section>
            <div className="gedcom-merge-section-head">
              <div>
                <div className="gedcom-merge-section-title">{t.gedcomMerge.toReviewTitle}</div>
                <div className="gedcom-merge-section-subtitle">{t.gedcomMerge.toReviewSubtitle}</div>
              </div>
            </div>
            <div className="gedcom-merge-person-list">
              {diff.personDiffs.map((personDiff) => (
                <PersonDiffCard
                  key={personDiff.importedXref}
                  personDiff={{
                    ...personDiff,
                    fields: personDiff.fields.map((field) => ({
                      ...field,
                      chosenSource: fieldChoices[`${personDiff.personId}:${field.key}`] ?? field.chosenSource,
                    })),
                  }}
                  onFieldChange={(key, source) => setField(personDiff.personId, key, source)}
                  onBulkChoose={(source) =>
                    bulkChoosePerson(
                      personDiff.personId,
                      personDiff.fields.map((f) => f.key),
                      source,
                    )
                  }
                />
              ))}
            </div>
          </section>
        )}

        {(diff.parentConflicts?.length ?? 0) > 0 && (
          <section>
            <div className="gedcom-merge-section-head">
              <div>
                <div className="gedcom-merge-section-title">{t.gedcomMerge.parentConflictsTitle}</div>
                <div className="gedcom-merge-section-subtitle">{t.gedcomMerge.parentConflictsSubtitle}</div>
              </div>
            </div>
            <Card className="new-person-list" padded={false}>
              {diff.parentConflicts!.map((conflict) => {
                const key = `${conflict.childXref}:${conflict.parentXref}`;
                return (
                  <ParentConflictRow
                    key={key}
                    conflict={conflict}
                    choice={conflictChoices[key] ?? null}
                    onChange={(choice) => setConflictChoices((prev) => ({ ...prev, [key]: choice }))}
                  />
                );
              })}
            </Card>
          </section>
        )}

        {diff.newPersonCandidates.length > 0 && (
          <section>
            <div className="gedcom-merge-section-head">
              <div>
                <div className="gedcom-merge-section-title">{t.gedcomMerge.newPersonsTitle}</div>
                <div className="gedcom-merge-section-subtitle">{t.gedcomMerge.newPersonsSubtitle}</div>
              </div>
              <div className="gedcom-merge-bulk-actions">
                <button type="button" className="gedcom-merge-bulk-action" onClick={() => setAllIncluded(true)}>
                  {t.gedcomMerge.includeAll}
                </button>
                <button type="button" className="gedcom-merge-bulk-action" onClick={() => setAllIncluded(false)}>
                  {t.gedcomMerge.excludeAll}
                </button>
              </div>
            </div>
            {groups.map((group) => (
              <div key={group.familyXref} className="child-group">
                <div className="child-group-title">
                  {t.gedcomMerge.childGroupTitle.replace("{parents}", group.parentNames.join(" & "))}
                </div>
                <div className="child-group-columns">
                  <div className="child-group-existing">
                    <div className="child-group-heading">{t.gedcomMerge.childGroupExisting}</div>
                    <ul className="list-clean">
                      {group.existingChildren.map((child) => {
                        const attachedBy = attachedByPerson.get(child.personId);
                        return (
                          <li key={child.personId} className="child-group-existing-item">
                            {child.details ? (
                              <PersonDetailsToggle name={child.displayForm} details={child.details}>
                                <Link href={`/people/${child.slug}`}>{child.displayForm}</Link>
                              </PersonDetailsToggle>
                            ) : (
                              <Link href={`/people/${child.slug}`}>{child.displayForm}</Link>
                            )}
                            {child.datesLabel && <span className="person-diff-meta">{child.datesLabel}</span>}
                            {child.matchedXref ? (
                              <span className="badge">{t.gedcomMerge.childGroupMatched}</span>
                            ) : attachedBy ? (
                              <span className="badge badge-accent">
                                {t.gedcomMerge.childGroupAttached.replace("{name}", attachedBy)}
                              </span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  <div className="child-group-new">
                    <div className="child-group-heading">{t.gedcomMerge.childGroupNew}</div>
                    <Card className="new-person-list" padded={false}>
                      {group.candidateXrefs.map((xref) => candidateById.get(xref)).filter(isDefined).map(renderCandidate)}
                    </Card>
                  </div>
                </div>
              </div>
            ))}
            {ungrouped.length > 0 && (
              <Card className="new-person-list" padded={false}>
                {ungrouped.map(renderCandidate)}
              </Card>
            )}
          </section>
        )}

        {diff.identicalCount > 0 && (
          <Card className="gedcom-merge-identical-banner" padded={false}>
            <CircleCheck size={17} aria-hidden="true" />
            <div>
              {diff.identicalCount === 1
                ? t.gedcomMerge.identicalSummaryOne
                : t.gedcomMerge.identicalSummaryMany.replace("{count}", String(diff.identicalCount))}
            </div>
          </Card>
        )}
      </div>

      <div className="gedcom-merge-sticky-bar">
        <div className="gedcom-merge-sticky-bar-summary">
          {t.gedcomMerge.stickyBarSummary
            .replace("{toReview}", String(diff.personDiffs.length))
            .replace("{newCount}", String(includedCount))}
        </div>
        <div className="gedcom-merge-sticky-bar-actions">
          <Button variant="outline" onClick={handleCancel} disabled={status === "submitting"}>
            {t.gedcomMerge.cancel}
          </Button>
          <Button onClick={handleValidate} disabled={status === "submitting"} aria-busy={status === "submitting"}>
            {stickyValidateLabel}
          </Button>
        </div>
      </div>
    </>
  );
}
