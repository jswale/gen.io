/**
 * Décode un fichier GEDCOM en respectant son charset déclaré (ligne `1 CHAR`)
 * plutôt que de supposer l'UTF-8. La plupart des exports (MyHeritage,
 * Geneanet…) déclarent `ANSI` — le codepage Windows-1252, un encodage 8 bits
 * — décoder ses octets accentués en UTF-8 les corrompt en « � » (voir le même
 * correctif appliqué à `scripts/sample-lib.cjs`, script d'import CLI).
 */
export function decodeGedcomText(buffer: ArrayBuffer): string {
  const header = new TextDecoder("ascii").decode(buffer.slice(0, 2000));
  const charset = /^\s*1\s+CHAR\s+(\S+)/im.exec(header)?.[1]?.toUpperCase();
  const encoding = charset === "UTF-8" || charset === "UNICODE" ? "utf-8" : "windows-1252";
  return new TextDecoder(encoding).decode(buffer);
}
