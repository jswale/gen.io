// Géocodage d'un lieu par son nom, via l'API Nominatim (OpenStreetMap).
// Utilisé pour placer les lieux d'une personne sur une carte (fiche
// personne). Le résultat est mis en cache sur le `Place` en base
// (latitude/longitude) pour ne géocoder chaque lieu qu'une seule fois.

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

export type Coordinates = {
  latitude: number;
  longitude: number;
  countryCode?: string;
  // Adresse normalisée telle que reconstruite par Nominatim
  // (`display_name`) — proposée comme renommage suggéré, jamais appliquée
  // automatiquement (voir `Place.normalizedName` dans le schéma).
  displayName?: string;
};

/** Distingue explicitement « lieu introuvable » (résultat vide de
 * Nominatim — une vraie absence de correspondance) de « débit dépassé même
 * après retries » (`rate-limited` — l'appelant ne doit PAS marquer le lieu
 * comme scanné dans ce cas, sous peine de le figer à tort en « non
 * localisé » alors qu'il n'a simplement pas pu être interrogé). */
export type GeocodeResult =
  | { status: "found"; coordinates: Coordinates }
  | { status: "not-found" }
  | { status: "rate-limited" };

// Nominatim impose au plus une requête par seconde, tous appelants
// confondus (politique d'usage). Les lieux d'un arbre étant résolus un par
// un depuis le client (voir `PlacesHeatMap`/`PersonPlacesMap`), un simple
// délai entre les tentatives d'un même lieu ne suffit pas : deux lieux
// différents peuvent être demandés à quelques millisecondes d'intervalle.
// Ce verrou, au niveau du module, sérialise donc TOUTES les requêtes
// sortantes vers Nominatim, quel que soit le lieu ou la requête HTTP
// entrante qui les déclenche.
let nextRequestAt = 0;
async function throttle(): Promise<void> {
  const now = Date.now();
  const wait = Math.max(0, nextRequestAt - now);
  nextRequestAt = Math.max(now, nextRequestAt) + 1100;
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}

const MAX_RATE_LIMIT_RETRIES = 3;

/** Un `429`/`503` de Nominatim signale une limite de débit ponctuelle, pas
 * une absence de résultat — le confondre avec « lieu introuvable » fait
 * perdre à tort jusqu'au repli le plus général (ex. le simple nom du pays,
 * qui existe forcément) lors d'une résolution en lot de nombreux lieux.
 * On retente donc ces statuts avec un backoff, distinctement d'un résultat
 * vide (qui, lui, signifie bien « introuvable »). */
