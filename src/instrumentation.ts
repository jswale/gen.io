// Point d'entrée Next.js exécuté une fois au démarrage du serveur (voir
// https://nextjs.org/docs/app/guides/instrumentation). Sert ici à lancer le
// scan en tâche de fond des lieux non géocodés — inutile côté edge runtime.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startPlaceScanner } = await import("@/lib/domain/places/scan-places");
    startPlaceScanner();
  }
}
