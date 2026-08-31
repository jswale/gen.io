// Modèle des médias (voir plan.md §11).
// Les originaux sont conservés ; miniatures et dérivés sont distincts.
// Le stockage est abstrait (local en dev), le checksum garantit l'intégrité.

import { createHash } from "node:crypto";

export const MEDIA_TYPES = {
  PHOTO: "PHOTO",
  DOCUMENT: "DOCUMENT",
  SCAN: "SCAN",
  AUDIO: "AUDIO",
  VIDEO: "VIDEO",
  PDF: "PDF",
  OTHER: "OTHER",
} as const;

export type MediaType = (typeof MEDIA_TYPES)[keyof typeof MEDIA_TYPES];

export const MEDIA_VISIBILITY = {
  PRIVATE: "PRIVATE",
  TREE_MEMBERS: "TREE_MEMBERS",
  PUBLIC: "PUBLIC",
} as const;

export type MediaVisibility =
  (typeof MEDIA_VISIBILITY)[keyof typeof MEDIA_VISIBILITY];

export const MEDIA_SENSITIVITY = {
  NORMAL: "NORMAL",
  SENSITIVE: "SENSITIVE",
} as const;

export type MediaSensitivity =
  (typeof MEDIA_SENSITIVITY)[keyof typeof MEDIA_SENSITIVITY];

export function isMediaType(value: unknown): value is MediaType {
  return Object.values(MEDIA_TYPES).includes(value as MediaType);
}

export function isMediaVisibility(value: unknown): value is MediaVisibility {
  return Object.values(MEDIA_VISIBILITY).includes(value as MediaVisibility);
}

export function isMediaSensitivity(value: unknown): value is MediaSensitivity {
  return Object.values(MEDIA_SENSITIVITY).includes(value as MediaSensitivity);
}

/** Type suggéré d'après le MIME type. */
export function mediaTypeFromMime(mimeType: string): MediaType {
  if (mimeType.startsWith("image/")) return MEDIA_TYPES.PHOTO;
  if (mimeType === "application/pdf") return MEDIA_TYPES.PDF;
  if (mimeType.startsWith("audio/")) return MEDIA_TYPES.AUDIO;
  if (mimeType.startsWith("video/")) return MEDIA_TYPES.VIDEO;
  if (mimeType.startsWith("text/")) return MEDIA_TYPES.DOCUMENT;
  return MEDIA_TYPES.OTHER;
}

/** Checksum SHA-256 du contenu (intégrité et déduplication). */
export function sha256(data: Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}