async function geocodeQuery(query: string, attempt = 0): Promise<GeocodeResult> {
  await throttle();
  // `addressdetails=1` fait renvoyer par Nominatim la décomposition
  // administrative du résultat (dont `country_code`), utilisée pour
  // afficher le drapeau du pays sur la fiche personne sans appel séparé.
  const url = `${NOMINATIM_URL}?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(query)}`;
  try {
    const response = await fetch(url, {
      headers: {
        // Exigé par la politique d'usage de Nominatim pour identifier l'appelant.
        "User-Agent": "gen.io (genealogy app; contact: jonathan@swale.fr)",
        Accept: "application/json",
      },
    });
    if (response.status === 429 || response.status === 503) {
      if (attempt >= MAX_RATE_LIMIT_RETRIES) return { status: "rate-limited" };
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
      return geocodeQuery(query, attempt + 1);
    }
    if (!response.ok) return { status: "not-found" };
    const results = (await response.json()) as {
      lat: string;
      lon: string;
      display_name?: string;
      address?: { country_code?: string };
    }[];
    const first = results[0];
    if (!first) return { status: "not-found" };
    const latitude = Number(first.lat);
    const longitude = Number(first.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return { status: "not-found" };
    const countryCode = first.address?.country_code?.toUpperCase();
    return {
      status: "found",
      coordinates: {
        latitude,
        longitude,
        ...(countryCode ? { countryCode } : {}),
        ...(first.display_name ? { displayName: first.display_name } : {}),
      },
    };
  } catch {
    // Erreur réseau ponctuelle : traitée comme un rate-limit (on ne sait
    // pas si Nominatim aurait répondu), pour retenter plutôt que de figer
    // le lieu comme introuvable à tort.
    return { status: "rate-limited" };
  }
}

/** Met en forme un nom de lieu brut (souvent issu d'un import GEDCOM) en
 * une hiérarchie « le plus précis, …, le plus général » séparée par des
 * virgules, pour que `geocodePlaceName` puisse replier progressivement sur
 * les segments les plus généraux :
 *   - « Nom - Pays » / « Nom (27) - Pays » : le tiret sépare aussi une
 *     hiérarchie (le pays doit devenir un segment de repli à part entière) ;
 *   - « (27) », « (80) »… : codes de département entre parenthèses, bruit
 *     pour la recherche libre de Nominatim, retirés ;
 *   - « Bingley.Yorkshire.England. » : certaines entrées utilisent le point
 *     comme séparateur hiérarchique plutôt que la virgule. */
function normalizePlaceName(raw: string): string {
  let name = raw.trim();
  name = name.replace(/\s+-\s+/g, ", ");
  name = name.replace(/\s*\([^)]*\)/g, "");
  if (!name.includes(",") && /[a-zà-ÿ]\.\s*[A-ZÀ-Ý]/.test(name)) {
    name = name.replace(/\./g, ",");
  }
  return name
    .replace(/\s*,\s*/g, ", ")
    .replace(/,\s*$/, "")
    .trim();
}

/** Résout un nom de lieu en coordonnées via Nominatim.
 *
 * Un lieu importé (GEDCOM…) est souvent une adresse précise que Nominatim
 * ne reconnaît pas telle quelle (ex. « Wescoe Hill Lane, Harewood,
 * Yorkshire, England » ne renvoie aucun résultat). On retente alors en
 * retirant progressivement le segment le plus précis (le premier, avant
 * la première virgule), jusqu'à trouver une correspondance — au pire, la
 * localité ou le pays. Un nom réduit à une seule localité sans indication
 * de pays (ex. « Gouvieux ») retente enfin avec « , France » : les lieux
 * de ce type dans les arbres importés sont, en pratique, presque toujours
 * français.
 *
 * Dès qu'un segment renvoie `rate-limited` (débit Nominatim dépassé même
 * après retries), on arrête immédiatement et on renvoie ce statut pour
 * tout l'appel : les segments suivants se heurteraient très probablement
 * au même blocage, et l'appelant ne doit pas marquer le lieu comme
 * définitivement « introuvable » dans ce cas (voir `GeocodeResult`). */
export async function geocodePlaceName(name: string): Promise<GeocodeResult> {
  const segments = normalizePlaceName(name)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return { status: "not-found" };

  for (let i = 0; i < segments.length; i += 1) {
    const result = await geocodeQuery(segments.slice(i).join(", "));
    if (result.status === "rate-limited") return result;
    if (result.status === "not-found") continue;

    // Un lieu à plusieurs segments qui ne résout qu'au dernier segment seul
    // (typiquement juste le nom du pays, ex. « Précy-Sur-Oise, Oise,
    // Hauts-De-France, France » replié jusqu'à « France ») donne des
    // coordonnées peu précises — utiles pour la carte, mais suggérer ce
    // seul segment comme renommage ferait perdre toute la précision
    // d'origine. On garde les coordonnées, on écarte juste la suggestion.
    if (segments.length > 1 && i === segments.length - 1) {
      return {
        status: "found",
        coordinates: {
          latitude: result.coordinates.latitude,
          longitude: result.coordinates.longitude,
          countryCode: result.coordinates.countryCode,
        },
      };
    }
    return result;
  }

  if (segments.length === 1) {
    return geocodeQuery(`${segments[0]}, France`);
  }
  return { status: "not-found" };
}
