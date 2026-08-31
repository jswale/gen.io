import { describe, expect, it } from "vitest";
import {
  isMediaSensitivity,
  isMediaType,
  isMediaVisibility,
  MEDIA_SENSITIVITY,
  MEDIA_TYPES,
  MEDIA_VISIBILITY,
  mediaTypeFromMime,
  sha256,
} from "./media";

describe("media", () => {
  it("reconnaît les types, visibilités et sensibilités", () => {
    expect(isMediaType(MEDIA_TYPES.PHOTO)).toBe(true);
    expect(isMediaType("BLOB")).toBe(false);
    expect(isMediaVisibility(MEDIA_VISIBILITY.TREE_MEMBERS)).toBe(true);
    expect(isMediaVisibility("WORLD")).toBe(false);
    expect(isMediaSensitivity(MEDIA_SENSITIVITY.SENSITIVE)).toBe(true);
    expect(isMediaSensitivity("TOP")).toBe(false);
  });

  it("déduit le type depuis le MIME", () => {
    expect(mediaTypeFromMime("image/jpeg")).toBe(MEDIA_TYPES.PHOTO);
    expect(mediaTypeFromMime("application/pdf")).toBe(MEDIA_TYPES.PDF);
    expect(mediaTypeFromMime("audio/mpeg")).toBe(MEDIA_TYPES.AUDIO);
    expect(mediaTypeFromMime("video/mp4")).toBe(MEDIA_TYPES.VIDEO);
    expect(mediaTypeFromMime("text/plain")).toBe(MEDIA_TYPES.DOCUMENT);
    expect(mediaTypeFromMime("application/octet-stream")).toBe(
      MEDIA_TYPES.OTHER,
    );
  });

  it("calcule un checksum SHA-256 déterministe", () => {
    const a = sha256(new TextEncoder().encode("bonjour"));
    const b = sha256(new TextEncoder().encode("bonjour"));
    const c = sha256(new TextEncoder().encode("bonsoir"));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});