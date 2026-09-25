"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";
import {
  normalizeTreeName,
  normalizeTreeSlug,
  TREE_NAME_MAX_LENGTH,
} from "@/lib/domain/trees/tree-name";

type Status = "idle" | "success" | "error" | "slug-taken";

// Nom et adresse (slug) de l'arbre, sur la page Administration. Changer le
// slug change l'URL de toutes les pages de l'arbre : on bascule alors sur
// la nouvelle adresse de cette même page.
export function RenameTreeForm({
  treeId,
  initialName,
  initialSlug,
}: {
  treeId: string;
  initialName: string;
  initialSlug: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [slug, setSlug] = useState(initialSlug);
  const [saved, setSaved] = useState({ name: initialName, slug: initialSlug });
  const [status, setStatus] = useState<Status>("idle");
  const [saving, setSaving] = useState(false);

  const normalizedName = normalizeTreeName(name);
  const normalizedSlug = normalizeTreeSlug(slug);
  const changes: { name?: string; slug?: string } = {};
  if (normalizedName && normalizedName !== saved.name) changes.name = normalizedName;
  if (normalizedSlug && normalizedSlug !== saved.slug) changes.slug = normalizedSlug;
  const canSubmit =
    normalizedName !== null &&
    normalizedSlug !== null &&
    Object.keys(changes).length > 0 &&
    !saving;

  function edit(update: () => void) {
    update();
    setStatus("idle");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    setSaving(true);
    const response = await fetch(`/api/v1/trees/${treeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    setSaving(false);

    if (response.ok) {
      const next = { name: changes.name ?? saved.name, slug: changes.slug ?? saved.slug };
      setName(next.name);
      setSlug(next.slug);
      setSaved(next);
      setStatus("success");
      if (changes.slug) {
        router.replace(`/trees/${next.slug}/admin`);
      } else {
        // Le nom apparaît aussi dans l'en-tête de l'arbre (layout serveur).
        router.refresh();
      }
    } else {
      setStatus(response.status === 409 ? "slug-taken" : "error");
    }
  }

  return (
    <Card data-testid="rename-tree-form">
      <h3 className="card-title">{messages.trees.renameTitle}</h3>
      <form onSubmit={handleSubmit} className="form-stack">
        <TextField
          label={messages.trees.renameLabel}
          value={name}
          maxLength={TREE_NAME_MAX_LENGTH}
          onChange={(event) => edit(() => setName(event.target.value))}
        />
        <div className="field">
          <TextField
            label={messages.trees.slugLabel}
            value={slug}
            maxLength={60}
            aria-describedby="tree-slug-hint"
            onChange={(event) => edit(() => setSlug(event.target.value))}
          />
          <p id="tree-slug-hint" className="list-item-meta">
            /trees/{normalizedSlug ?? "…"} — {messages.trees.slugHint}
          </p>
        </div>
        <Button type="submit" variant="ghost" disabled={!canSubmit}>
          {messages.trees.renameSubmit}
        </Button>
      </form>
      {status === "success" && (
        <p role="status" className="status-msg status-success">
          {messages.trees.renameSuccess}
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="status-msg status-error">
          {messages.trees.renameError.replace("{max}", String(TREE_NAME_MAX_LENGTH))}
        </p>
      )}
      {status === "slug-taken" && (
        <p role="alert" className="status-msg status-error">
          {messages.trees.slugTaken}
        </p>
      )}
    </Card>
  );
}
