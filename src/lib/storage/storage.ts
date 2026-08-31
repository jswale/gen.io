import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";

// Stockage abstrait des fichiers médias. En dev, les fichiers sont écrits
// dans .storage/media/ ; en prod, on brancherait un bucket objet.

const STORAGE_DIR = path.resolve(process.cwd(), ".storage", "media");

export async function storeMedia(
  storageReference: string,
  data: Uint8Array,
): Promise<void> {
  await mkdir(STORAGE_DIR, { recursive: true });
  await writeFile(path.join(STORAGE_DIR, storageReference), data);
}

export async function readMedia(storageReference: string): Promise<Buffer> {
  return readFile(path.join(STORAGE_DIR, storageReference));
}

export async function deleteMedia(storageReference: string): Promise<void> {
  await unlink(path.join(STORAGE_DIR, storageReference)).catch(() => {
    // fichier déjà absent : rien à faire
  });
}

/** Génère une référence de stockage unique (date + hash). */
export function makeStorageReference(checksum: string, ext: string): string {
  return `${Date.now()}-${checksum.slice(0, 12)}${ext}`;
}