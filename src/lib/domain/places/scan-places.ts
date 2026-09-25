// Scan en tâche de fond des lieux non encore géocodés (`Place.scanned =
// false`) : un lieu à la fois, tous arbres confondus, en s'appuyant sur le
// même throttle/backoff que la résolution à la demande (`geocode.ts`) pour
// respecter la limite de débit de Nominatim. Démarré une seule fois au
// lancement du serveur (voir `instrumentation.ts`).

import { prisma } from "@/lib/db/prisma";
import { geocodePlaceName } from "./geocode";

// Aucun lieu en attente, ou débit Nominatim dépassé : on repasse vérifier
// après ce délai plutôt que de marteler la base — ou l'API — en boucle
// serrée.
const IDLE_POLL_INTERVAL_MS = 15_000;

export type ScanOutcome = "processed" | "empty" | "rate-limited";

/** Prend le plus ancien lieu non scanné et tente de le géocoder.
 *
 * `scanned: true` n'est posé que pour un résultat définitif — trouvé ou
 * réellement introuvable — jamais pour un `rate-limited` : le confondre
 * avec « introuvable » figerait à tort le lieu en « non localisé » alors
 * qu'il n'a simplement pas pu être interrogé (voir `geocode.ts`). Un lieu
 * rate-limited reste donc `scanned: false` et sera retenté plus tard, sans
 * perte d'information. */
export async function scanNextPlace(): Promise<ScanOutcome> {
  const place = await prisma.place.findFirst({
    where: { scanned: false },
    orderBy: { createdAt: "asc" },
  });
  if (!place) return "empty";

  const result = await geocodePlaceName(place.name);
  if (result.status === "rate-limited") return "rate-limited";

  await prisma.place.update({
    where: { id: place.id },
    data: {
      scanned: true,
      ...(result.status === "found"
        ? {
            latitude: result.coordinates.latitude,
            longitude: result.coordinates.longitude,
            countryCode: result.coordinates.countryCode,
            normalizedName: result.coordinates.displayName,
          }
        : {}),
    },
  });
  return "processed";
}

let started = false;

/** Démarre la boucle de scan en tâche de fond. Idempotent : un second appel
 * (rechargement à chaud en développement, double import…) est ignoré. */
export function startPlaceScanner(): void {
  if (started) return;
  started = true;

  async function loop() {
    let outcome: ScanOutcome = "empty";
    try {
      outcome = await scanNextPlace();
    } catch {
      // Erreur réseau/DB transitoire : on retente au prochain passage
      // plutôt que d'arrêter définitivement la boucle de fond.
    }
    setTimeout(loop, outcome === "processed" ? 0 : IDLE_POLL_INTERVAL_MS);
  }

  void loop();
}
