"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import { EmptyState } from "@/features/ui/EmptyState";

type Status = "idle" | "success" | "error";

export type MediaItem = {
  id: string;
  filename: string;
  type: string;
  mimeType: string;
  size: number;
  title?: string;
  sensitivity: string;
};

type FilterKey = "all" | "photos" | "documents" | "archives";

function categoryOf(type: string): Exclude<FilterKey, "all"> {
  if (type === "PHOTO") return "photos";
  if (type === "DOCUMENT" || type === "PDF") return "documents";
  return "archives";
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function MediaGallery({
  treeId,
  personId,
  items,
  emptyLabel,
  emptySubtitle,
  /** Bandeau de filtres (Toutes / Photos / Documents / Archives) — vue
   * d'ensemble multi-personnes de l'arbre (voir la maquette « Photos &
   * documents ») ; omis sur la galerie d'une seule personne. */
  showFilters = false,
  showUpload = true,
}: {
  treeId: string;
  personId?: string;
  items: MediaItem[];
  emptyLabel?: string;
  emptySubtitle?: string;
  showFilters?: boolean;
  /** Formulaire de téléversement — masqué pour la vue d'ensemble « Photos &
   * documents » d'un arbre, qui ne fait que regrouper les médias déjà
   * ajoutés depuis la fiche de chaque personne. */
  showUpload?: boolean;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [filter, setFilter] = useState<FilterKey>("all");

  const filtered = useMemo(() => {
    if (!showFilters || filter === "all") return items;
    return items.filter((item) => categoryOf(item.type) === filter);
  }, [items, filter, showFilters]);

  async function handleUpload() {
    if (!file) return;
    const form = new FormData();
    form.set("treeId", treeId);
    if (personId) form.set("personId", personId);
    form.set("file", file);

    const response = await fetch("/api/v1/media", {
      method: "POST",
      body: form,
    });
    if (response.ok) {
      setFile(null);
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  async function handleDelete(id: string) {
    const response = await fetch(`/api/v1/media/${id}`, { method: "DELETE" });
    if (response.ok) {
      setStatus("success");
      router.refresh();
    }
  }

  const filterTabs: { key: FilterKey; label: string }[] = [
    { key: "all", label: messages.media.filterAll },
    { key: "photos", label: messages.media.filterPhotos },
    { key: "documents", label: messages.media.filterDocuments },
    { key: "archives", label: messages.media.filterArchives },
  ];

  return (
    <>
      {showFilters && (
        <div className="media-filter-tabs" role="group" aria-label={messages.media.title}>
          {filterTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={
                filter === tab.key ? "media-filter-tab media-filter-tab-active" : "media-filter-tab"
              }
              aria-pressed={filter === tab.key}
              onClick={() => setFilter(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <Wrapper plain={showFilters} testId="media-gallery">
        {!showFilters && <h3 className="card-title">{messages.media.title}</h3>}
        {filtered.length === 0 ? (
          <EmptyState
            testId="empty-media"
            title={showFilters ? messages.media.emptyCategoryTitle : emptyLabel ?? messages.media.empty}
            subtitle={showFilters ? messages.media.emptyCategorySubtitle : emptySubtitle}
          />
        ) : (
          <ul className="media-grid">
            {filtered.map((media) => (
              <li key={media.id} className="media-item">
                <a
                  className="media-thumb"
                  href={`/api/v1/media/${media.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>{media.type}</span>
                </a>
                <div className="media-info">
                  <span className="media-filename">
                    {media.title ?? media.filename}
                  </span>
                  <span className="list-item-meta">{formatSize(media.size)}</span>
                </div>
                {media.sensitivity === "SENSITIVE" && (
                  <Badge>{messages.media.sensitive}</Badge>
                )}
                <button
                  type="button"
                  className="media-delete"
                  onClick={() => handleDelete(media.id)}
                  aria-label={`${messages.media.delete} : ${media.filename}`}
                >
                  {messages.media.delete}
                </button>
              </li>
            ))}
          </ul>
        )}

        {showUpload && (
          <div className="media-upload">
            <input
              type="file"
              aria-label={messages.media.fileLabel}
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <Button onClick={handleUpload} disabled={!file}>
              {messages.media.upload}
            </Button>
          </div>
        )}
        {status === "success" && (
          <p role="status" className="status-msg status-success">
            {messages.media.uploaded}
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="status-msg status-error">
            {messages.media.error}
          </p>
        )}
      </Wrapper>
    </>
  );
}

/** Évite le double cadre : la vue d'ensemble d'un arbre (filtres + panneau
 * vide en pointillés) n'a pas besoin d'une carte englobante en plus. */
function Wrapper({
  plain,
  testId,
  children,
}: {
  plain: boolean;
  testId: string;
  children: React.ReactNode;
}) {
  if (plain) {
    return <div data-testid={testId}>{children}</div>;
  }
  return <Card data-testid={testId}>{children}</Card>;
}
