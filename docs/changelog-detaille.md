# Changelog — Généalogie V1

## [Non publié] · Page Version

### Ajouté

- **Lien « Version » dans le menu du compte** (barre du haut) vers la nouvelle page `/version`, qui affiche l'historique des versions en rendant `CHANGELOG.md` (`Changelog`, `src/features/version/`, mini-parseur Markdown : titres, listes, gras, code). Libellés FR/EN dans `messages.version`.

### Tests

- `Changelog.test.tsx` (nouveau, 2) et `NavBar.test.tsx` (+1 : lien `/version` dans le menu).

## [Non publié] · Numérotation Sosa des ascendants (itération 16o)

### Ajouté

- **Numéro Sosa-Stradonitz** sur la fiche personne (`/people/[slug]`, zone de gauche), pour tout ascendant direct de la personne centrale de l'arbre (elle-même incluse, numéro 1) : affiche « N° Sosa {n} » à côté du badge de genre — père toujours pair (2n), mère toujours impaire (2n+1), calculé en descendant depuis la personne centrale le long des relations PARENT_CHILD (`computeSosaNumbers`, `lib/domain/genealogy/sosa.ts`). Absent pour toute personne qui n'est pas un ascendant direct (conjoint, fratrie, descendant) — la numérotation Sosa n'a de sens que pour la lignée ascendante. La personne centrale suit la même résolution que le discriminant visuel de l'arbre (itération 16k) : `Tree.rootPersonId` si défini, sinon la personne la plus reliée de l'arbre (`resolveGenealogyCenter`), pour rester cohérent avec l'étoile déjà affichée ailleurs. Volontairement absent du popup de l'arbre (`PersonPopup`) — demande explicite de limiter l'affichage à la fiche complète.
- Un genre inconnu ou non binaire (ou un unique parent connu sans genre) comble l'emplacement Sosa restant dans un ordre déterministe (tri par id), pour rester stable d'un chargement à l'autre.

### Tests

- `sosa.test.ts` (nouveau, 8 : racine seule, père/mère, grands-parents sur plusieurs générations, mère seule connue en 2n+1, père seul connu en 2n, ordre déterministe entre deux genres inconnus, absence pour conjoint/fratrie/descendant, garde anti-cycle). Suite complète verte, `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/famille-beaumont` (genres tous inconnus dans ce jeu de données) : fiche de la personne centrale affiche « N° Sosa 1 » à côté du badge de genre (espacement horizontal `margin-left`, les deux badges étant des `<span>` en ligne sur la même rangée — un premier essai en `margin-top` n'avait aucun effet visible pour cette raison), ses deux parents « N° Sosa 2 » et « N° Sosa 3 » (ordre déterministe faute de genre renseigné), un enfant de la personne centrale n'affiche aucun numéro.

## [Non publié] · Suppression des dates approximatives

### Retiré

- **Notion de date approximative** (`approximate`/`qualifier` de `DateValue`) : la case « Date approximative » du champ de date partagé (`DateValueField`) disparaît, ainsi que le formatage « vers/avant/après » (`formatDateValue`). Les dates ne sont plus que partielles (année seule, mois/année, ou complète) ou en intervalle — `AddFactModal`, `PersonQuickAddForm`, `NewTreeWizard` et `PersonPopup` sont adaptés en conséquence. Les données existantes en base (`Event.date`, JSON) ont été nettoyées de ces clés.

### Tests

- `date.test.ts`, `DateValueField.test.tsx`, `AddFactModal.test.tsx`, `Timeline.test.tsx`, `event.api.test.ts`, `event.test.ts` : les cas liés à `approximate`/`qualifier` sont retirés ou adaptés.

## [Non publié] · Étoile en haut à gauche du popup (itération 16n)

### Modifié

- **Action « Définir comme personne centrale » du popup détail** (itération 16m) : le badge/bouton en bas du popup est retiré, remplacé par une **icône étoile en haut à gauche** de la modale (symétrique à la croix de fermeture, en haut à droite) — vide et cliquable si la personne du popup n'est pas la centrale, pleine et désactivée sinon. Reste visible quel que soit le mode affiché du popup (détail, ajout, modification rapide), pas seulement en vue détail. Même mécanique (`handleSetCenter`, `POST /api/v1/trees/[id]/root-person`) et même icône que `RootPersonStar` (itération 16m) — cohérence visuelle entre les trois surfaces (tuile de l'arbre, fiche complète, popup). `messages.persons.settingRootPerson` (libellé de bouton texte « Définition en cours… ») devient mort avec la disparition du bouton et est supprimé.

### Tests

- `GenealogyTreeLoader.test.tsx` : le test bout en bout de l'itération 16m est adapté au nouveau contrôle unique (`aria-pressed`/`disabled` sur `person-popup-set-center`) au lieu de deux testid distincts (badge vs bouton). Suite complète verte, `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/sample` (via DOM/JS, capture d'écran indisponible dans cette session) : étoile en haut à gauche du popup, pleine et désactivée pour la personne déjà centrale ; clic sur l'étoile d'une autre personne (Josette) → `aria-pressed` passe à `true` immédiatement. `rootPersonId` remis à `null` après vérification.

## [Non publié] · Depuis le popup de l'arbre, et étoile sur la fiche (itération 16m)

### Ajouté

- **Action « Définir comme personne centrale » directement dans le popup détail** de l'arbre généalogique (`PersonPopup`) : jusqu'ici disponible seulement sur la fiche complète (`/people/[slug]`, itération 16l), peu découvrable pour qui navigue surtout dans l'arbre. Badge si la personne du popup est déjà la centrale, bouton sinon — `GenealogyTreeLoader` rend `centerId` modifiable (`useState` avec setter, plus figé une fois pour toutes) et le met à jour aussitôt après un appel réussi : le discriminant visuel de l'arbre (itération 16k) se déplace immédiatement, sans recharger la page.

### Modifié

- **Fiche personne complète** : le bouton texte « Définir comme personne centrale » est retiré, remplacé par une **étoile** dans l'en-tête, à côté du nom (`RootPersonStar`, nouveau composant) — vide et cliquable si ce n'est pas la personne centrale, pleine et statique sinon. Même icône que le discriminant de l'arbre généalogique, pour une cohérence visuelle entre les trois surfaces (fiche, popup, tuile de l'arbre). `PersonIdentity` revient à sa forme d'origine (nom + badge « vivant » seulement) ; `SetRootPersonButton` (bouton texte, itération 16l) est supprimé, remplacé par `RootPersonStar`.

### Tests

- `RootPersonStar.test.tsx` (nouveau, 2 : étoile pleine non cliquable si déjà centrale, étoile vide qui appelle l'API et rafraîchit sinon). `PersonIdentity.test.tsx` revenu à ses 2 tests d'origine. `GenealogyTreeLoader.test.tsx` (+1, bout en bout : la personne centrale de départ affiche le badge dans son popup, une autre personne affiche le bouton, cliquer dessus fait apparaître le badge immédiatement puis disparaître de l'ancienne personne centrale). Suite complète verte, `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/sample` : depuis le popup de Jonathan (pas centrale), clic sur le bouton → badge affiché dans le popup **et** discriminant déplacé sur sa case dans l'arbre, sans fermer le popup ni recharger la page. Sur `/people/jonathan`, étoile vide à côté du nom, pleine et désactivée après clic. `rootPersonId` remis à `null` après chaque vérification.

## [Non publié] · Définir la personne centrale depuis une fiche (itération 16l)

### Ajouté

- **Sur la fiche personne** (`/people/[slug]`), indication de son statut par rapport à la personne centrale de l'arbre : badge « Personne centrale de cet arbre » si c'est elle (`Tree.rootPersonId === person.id`), sinon bouton **« Définir comme personne centrale »** — permet de changer `rootPersonId` **depuis n'importe quelle autre fiche**, sans repasser par l'assistant de création. Après confirmation, la page se rafraîchit (`router.refresh()`) et affiche aussitôt le badge.
- **`POST /api/v1/trees/[id]/root-person`** (nouveau, `{ personId }`) : valide que la personne appartient bien à l'arbre (404 sinon) avant de mettre à jour `Tree.rootPersonId`, versionné (`recordChange`).
- **`SetRootPersonButton`** (`src/features/persons/`, nouveau composant client) : bouton + gestion d'erreur, utilisé par `PersonIdentity` (étendue de trois props facultatives — `treeId`, `personId`, `isRootPerson` — sans arbre rattaché, ni badge ni bouton).

### Tests

- `root-person.api.test.ts` (4 : définit la personne centrale, remplace celle déjà définie, rejette une personne hors de l'arbre, rejette une requête sans `personId`). `PersonIdentity.test.tsx` (+3 : rien sans arbre rattaché, badge si centrale, bouton + appel API sinon). Suite complète verte, `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/sample` : depuis la fiche de Jonathan (pas centrale), clic sur « Définir comme personne centrale » → badge affiché immédiatement sur sa fiche **et** le discriminant visuel (itération 16k) se déplace sur sa case dans l'arbre généalogique. `rootPersonId` remis à `null` après vérification (état d'origine : Claire choisie automatiquement comme la plus reliée).

## [Non publié] · Discriminant visuel de la personne centrale (itération 16k)

### Ajouté

- **Repère visuel sur la fiche de la personne centrale** de l'arbre généalogique (`PersonBlock.isCenter`) : bordure ambre plus épaisse + petit badge étoile en haut à gauche de la boîte, `title="Personne centrale de cet arbre"`. Répond à une confusion observée : sans personne souche définie (`Tree.rootPersonId`), la personne centrale du chargement initial n-2/n+2 est choisie automatiquement (la plus reliée de l'arbre — voir `resolveGenealogyCenter`, itération 15) et peut ne pas être celle attendue intuitivement (ex. sur `/trees/sample`, c'est Claire, pas Jonathan) ; ce repère rend ce choix visible plutôt que silencieux.
- **`GenealogyTreeLoader`** fige `centerId` à `initial.centerId` (valeur de départ, jamais mise à jour par les extensions ultérieures — `handleExpand` renvoie aussi un `centerId`, mais avec un sens différent : le point de départ de CETTE extension précise, pas la personne centrale de l'arbre) et le transmet à `GenealogyTree` via un nouveau contrôleur `centerId`.

### Corrigé (pendant le développement)

- **Badge polluant le nom accessible du lien** : un premier essai posait `aria-label` sur le badge, à l'intérieur du `<Link>` de la fiche — l'algorithme de calcul du nom accessible remonte le texte/aria-label de TOUS les descendants, donnant au lien un nom du type « Personne centrale de cet arbreJonathan » au lieu de « Jonathan » seul (repéré par un test existant qui cherchait le lien par son nom exact, avant toute vérification visuelle). Corrigé en `aria-hidden="true"` sur le badge (purement décoratif, l'info reste disponible visuellement via `title` au survol) — le lien retrouve son nom accessible exact.

### Tests

- `GenealogyTree.test.tsx` (+2 : badge et classe présents sur la personne dont l'id correspond à `centerId`, absents sur les autres et absents sans `centerId` fourni — plus la non-régression du nom accessible du lien, qui aurait détecté seule le bug ci-dessus). Suite complète verte, `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/sample` : badge et bordure confirmés sur Claire (la personne centrale réelle de cet arbre, vérifiée en base — `Tree.rootPersonId` est `null`), absents des autres fiches.

## [Non publié] · Modification rapide depuis le popup (itération 16j)

### Ajouté

- **Bouton « Modifier »** dans le popup détail de l'arbre généalogique, entre « Profil » et « Ajouter » : ouvre un formulaire (réutilise `PersonQuickAddForm`) préremplie avec les valeurs actuelles — prénoms, nom, particule, suffixe, genre, statut, année/lieu de naissance, année/lieu de décès. Enregistrer renvoie à la vue détail avec les nouvelles valeurs affichées immédiatement, sans recharger la page (la fiche dans l'arbre se met aussi à jour en direct, y compris l'icône de genre).
- **`PATCH /api/v1/persons/[id]` étendu** : accepte désormais, en plus du nom (déjà supporté), des champs facultatifs `gender`, `birthDate`, `birthPlace`, `deathDate`, `deathPlace` — absents, ils ne changent rien (rétrocompatible avec `EditPersonNameForm`, qui n'envoie que `name`). `upsertLifeEvent` (nouvelle fonction) gère la naissance et le décès **chacun comme un événement unique par personne** ici (à la différence de la `Timeline`, qui peut en afficher plusieurs saisis manuellement) : met à jour l'événement existant s'il y en a un, en crée un s'il n'y en a pas, le **supprime** si date et lieu sont tous les deux effacés (contrairement à la création initiale, où l'absence de données signifie juste « rien à créer » — une modification explicite à vide signale une intention de suppression).
- **`GenealogyTreeLoader.handlePersonEdited`** : remplace une personne déjà connue par sa version modifiée dans l'état accumulé — distinct de `handlePersonAdded` (pas de nouvelle personne : ni `totalPersons` ni les indicateurs de frontière ne doivent changer).

### Tests

- `person.api.test.ts` (+3 : genre modifié et événement de naissance créé via PATCH, événement de naissance existant mis à jour plutôt que dupliqué, événement de décès supprimé quand date et lieu sont effacés). Suite complète verte en isolation, `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/sample` : formulaire de modification rapide de Jonathan préremplie avec ses valeurs actuelles ; genre changé en Homme + naissance 1980/Paris enregistrés — vérifié en base (`dev.db`) qu'un seul événement BIRTH existe (pas de doublon) et que le genre est bien à jour ; icône de genre du nœud dans l'arbre mise à jour immédiatement, sans rechargement de page. Modifications de test annulées après vérification.

## [Non publié] · Fermeture par croix, nom facultatif, liens garantis (itération 16i)

### Modifié

- **Fermeture du popup** : le bouton « Annuler » de la vue détail est retiré, remplacé par une **croix en haut à droite** de la modale (`person-popup-close`), présente dans les deux vues (détail et formulaire d'ajout). Le bouton « Annuler » du formulaire d'ajout (retour à la vue détail, pas fermeture complète) est conservé — un rôle différent, toujours utile.
- **Nom de famille facultatif** partout où une personne est créée depuis la fiche généalogique (conjoint, enfant, père/mère, frère/sœur) : `parsePersonDraft` (`person-draft.ts`) n'exige plus que les **prénoms** ; `PersonQuickAddForm` retire l'astérisque et l'attribut `required` du champ nom de famille en conséquence. Toutes les cultures n'ont pas de nom de famille au sens occidental.

### Corrigé

- **Ajout d'un enfant relié à un seul parent malgré un conjoint visible à l'écran** : la route `child` devinait le second parent uniquement si la personne avait *exactement un* conjoint connu **en base** — avec plusieurs conjoints connus (ex. Claire, mariée à Jonathan/Yannick/Marco selon les données), aucun second parent n'était ajouté, même si un seul conjoint est **affiché** (actif) à l'écran. Le popup transmet désormais explicitement le conjoint actif (`PersonPopup.activeSpouseId`, déjà calculé côté `GenealogyTreeLoader` pour l'itération 16c) ; la route valide qu'une union avec ce conjoint existe réellement avant de l'utiliser (jamais de lien arbitraire), et retombe sur l'ancienne heuristique si aucun `spouseId` n'est fourni.
- **Ajout d'un parent ne reliant qu'une seule personne de la fratrie** : la route `parents` créait un lien uniquement vers `childId`, laissant ses frères/sœurs déjà connus sans lien vers ce nouveau parent — fragmentant à tort la famille en deux groupes dans la forêt généalogique. Corrigé : le nouveau parent est désormais relié à `childId` **et à tous les enfants partageant déjà un parent avec lui** (une relation `PARENT_CHILD` par enfant, comme le fait déjà la route `sibling`). Réponse changée de `{ parent, relation }` à `{ parent, relations }` (tableau) — `NewTreeWizard.tsx` ignorait déjà ce champ, aucune rupture côté client existant hormis le test dédié, mis à jour.

### Tests

- `person-draft.test.ts` (+2 : nom de famille absent accepté, prénoms absents toujours rejetés). `genealogy-add.api.test.ts` (+5 : `spouseId` explicite lève l'ambiguïté, `spouseId` invalide ignoré, lien créé sans nom de famille, nouveau parent relié à toute la fratrie connue, un seul lien si aucune fratrie connue). `tree-root-person.api.test.ts` (mis à jour pour `relations` au pluriel). Suite complète verte en isolation (les échecs observés lors d'exécutions concurrentes avec une session pair active sur le même dépôt — `PrismaClientUnknownRequestError` sur `test.db` partagé — ont disparu à la ré-exécution isolée ; non liés à ces changements), `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/sample` : croix visible et fonctionnelle dans les deux vues ; champ nom de famille sans astérisque, bouton Enregistrer actif avec seuls les prénoms renseignés ; enfant ajouté à Jonathan (dont le conjoint actif affiché est Claire) sans nom de famille — vérifié en base que l'unique relation créée relie bien **les deux parents** (Jonathan et Claire) au nouvel enfant en une seule relation.

## [Non publié] · Menu déroulant « Ajouter » (itération 16h)

### Modifié

- **Popup détail (`PersonPopup`)** : les cinq boutons d'action, jusqu'ici listés verticalement sous un titre « Actions », sont regroupés dans un **menu déroulant « Ajouter »** (même mécanique que `SwitchSpouseButton` — fermeture au clic en dehors ou à l'Échap), positionné à **droite du bouton « Profil »** sur la même ligne. Le bouton « Profil » passe de style ghost à **couleur foncée** (`btn-primary`, l'ambre du système « Papier & encre »), pour le distinguer visuellement comme l'action principale de la fiche.
- **Style ajouté** : `.person-popup-*` n'avait en réalité **jamais reçu de CSS dédié** depuis son introduction (itération 16g) — repéré en implémentant ce correctif. Ajouté : photo circulaire, lignes naissance/décès, rangée Profil/Ajouter, menu déroulant (`globals.css`).

### Tests

- `GenealogyTreeLoader.test.tsx` mis à jour (le test bout-en-bout ouvre désormais le menu « Ajouter » avant de cliquer sur « Ajouter un conjoint »). Suite complète verte, `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/sample` : bouton Profil bien en couleur foncée, menu « Ajouter » qui s'ouvre à droite avec les quatre/cinq actions, se ferme au clic extérieur.

## [Non publié] · Popup détail et menu d'ajout (itération 16g)

### Ajouté

- **Popup détail au clic sur une fiche** de l'arbre généalogique (`PersonPopup`, `src/features/genealogy/`) : remplace la navigation directe vers `/people/[slug]` par un aperçu — photo (première `Media` de type PHOTO de la personne, sinon icône de genre), prénom(s)/nom, ligne naissance (date, lieu — masquée si inconnue), ligne décès (date, lieu) ou **« (en vie) »**, bouton **Profil** (navigue vers la fiche complète), et des boutons d'action : **Ajouter un conjoint**, **Ajouter un enfant**, **Ajouter le père**, **Ajouter la mère** (toujours proposés), **Ajouter un frère/une sœur** (seulement si au moins un parent de la personne est déjà chargé côté client — `GenealogyForest.hasParents`, réutilisé tel quel depuis l'itération 16b).
- **`GET /api/v1/persons/[id]`** enrichi : `birth`/`death` (date + lieu, dérivés des événements BIRTH/DEATH comme la fiche personne complète), `living` (dérivé via `isLiving`), `gender`, `photoMediaId` (premier média PHOTO de la personne). Rétrocompatible (champs additifs).
- **Trois nouvelles routes**, même schéma transactionnel que la route `parents` existante (`createPersonFromDraft` + relation) :
  - `POST /api/v1/trees/[id]/spouse` — `{ personId, person }` → crée la personne + relation `UNION`.
  - `POST /api/v1/trees/[id]/child` — `{ personId, person }` → crée la personne + relation `PARENT_CHILD` (`personId` comme parent). Si `personId` a **exactement un** conjoint connu (une seule relation `UNION`), il est ajouté comme second parent — avec plusieurs conjoints connus, impossible de deviner lequel est actif côté serveur (cette notion n'existe que côté client, `activeSpouseOf`), la relation reste alors à un seul parent.
  - `POST /api/v1/trees/[id]/sibling` — `{ personId, person }` → crée la personne puis la rattache via **une relation `PARENT_CHILD` par parent déjà connu** de `personId` (jamais de nouveau parent créé ; rejette avec 400 si `personId` n'a aucun parent connu). `buildGenealogyForest` unit déjà les parents d'un enfant à travers toutes ses relations (voir `tree.ts`), donc plusieurs relations à un seul parent reconstruisent exactement le même groupement de famille qu'une seule relation à deux parents.
  - La route `parents` existante et les trois nouvelles renvoient désormais aussi `relation.participations` (ajout de `include: { participations: true }` à la création) — nécessaire pour que le popup puisse fusionner la relation créée dans l'état client sans requête supplémentaire.
- **`PersonQuickAddForm`** (`src/features/persons/`, nouveau) : formulaire de saisie personne (prénoms, nom, particule, suffixe, genre, statut, naissance/décès) extrait des champs de la popup de `NewTreeWizard`, en composant contrôlé réutilisable — utilisé par les quatre flux d'ajout du popup. `NewTreeWizard.tsx` lui-même **n'a pas été refactoré** pour l'utiliser dans cette itération (périmètre volontairement limité pour ne pas risquer de régression sur un composant déjà entièrement testé) — reste une extraction propre à faire dans une itération dédiée si souhaité.
- **`GenealogyTree`/`GenealogyTreeLoader`** : nouveau contrôleur `onOpenPopup?: (personId) => void` sur `PersonBlock` — quand fourni, le clic sur une fiche appelle `event.preventDefault()` puis `onOpenPopup` au lieu de naviguer (le lien `<Link>` reste inchangé sinon, aucune régression sur les usages sans ce contrôleur, ex. les vues de comparaison dagre/react-family-tree qui gardent la navigation directe). `GenealogyTreeLoader` porte l'état du popup ouvert et fusionne la personne/relation créée dans son état accumulé (`persons`/`relations`), exactement comme `handleExpand`, mais sans requête réseau supplémentaire — la nouvelle personne apparaît immédiatement dans l'arbre sans recharger la page.

### Non fait (périmètre réduit par rapport au plan initial)

- **Fiches vides pour les parents confirmés absents** (« au clic, ouvre directement le formulaire d'ajout ») : nécessiterait de savoir, pour un slot parent donné, s'il est **confirmé absent** (vs simplement non chargé) — signal qui n'existe pas encore proprement dans l'état client actuel (`hasMoreAncestors` répond à une question différente : « reste-t-il des ascendants à charger », pas « ce parent précis existe-t-il »). Déterminer ce signal correctement nécessiterait une extension de `neighborhood.ts`/`fetch-neighborhood.ts`, hors périmètre de cette itération — reporté.
- **Extraction de `NewTreeWizard.tsx`** vers `PersonQuickAddForm` : voir ci-dessus, le nouveau composant existe et est utilisé par le popup, mais le wizard n'a pas été migré dessus.

### Découvert en testant en direct (hors périmètre, tâche de fond créée)

- **`GET /api/v1/trees/[id]/genealogy` ne filtre pas les personnes supprimées** (`Person.status = "DELETED"`, soft-delete) : une personne de test créée puis supprimée via `DELETE /api/v1/persons/[id]` restait visible dans la réponse de l'arbre généalogique. Sans rapport avec cette itération (bug préexistant dans `fetch-neighborhood.ts`) — signalé comme tâche de fond plutôt que corrigé ici, pour ne pas élargir le périmètre de cette itération.

### Tests

- Nouveaux : `genealogy-add.api.test.ts` (7 : conjoint créé + relation UNION, rejet hors-arbre, enfant relié au seul parent, enfant relié aux deux parents si un seul conjoint connu, pas de second parent deviné si plusieurs conjoints connus, frère/sœur rattaché à chaque parent connu, rejet si aucun parent connu). `person.api.test.ts` (+2 : enrichissement naissance/décès/photo, personne non vivante après événement DEATH). `GenealogyTreeLoader.test.tsx` (+1, bout en bout : clic ouvre le popup, ajout d'un conjoint via le formulaire fusionne la nouvelle personne sans recharger). Suite complète verte (seul échec restant `FamilyChart.test.tsx`, préexistant et sans rapport), `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/sample` : popup ouvert au clic sur Jonathan (photo par défaut, « (en vie) », bouton Profil fonctionnel) ; « Ajouter un frère/une sœur » absent tant que les parents de Jonathan ne sont pas chargés, apparaît après « Afficher tout » ; ajout d'un enfant depuis le popup fait apparaître la nouvelle personne dans l'arbre au bon endroit (même rangée que les enfants existants), sans rechargement de page.

## [Non publié] · Comparaison de mise en page (react-family-tree) (itération 16f)

### Ajouté

- **Section « Comparaison : react-family-tree »**, sous celle de dagre en tête de `/trees/[slug]` : rend la même forêt complète via [react-family-tree](https://github.com/SanichKotikov/react-family-tree) (+ son moteur de layout [relatives-tree](https://github.com/SanichKotikov/relatives-tree)) — bibliothèque headless **spécifiquement conçue pour les arbres généalogiques** (fratrie, conjoints multiples, remariages nativement supportés), à la demande de l'utilisateur après avoir jugé le rendu dagre « pas bon et pas esthétique » et demandé une bibliothèque dédiée.
- **`toRelativesTreeNodes(forest)`** (`src/lib/domain/genealogy/relatives-tree-data.ts`) : convertit la forêt (parcours similaire à `dagre-layout.ts`) vers le format relationnel complet attendu par la bibliothèque — parents/enfants/fratrie/conjoints par personne (pas des positions, la bibliothèque calcule elle-même sa mise en page à partir d'une personne d'ancrage `rootId`). Fratrie déduite du partage d'au moins un parent commun ; `rootId` choisi comme la personne la plus reliée (heuristique locale, même esprit que `pickMainId` de `family-chart-data.ts`).
- **`GenealogyTreeRelativesTree`** (`src/features/genealogy/GenealogyTreeRelativesTree.tsx`) : cartes personne réutilisant les mêmes classes CSS que les deux autres vues.

### Découverte pendant la comparaison (pas un bug de notre conversion)

- **`react-family-tree` ne rend qu'une seule composante connexe par instance** (une `rootId`, un arbre) — contrairement à React Flow (dagre ou le moteur maison), qui affiche plusieurs arbres disjoints côte à côte dans un même canevas. Sur `/trees/sample`, Claire a trois conjoints connus (Jonathan, Yannick, Marco) ; `buildGenealogyForest` n'en retient qu'un par défaut (le premier rencontré, sans préférence explicite — comportement documenté depuis l'itération 16a), ici Yannick plutôt que Jonathan. Résultat : `genealogyForest` contient deux arbres disjoints (Josette/Patrick/Jonathan/Sarah/Russel/Jude d'un côté, Claire/Yannick/Julie/Laurence/Gerard de l'autre) — la première implémentation, qui ne passait qu'un seul `rootId` global à la bibliothèque, faisait **disparaître silencieusement** toute une branche (celle non reliée à la racine choisie), donnant à tort l'impression d'un bug de la bibliothèque ou de notre conversion. Diagnostiqué en comparant les données réellement transmises (avant tout jugement visuel) entre les deux composants de comparaison sur le même chargement de page.
- **Corrigé** : chaque famille de premier niveau de `forest` étant déjà une composante connexe indépendante (garanti par `buildGenealogyForest`), `GenealogyTreeRelativesTree` instancie désormais **un `ReactFamilyTree` par famille racine**, empilées verticalement (séparateur visuel) — aucune branche déconnectée n'est plus perdue.

### Tests

- Nouveaux : `relatives-tree-data.test.ts` (4 : relations parents/enfants/conjoints réciproques, fratrie déduite d'un parent partagé, pivot "elsewhere" inclus comme nœud complet avec sa filiation, racine choisie pour une forêt non vide / absente pour une forêt vide). Suite complète verte, `tsc --noEmit` et lint propres (cast documenté pour les `const enum` `RelType`/`Gender` de `relatives-tree`, non importables sous isolatedModules).
- **Vérification manuelle** sur `/trees/sample` (chargement direct, sans clic) : les deux arbres disjoints s'affichent désormais tous les deux, empilés.

## [Non publié] · Comparaison de mise en page (dagre) (itération 16e)

### Ajouté

- **Section « Comparaison : mise en page automatique (dagre) »**, en tête de la fiche arbre (`/trees/[slug]`), au-dessus de « Vue d'ensemble » : rend **la même forêt généalogique complète** que family-chart, mais positionnée par [dagre](https://github.com/dagrejs/dagre) (algorithme de layout de graphe générique, style Sugiyama) plutôt que le moteur maison (`layout.ts`). Motivation : chaque cas particulier de couple/fratrie/ascendance rencontré cette session (itérations 16a-16d) a demandé un correctif sur-mesure du moteur maison — dagre résout génériquement le placement par rang et l'ordonnancement au sein d'un rang (minimisation des croisements), sans connaissance du domaine généalogique, pour comparer objectivement la qualité du rendu automatique face au moteur maison sur les mêmes données.
- **`layoutGenealogyWithDagre(forest)`** (`src/lib/domain/genealogy/dagre-layout.ts`) : parcourt la forêt (nouvelle fonction `collectGraph`, garde anti-répétition par clé de famille) pour en extraire un graphe simple — une personne par nœud, une arête union par couple, une arête child par lien parent→enfant (**un trait par parent**, contrairement au tronc partagé du moteur maison : dagre n'a pas cette notion, chaque lien est indépendant). Rendu compatible `GenealogyLayout` (mêmes types que `layout.ts`), réutilisable par n'importe quel composant de rendu déjà positionné-agnostique.
- **`GenealogyTreeDagre`** (`src/features/genealogy/GenealogyTreeDagre.tsx`) : composant de rendu minimal (React Flow, cartes personne réutilisant les classes CSS existantes) — délibérément sans les boutons d'extension/bascule du composant principal, pour rester un simple aperçu de comparaison.

### Corrigé (pendant le développement de cette comparaison)

- **Lien ascendant → pivot manquant dans `collectGraph`** : les enfants de type "elsewhere" (le pivot d'une ascendance affichée, déjà rendu ailleurs — voir itération 16b) étaient entièrement ignorés, y compris leur **lien de filiation réel** vers leurs parents — dagre ne savait alors pas que cette ascendance était reliée au reste de l'arbre, la plaçant en réalité correctement mais avec les ascendants sous les descendants (ordre de rang inversé, détecté par un test unitaire avant toute vérification visuelle). Corrigé : la personne "elsewhere" (déjà connue) et sa récursion (déjà faite côté pivot) restent sautées, mais son arête de filiation est désormais toujours ajoutée.
- **Handles Top/Bottom sans `id` explicite** (`GenealogyTreeDagre.tsx`) : les arêtes "child" référencent `sourceHandle: "bottom"`/`targetHandle: "top"`, mais les `Handle` React Flow correspondants n'avaient pas d'`id` — React Flow ne pouvait pas les résoudre (erreur silencieuse `#008`, aucune arête "child" rendue malgré des données correctes). Corrigé en ajoutant `id="top"`/`id="bottom"`, comme le fait déjà `PersonBlock` dans le composant principal.

### Tests

- Nouveaux : `dagre-layout.test.ts` (5 : positions finies et uniques, une arête union + deux arêtes child par famille à deux parents, ascendants au-dessus des descendants par rang, forêt vide, ancêtre partagé non visité deux fois). Suite complète verte, `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/sample` (`Afficher tout`, 14 personnes) : rendu confirmé visuellement — les deux ascendances (Laurence/Gerard, Josette/Patrick) et toute la descendance (Sarah/Russel/Jude, Claire/Jonathan/William) correctement reliées, sans intervention manuelle sur l'ordre des couples ni les trous d'ascendance.
- **Note méthodologique** : l'inspection DOM directe (`.react-flow__edges`) de ce navigateur intégré s'est de nouveau montrée peu fiable pendant cette vérification (0 arête rapportée y compris pour l'arbre principal déjà fonctionnel, non touché par ce correctif) — confirmé par une capture d'écran (les arêtes s'affichent correctement) et par les tests unitaires ci-dessus, plutôt que par cette inspection DOM.

## [Non publié] · Orientation des conjoints dans la fratrie (itération 16d)

### Corrigé

- **Conjoints coincés entre deux membres d'une même fratrie** (demande utilisateur : « les conjoints ne doivent pas se retrouver entre des personnes de la même fratrie »), empêchant d'afficher les deux ascendances d'un couple proprement : quand une personne (ex. Jonathan) a un frère/une sœur (Sarah) affiché uniquement d'un côté dans la même rangée, son conjoint (Claire) se retrouvait sandwiché entre les deux, quelle que soit l'ascendance affichée. Nouveau mécanisme `orderAdults` (`layout.ts`) : au sein d'un couple à deux adultes, celui qui a un lien de sang avec une fratrie voisine n'ayant du contenu que d'un seul côté (via `family.parents`, ou via un indice transmis par l'appelant pour un enfant fondant sa propre famille imbriquée) est orienté vers ce côté — son conjoint, sans rapport avec cette fratrie, se retrouve alors du côté opposé plutôt que coincé au milieu. Résultat sur `/trees/sample` : Claire | Jonathan | Sarah | Russel (conjoints aux extrémités, fratrie adjacente au centre), permettant d'afficher les deux ascendances (Laurence/Gerard et Josette/Patrick) sans troncs entremêlés.
- **Fratrie masquée réapparaissant comme arbre détaché** (signalé par l'utilisateur en vérifiant le correctif précédent) : cacher la fratrie d'une personne (`hiddenSiblingsFor`) omettait correctement le frère/la sœur concerné du rendu, mais si celui-ci fondait sa propre famille (conjoint, enfants), cette famille n'était jamais marquée « placée » faute d'être construite — elle réapparaissait alors comme une **racine indépendante disjointe** dans la forêt au lieu d'être simplement invisible. Corrigé (`tree.ts`, `childrenOf`) : la famille d'un enfant caché est désormais construite (`buildGenealogyFamily`, pour son seul effet de bord — marquer la famille et toute sa descendance « placées ») sans être ajoutée au rendu.

### Tests

- `layout.test.ts` : suite existante inchangée (16/16 verts, comportement antérieur préservé pour tous les cas déjà couverts). `GenealogyTree.test.tsx` (test de placement du bouton fratrie mis à jour : avec le nouveau `orderAdults`, le fondateur ayant un frère/une sœur à droite devient le membre droit de son couple, le bouton passe donc à droite). `tree.test.ts` (+1 : cacher la fratrie d'une personne qui fonde sa propre famille ne laisse plus fuiter cette famille comme second arbre — conjoint et enfant entièrement invisibles, pas seulement déplacés). Suite complète verte, `tsc --noEmit` et lint propres.
- **Vérification manuelle** sur `/trees/sample` (`Afficher tout`, 14 personnes avec Russel/Jude ajoutés) : ordre Claire-Jonathan-Sarah-Russel confirmé, troncs vers les deux ascendances proprement séparés (aucun croisement) ; masquer la fratrie de Jonathan retire intégralement Sarah/Russel/Jude du canevas (aucun nœud détaché).

## [Non publié] · Ascendances exclusives par couple (itération 16c)

### Corrigé

- **Troncs entremêlés en affichant les deux ascendances d'un couple** : sur `/trees/sample`, afficher les parents de Claire alors que ceux de Jonathan (son conjoint) l'étaient déjà pouvait faire chevaucher les deux ascendances et croiser leurs troncs — diagnostiqué avec les coordonnées réelles (rejeu de l'algorithme de mise en page hors navigateur) : quand un frère/une sœur du conjoint (ici Sarah, sœur de Jonathan) se retrouve positionné entre les deux personnes du couple, le tronc de l'ascendance nouvellement affichée doit nécessairement balayer par-dessus le tronc voisin pour rejoindre son ancre, à la même hauteur de palier — les deux traits se superposent visuellement. Plutôt que de tenter de réserver systématiquement assez d'espace pour toute combinaison de fratries des deux côtés (changement bien plus large du moteur de mise en page), la fiche personne **n'affiche plus qu'une seule ascendance à la fois par couple** : réafficher les parents de l'un masque automatiquement ceux de l'autre s'ils étaient affichés — cohérent avec l'affichage déjà exclusif du conjoint actif (itération 16a).

### Tests

- `GenealogyTreeLoader.test.tsx` (+1) : réafficher les parents d'une personne masque ceux de son conjoint s'ils étaient affichés. Suite complète verte (474 tests, 1 échec préexistant sans rapport dans `FamilyChart.test.tsx`), `tsc --noEmit` et lint propres.

## [Non publié] · Bascules parents/enfants/fratrie (itération 16b)

### Ajouté

- **Boutons de bascule sur la fiche personne** : cacher/afficher les parents (haut), la fratrie (droite ou gauche selon le côté extérieur du couple, une seule fois par groupe de frères et sœurs) — indépendants des boutons « + » d'extension, pas de requête réseau.
- Espacement entre générations augmenté pour laisser la place à ces nouveaux boutons.

### Retiré

- **Bouton « masquer les enfants »** (retiré à la demande de l'utilisateur, itération encore non publiée) : le bouton « + » d'extension des descendants reste seul en bas de la fiche.

### Corrigé

- **Bouton fratrie sur le lien d'union** : pour une personne fondant sa propre famille, le bouton de bascule fratrie (toujours à droite jusqu'ici) pouvait atterrir exactement sur le lien d'union avec son conjoint quand elle en était le membre gauche. Placé désormais du côté extérieur du couple (gauche ou droite selon la position réelle des deux conjoints), jamais du côté du lien.

### Modifié

- **Icônes des boutons de bascule** : chevrons (`lucide-react`, cohérents avec le reste de l'app) orientés dans le sens de l'action plutôt que des caractères ▾/▸ neutres — pour les parents, vers le haut pour afficher (ils apparaissent au-dessus), vers le bas pour masquer ; pour la fratrie, vers l'extérieur du couple pour afficher, vers l'intérieur pour masquer (replier).
- **Bouton de bascule de conjoint** : avec un seul conjoint alternatif, comportement inchangé (bascule directe au clic). Avec **plusieurs** conjoints alternatifs, le clic ouvre désormais un menu déroulant (avec titre « Choisir un conjoint ») listant chacun par son nom, plutôt que de les parcourir un par un au clic répété.

### Corrigé

- **Menu de bascule de conjoint passant sous les fiches voisines** : chaque nœud de l'arbre (React Flow) a sa propre pile d'empilement CSS — un `z-index` local au menu ne suffisait pas à le faire apparaître au-dessus des fiches voisines. Élève désormais tout le nœud concerné pendant que son menu est ouvert (`:has()`).
- **Fratrie d'un ascendant chevauchant le conjoint du pivot** : étendre les ascendants d'une personne dont le conjoint a lui-même des frères et sœurs pouvait faire chevaucher cette fratrie avec le conjoint. La réservation d'espace pour le pivot était toujours symétrique autour de son ancre ; elle tient désormais compte de l'asymétrie réelle du couple qu'il forme.

- **Chevauchement avec une fratrie nombreuse ayant chacun un conjoint** : étendre les ascendants d'une personne dont plusieurs frères et sœurs ont eux-mêmes un conjoint et des enfants provoquait des chevauchements visuels. Corrigé par cinq ajustements du moteur de mise en page (réservation d'espace pour le pivot dans sa fratrie, alignement exact sur sa position réelle, et distinction du centrage selon qu'un couple a une ou deux ascendances affichées simultanément).
- **Trait détaché des boîtes des ascendants** : le tronc reliant un couple ascendant à son enfant pivot partait d'une abscisse sans rapport avec la position réelle de ce couple, donnant l'impression de traits qui se rejoignent au lieu de connecter proprement chaque génération.
- **Chevauchement partiel sur les grands arbres affichés en entier** : un sous-arbre imbriqué dont les propres ascendants sont décalés de façon asymétrique n'était plus centré sur son contenu réel, débordant sur son voisin. Réduit sensiblement (-48 % de chevauchements sur l'arbre de test à 293 personnes) mais pas totalement éliminé.
- **Ascendants inutilement éloignés de leurs descendants** : un ascendant dont le pivot est le premier ou dernier enfant d'une fratrie nombreuse se retrouvait décalé de près de toute la largeur de cette fratrie — deux ascendances voisines décalées dans le même sens pouvaient donner l'impression que leurs traits se rejoignent. Réduit en traitant la fratrie au milieu plutôt qu'à sa position de naissance pour la mise en page (-22 % de chevauchements supplémentaires sur l'arbre de test, écart divisé par deux sur le cas signalé) — limitation connue et documentée dans `roadmap.md`, une reprise plus profonde du mécanisme de réservation de largeur étant nécessaire pour l'éliminer complètement.

## [Non publié] · Conjoint actif (itération 16a)

### Ajouté

- **Un seul conjoint affiché à la fois** pour une personne mariée plusieurs fois, avec un bouton de bascule (haut-gauche de la fiche) vers les autres conjoints connus.

### Corrigé

- **Chevauchement / conjoint isolé** : une personne à mariages multiples pouvait faire apparaître son second conjoint comme une branche isolée, disjointe du reste de l'arbre, ou superposée à une autre branche déjà positionnée.


Toutes les évolutions notables de l'application sont documentées ici, par version.
Le format s'inspire de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).
Chaque version correspond à une itération du `roadmap.md` et à un tag git (`iter-N-nom`).

## [1.4.0] — 2026-09-06 · Arbre progressif, chargement borné (`iter-15-progressive-tree`)

### Ajouté

- **Chargement borné de l'arbre généalogique** (`/trees/[slug]`) : au lieu de charger toute la forêt calculée à partir de toutes les personnes/relations de l'arbre, seules **quelques générations (n-2/n+2)** autour d'une **personne centrale** sont chargées au départ — le reste se charge **de façon asynchrone au clic** sur un bloc en bordure. Prépare le rendu de très grands arbres (voir itération 11) sans dégradation au premier affichage.
- **`Tree.rootPersonId`** : la personne souche (créée par l'assistant `/trees/new`) devient le **centre par défaut** de l'arbre généalogique ; à défaut, l'API retombe sur le premier membre de l'arbre.
- **API `GET /api/v1/trees/[id]/genealogy?personId=&up=&down=`** : voisinage borné (conjoints, ascendants avec fratrie de la personne demandée, descendants à travers chaque couple), avec des **indicateurs de frontière** (`hasMoreAncestors`/`hasMoreDescendants`) par personne. Même route pour le chargement initial et pour chaque extension (la profondeur est bornée à la seule direction demandée).
- **Icône d'extension** (bouton rond « + » en haut/bas d'un bloc) sur les personnes en bordure de la fenêtre chargée : clic → extension asynchrone fusionnée dans l'arbre déjà affiché (`GenealogyTreeLoader`), sans perte du contexte visuel déjà exploré.
- **`extractEventYears`** (`src/lib/domain/persons/event-years.ts`) : factorise la dérivation des années de naissance/décès depuis les événements, jusqu'ici dupliquée en ligne dans la page arbre.

### Correctifs

- **Rendu des liens parent → enfant** : remplacement des traits `smoothstep` (un par couple adulte/enfant, jusqu'à 6 traits indépendamment routés pour 2 parents × 3 enfants → empilement de crochets dupliqués) par un **tronc partagé par famille** façon organigramme — un seul lien par enfant, ancré au centre du couple, dessiné par une arête React Flow personnalisée (`FamilyChildEdge`).
- **Lien quasi invisible pour un arrière-grand-parent** : le décalage (`shift`) appliqué en composant récursivement les familles d'ascendants ne répercutait pas le déplacement sur l'ancre du tronc des arêtes, seulement sur les nœuds — un lien à deux générations ou plus se retrouvait détaché de ses blocs. Corrigé.
- **Encodage GEDCOM (`npm run sample`)** : les fichiers déclarant `CHAR ANSI` (Windows-1252, cas des exports MyHeritage comme `Swale.ged`) étaient lus en UTF-8, corrompant chaque caractère accentué (« Albérie » → « Alb�rie »). Le charset déclaré dans l'en-tête GEDCOM est maintenant respecté.
- **Personne centrale par défaut** : sans personne souche définie, l'arbre généalogique choisit désormais la personne la plus reliée de l'arbre plutôt que le premier membre créé — qui pouvait n'appartenir qu'à un petit îlot familial isolé dans un import GEDCOM en masse (observé sur `Swale.ged` : seulement 4 personnes affichées sur 293).

### Ajouté (suite)

- **Bouton « Afficher tout »** sur l'arbre généalogique : charge explicitement toutes les personnes et relations de l'arbre en un clic (le chargement borné n-2/n+2 reste le comportement par défaut à l'ouverture). Le bouton indique le nombre total de personnes et disparaît une fois tout affiché.

### Corrigé (suite)

- **Arbre fragmenté en sous-arbres disjoints** malgré des personnes entièrement reliées (révélé par « Afficher tout » sur un import GEDCOM de 293 personnes) : dès qu'un enfant d'une famille fondait sa propre famille, tous ses frères et sœurs disparaissaient du rendu au lieu d'être affichés normalement à ses côtés, fragmentant l'arbre et dupliquant le couple parent au-dessus de chaque branche isolée. Corrigé dans le calcul de la forêt généalogique.

### Notes

- La section « Vue d'ensemble » (family-chart) n'est pas concernée par cette itération et continue de charger la forêt complète ; de même pour la liste des personnes, le formulaire de relation et la vue familiale de `/trees/[slug]`.
- Cas résiduel connu, sans impact sur l'exactitude du rendu : si deux branches explorées séparément se rejoignent sur un même ascendant, le bouton d'extension peut réapparaître alors que la branche est déjà chargée (au pire, un clic déclenche une requête superflue).

### Tests

- Nouveaux : `event-years.test.ts`, `neighborhood.test.ts` (7 tests purs sur la détection de frontière), `genealogy.api.test.ts` (5 tests d'intégration), `GenealogyTree.test.tsx` (+4, rétrocompatible : les 9 tests existants passent sans modification), `GenealogyTreeLoader.test.tsx` (4). Suite complète, lint et `tsc --noEmit` sans nouvelle erreur.

## [1.3.0] — 2026-09-06 · Vue d'ensemble family-chart (`iter-14b-family-chart`)

### Ajouté

- **Section « Vue d'ensemble »** en tête de la fiche arbre (`/trees/[slug]`), au-dessus de l'arbre généalogique React Flow : un **chart basé sur [family-chart](https://github.com/donatso/family-chart)** (d3) affiche **les mêmes relations** (couples, parents → enfants, familles de parents remontées) sous une forme compacte, avec **pan/zoom** intégré et cartes colorées selon le sexe.
- **Conversion** (`src/features/genealogy/family-chart-data.ts`) : `toFamilyChartData(forest)` traverse la **même forêt** `GenealogyFamily[]` que l'arbre React Flow et produit le format `Datum[]` attendu par la bibliothèque — relations **bidirectionnelles**, **dédup** des paires et des familles partagées. Cartes : prénom(s), nom, ligne années (`naissance – décès` dérivée des événements), `slug` pour la navigation. **Main person automatique** : `pickMainId` place en tête la personne au **plus grand réseau visible** (ancêtres + descendants + époux, départage sur les descendants).
- **Composant** (`src/features/genealogy/FamilyChart.tsx`), chargé **dynamiquement côté client** (`import("family-chart")`, à l'écart du SSR puisque la bibliothèque manipule le DOM) : conteneur `.f3` re-rendu à chaque changement de forêt, **orientation verticale** (ancêtres au-dessus, descendants au-dessous), **cartes compactes** 140×60 et espacements **`X=460` / `Y=200`** (nécessaires car family-chart serre fortement les frères d'un couple — facteur ~0.32 — qui se chevauchaient avec le réglage par défaut), **`setSingleParentEmptyCard(false)`** (pas de carte vide pour un époux manquant) et profondeurs larges, clic sur une carte → `/people/[slug]`. Import du CSS `family-chart.css`.
- **i18n** : libellé `trees.overviewTitle` (fr « Vue d'ensemble », en « Overview »).
- **Styles** (`globals.css`) : les variables de la bibliothèque sont **surchargées** par la paire `.family-chart-flow.f3` pour épouser le thème « Papier & encre » (fonds F/M #f685b4/#4f8ef7 identiques à l'arbre React Flow, canevas `--paper-elevated`, liens `path.link` à l'accent, navigation historique masquée). Conteneur **720px** de haut.

### Correctifs

- **Chevauchement des boîtes d'ancêtres** (demande utilisateur sur `/trees/test`) : cartes passées de 220×70 au défaut serré à **compactes 140×60**, espacements portés à `X=460` / `Y=200` et hauteur de conteneur à 720px — vérifié **0 chevauchement** sur `test`, `famille-toot` et `famille-masse-2`. En consolidant, la « main » n'est plus un nœud unique fixé mais **choisie automatiquement** (`pickMainId`) pour montrer un maximum de personnes.
- **Limitation connue de family-chart** (documentée) : seuls les ancêtres de la « main person » sont affichés — les ancêtres du conjoint non retenu sont absents de la Vue d'ensemble ; l'**arbre React Flow en dessous reste la vue complète**.

### Tests

- Nouveaux : `src/features/genealogy/family-chart-data.test.ts` (conversion : union bidirectionnelle, parents/enfants réciproques, remontée multi-générations, famille fondée par un enfant, famille de parents partagée par deux enfants, unions multiples, genre `M`/`F`, champs + ligne années, forêt vide) et `src/features/genealogy/FamilyChart.test.tsx` (initialisation de la bibliothèque, données transmises, navigation au clic, absence de slug, forêt vide, re-création sur changement de forêt). Suite Vitest complète verte, `tsc --noEmit` sans nouvelle erreur (seules 2 pré-existantes `auth/route.ts`), lint propre.

## [1.2.0] — 2026-09-05 · Assistant « Nouvel arbre » (`iter-14-new-tree`)

### Ajouté

- **Page `/trees/new` « Nouvel arbre »** (`NewTreeWizard`) : plan avec trois boîtes — Personne souche, Père, Mère. Une popup permet de saisir prénom(s), nom de famille, particule, suffixe, **genre**, ainsi que date et lieu de naissance/décès.
- **API** : `POST /api/v1/trees` accepte désormais `rootPerson` — création transactionnelle de l'arbre + personne souche (genre, membre) + lieux + événements BIRTH/DEATH en une requête. Le nom de l'arbre est dérivé (« Famille X ») quand il n'est pas fourni. **Parents à la création** : `parents: { father?, mother? }` optionnel dans le même `POST` — la souche, le père et la mère sont créés **avec leurs relations `PARENT_CHILD` dans une seule transaction** (annulation atomique si un parent est invalide). Le `POST /api/v1/trees/[id]/parents` reste disponible pour les ajouts après création. Réponse enrichie de `parents`.
- **Assistant « Nouvel arbre »** : les trois boîtes (souche, père, mère) sont **remplissables dans n'importe quel ordre** ; l'enregistrement de la souche crée l'arbre avec les parents renseignés. Correctif : un `POST` sans `parents` ne renvoie plus d'erreur.
- **Bouton « Supprimer » sur la fiche arbre** : présent dans le header de `/trees/[slug]` (permission `DELETE` requise), confirmation par modale, suppression logique vers la corbeille puis retour à la liste des arbres. Le bouton est **retiré de la liste des arbres**.
- **Arbre généalogique** : nouvelle section en tête de la fiche arbre (`/trees/[slug]`). `buildGenealogyForest` (`src/lib/domain/genealogy/tree.ts`) construit une **forêt de familles « hub/ancêtres »** à partir des personnes et des relations : chaque couple (ou parent seul) est un pivot dont les enfants sont développés au-dessous et dont la **famille de parents est automatiquement reliée au-dessus de chaque adulte** (`parents: GenealogyParentRef[]`, avec remontée multi-générations jusque l'arrière-grand-père), anti-cycle (garde `building`). Une famille est « ancêtre » si un de ses enfants fonde une autre famille (rendue en couple seul au-dessus, jamais racine) et **chaque personne n'apparaît qu'une seule fois** (collecte des adultes + prune des feuilles dupliquées + dédup des nœuds en aval). **Rendu interactif React Flow** (`@xyflow/react`) : `layoutGenealogy` (`src/lib/domain/genealogy/layout.ts`) dispose les générations — couple au centre, ancêtres empilés au-dessus de chaque adulte (chaque génération alignée sur sa rangée), enfants répartis en dessous — puis `GenealogyTree` affiche le canevas avec **pan/zoom** et des **blocs personnalisés** (rectangle vertical, icône de genre et fond **bleu/rose selon le sexe**, prénom nom, ligne **année naissance – année décès** dérivée des événements `BIRTH`/`DEATH`), arêtes **union** en pointillés et **parent → enfant** fléchées, un clic ouvre `/people/[slug]`.
- **Modèle** : `Person.gender` (MALE | FEMALE | NONBINARY | UNKNOWN) stocké en colonne. Le **statut de vie** est **saisi dans la popup** (sélecteur Vivant / Décédé / Inconnu) : la section décès (date/lieu) ne s'affiche et n'est envoyée que lorsque le statut est « Décédé ». À la lecture, le statut reste dérivé de la présence d'une **date de décès** (événement `DEATH`), jamais stocké.
- **i18n** : bloc `treeNew` fr/en (hiérarchie, genre, statut, naissance/décès), lien vers `/trees/new` sur la page des arbres.

### Notes

- La personne souche devient membre de l'arbre et exporte un slug lisible (`uniqueSlug`), comme l'ensemble des ressources publiques.

### Tests

- Nouveaux : `src/lib/domain/persons/*` (genre, statut de vie, brouillon, faits BIRTH/DEATH), `tree-root-person.api.test.ts` (racine, parents seuls ou avec l'arbre, décès dérivé, création atomique), `NewTreeWizard.test.tsx` (parcours complet, parents avant la souche, payload parents, champs obligatoires, décès conditionné au statut), `DeleteTreeButton.test.tsx` (confirmation, annulation, redirection), `src/lib/domain/genealogy/tree.test.ts` (forêt, regroupement père+mère sur relations séparées, générations emboîtées, demi-fratries, racines multiples, ancêtres au-dessus, anti-cycle), `src/lib/domain/genealogy/layout.test.ts` (positions par génération, couple aligné, ancêtres empilés sur chaque adulte, arrière-grands-parents, familles de premier niveau côte à côte, nœud unique par personne, arêtes union/enfant), `GenealogyTree.test.tsx` (rendu React Flow, bloc par personne, icône/fond selon le genre, années, bloc relié à sa famille de parents, arrière-grands-parents). Suite Vitest complète verte, `tsc --noEmit` sans nouvelle erreur (seules 2 pré-existantes), lint propre.

## [1.1.0] — 2026-09-01 · Import des exemples GEDCOM

### Ajouté

- **`npm run sample`** : importe tous les fichiers `.ged` du dossier `sample/` en base (un compte + un arbre par fichier), avec personnes, unions, relations parent-enfant et événements naissance/décès.
- **Robustesse** : `createMany` groupés dans une transaction par fichier (évite les verrous SQLite et la lenteur des inserts imbriqués), slugs uniques via préfixe de fichier + xref, entrées sans nom ignorées et comptées.

### Notes

- Les 5 fichiers `sample/*.ged` importent **4515 personnes, 7151 relations, 6754 événements** répartis dans 5 arbres (dont `SwalesZhaoFamilyTree` avec 3301 personnes).

## [1.0.0] — 2026-09-01 · itération 13 : Critères d'acceptation & revue finale (`iter-13-acceptance-final`)

### Ajouté

- **Critères d'acceptation** : jeu transversal dans `acceptance.md` couvrant le modèle métier, les permissions, le versionnement, l'import/export, l'UX, la sécurité/confidentialité et la performance.
- **Checklist V1** : parcourue dans `plan.md` §23 (implémenté vs réservé V2).

### Tests

- 273 unitaires + 13 E2E verts (2 runs successifs), lint et `tsc` sans erreur — aucun test rouge.

## [0.13.0] — 2026-09-01 · itération 12 : Durcissement RGPD & sauvegardes (`iter-12-rgpd-backups`)

### Ajouté

- **Portabilité** : `GET /api/v1/rgpd/portability` exporte les données de l'utilisateur en JSON.
- **Suppression de compte** : `DELETE /api/v1/rgpd` — le compte, sessions, commentaires, activités, notifications et rôles sont supprimés ; les **arbres partagés restent**, les arbres orphelins sont purgés.
- **UI** : page `/parametres` avec panneau RGPD (export, suppression en deux temps).

### Tests

- 273 unitaires + 13 E2E verts.

## [0.12.0] — 2026-09-01 · itération 11 : Grands arbres & performance (`iter-11-large-trees-performance`)

### Ajouté

- **Pagination par curseur** : `parsePageParams`/`paginate` (stable sous ajouts), `GET /api/v1/trees/[id]/persons?cursor=&take=`.
- **UI** : liste paginée avec chargement progressif (palier de 50), bouton « Charger plus », compteur de personnes.

### Tests

- 265 unitaires + 13 E2E verts.

## [0.11.0] — 2026-09-01 · itération 10 : Collaboration & notifications (`iter-10-collaboration-notifications`)

### Ajouté

- **Commentaires** : `Comment` attaché à un objet sans modifier les faits, API `POST/GET /api/v1/comments`, section de commentaires sur la fiche personne.
- **Notifications** : types (invitation, mention, commentaire, collaboration, import, etc.), API liste + marquer comme lue.
- **Activité** : flux d'activité par arbre (acteur, type, objet), page `/activite`.
- **UI** : commentaires sur les fiches, notifications et activité sur la page Activité.

### Tests

- 255 unitaires + 13 E2E verts.

## [0.10.0] — 2026-09-01 · itération 9 : Import / export (`iter-9-import-export`)

### Ajouté

- **Parsing GEDCOM 5.5** minimal (personnes, noms, dates, familles, liens) et export JSON / CSV / GEDCOM (avec rapport de pertes).
- **API** : `POST /api/v1/import` (détection de format, prévisualisation, doublons **proposés jamais fusionnés**, confirmation), `POST /api/v1/import/[id]/rollback`, `GET /api/v1/export` (filtré par permission EXPORT).
- **Modèle `Import`** : traçage des imports (source, version, mapping, statut, ids créés) pour l'annulation.
- **UI** : panneau import/export sur la page arbre (prévisualisation, confirmation, annulation, export).

### Tests

- 247 unitaires + 12 E2E verts.

## [0.9.0] — 2026-09-01 · itération 8 : Recherche (`iter-8-search`)

### Ajouté

- **Recherche normalisée** : `matchScore`/`tokenize` insensibles aux accents et à la casse, réutilisant la normalisation des noms.
- **API** : `GET /api/v1/search` — personnes (par nom), sources (par titre), événements (participant + type + date), filtres `type` et `treeId`. La recherche est limitée aux arbres dont on est membre (403 sinon), résultats triés par pertinence.
- **UI** : page `/recherche` avec barre de recherche et résultats typés, lien vers la fiche personne.

### Tests

- 234 unitaires + 11 E2E verts.

## [0.8.0] — 2026-09-01 · itération 7 : Médias (`iter-7-media`)

### Ajouté

- **Médias** : types (photo, document, scan, audio, vidéo, PDF, autre), visibilité `PRIVATE/TREE_MEMBERS/PUBLIC`, sensibilité `NORMAL/SENSITIVE`, checksum SHA-256.
- **Stockage abstrait** : fichiers hors base dans `.storage/media/` (bucket objet prévu en prod), `storageReference` unique.
- **API** : upload multipart (`POST /api/v1/media`), liste filtrée, accès au fichier filtré par permission, suppression.
- **UI** : galerie média sur la fiche personne (vignettes typées, taille, badge « Sensible », upload, suppression).

### Corrigé

- **Stabilité E2E** : la cause racine des échecs intermittents était l'accumulation de données dans `dev.db` entre les runs → `globalSetup` Playwright purge la base avant chaque session.

### Tests

- 220 unitaires + 10 E2E verts.

## [0.7.0] — 2026-09-01 · itération 6 : Comptes, permissions, confidentialité (`iter-6-accounts-permissions-privacy`)

### Ajouté

- **Authentification** : inscription, connexion, déconnexion et session courante (`POST/PATCH/DELETE/GET /api/v1/auth`). Mots de passe hachés (scrypt, `node:crypto`), sessions en base (token haché SHA-256), cookie `httpOnly` 30 jours.
- **Matrice de permissions** (`src/lib/domain/permissions/permissions.ts`) : rôles `OWNER > ADMIN > CONTRIBUTOR > READER`, actions `view/create/edit/delete/export/manage_sources/manage_members`, appliquée **côté serveur**.
- **Modèle de données** : `User` enrichi (`passwordHash`, `displayName`, `status`), `Session`, `TreeMember` (utilisateur ↔ arbre avec rôle). Migration `add_auth_sessions_treemembers`.
- **Garde de permission** sur toutes les routes API : 401 sans session, 403 si non membre ou permission insuffisante. Le créateur d'un arbre devient OWNER.
- **Gestion des membres** : `GET/POST /api/v1/trees/[id]/members` (OWNER/ADMIN), formulaire d'invitation par e-mail.
- **Protection des personnes vivantes** : badge « Personne vivante » sur la fiche (`isLiving` déduit de l'absence de décès documenté) ; accès aux données limité aux membres de l'arbre.
- **UI** : page `/connexion` (inscription/connexion), bouton « Se déconnecter », layout `(app)` protégé, formulaire d'ajout de membre sur la page arbre.

### Corrigé

- **Redirection post-connexion** : navigation complète (`window.location`) après pose du cookie, pour que le layout serveur relise la session (le RSC préfetché gardait l'état non connecté).
- **Stabilité E2E** : `fullyParallel: false` + `workers: 1` — les écritures SQLite concurrentes provoquaient des « database is locked » (même cause que Vitest).

### Tests

- 209 unitaires + 9 E2E verts (dont multi-comptes : READER voit sans créer, CONTRIBUTOR crée sans supprimer, non-membre refusé côté serveur).

## [0.6.0] — 2026-08-31 · itération 5 : Provenance, versionnement, corbeille (`iter-5-provenance-versioning-corbeille`)

### Ajouté

- **Versionnement** : modèle `Change` (action `CREATE/UPDATE/DELETE/RESTORE/PURGE`, objet cible, valeurs précédente/nouvelle, auteur, date), enregistré à chaque mutation via `recordChange`.
- **Suppression logique** : statuts `ACTIVE/DELETED/PURGED` sur `Tree` et `Person` ; corbeille d'arbres (liste active vs `?deleted=1`), restauration d'un arbre.
- **Historique personne** : `GET /api/v1/persons/[id]/changes` et `POST /api/v1/persons/[id]/restore` (restauration = nouvelle version RESTORE, jamais de réécriture).
- **UI** : formulaire de modification du nom sur la fiche, chronologie de l'historique avec bouton « Restaurer cette version », corbeille sur la page Arbres.

### Corrigé

- Route de restauration déplacée de `/changes` vers `/restore` (l'UI l'appelait sous la mauvaise URL).
- Bouton d'édition du nom renommé « Modifier » (ambigu avec « Ajouter » des événements).

### Tests

- 175 unitaires + 9 E2E verts.

## [0.5.0] — 2026-08-31 · itération 4 : Sources, citations, assertions (`iter-4-sources-citations-assertions`)

### Ajouté

- **Modèle** : `Source` (types registre/document/livre/presse/lettre/photo/site/témoignage, référence, dépôt), `Citation` (emplacement précis), `Assertion` (sujet, prédicat, valeur, confiance `UNKNOWN/LOW/MEDIUM/HIGH`, notes).
- **Contradictions conservées** : deux sources peuvent affirmer des valeurs différentes ; l'UI les groupe par prédicat avec un badge « Contradiction ».
- **API** : CRUD sources, citations, assertions (personne, source et citation vérifiées dans le même arbre).
- **UI** : formulaires source + assertion, panneau « Assertions de la personne » avec badges de confiance ; liste des sources sur la page d'un arbre.

### Tests

- 160 unitaires + 8 E2E verts.

## [0.4.0] — 2026-08-31 · itération 3 : Événements, dates, lieux (`iter-3-events-dates-places`)

### Ajouté

- **Dates** : `DateValue`/`DateRange` (partielles, approximatives « vers/avant/après », intervalles), formatage français, tri chronologique.
- **Événements** : 8 types (naissance, décès, mariage, résidence, profession, militaire, sépulture, autre), rôles de participation, validation.
- **Lieux** : hiérarchiques (pays → région → ville…), types standardisés.
- **API** : CRUD événements et lieux.
- **UI** : formulaire de saisie (année/mois/jour, approximatif, lieu, description) + chronologie triée dans la fiche personne.

### Tests

- 136 unitaires + 7 E2E verts.

## [0.3.0] — 2026-08-31 · itération 2 : Relations et familles (`iter-2-relations-familles`)

### Ajouté

- **Relations** : types `UNION` et `PARENT_CHILD`, participations avec rôle et séquence, certitude, validation (pas d'auto-référence, participants requis).
- **Vue familiale** : conjoints, enfants communs, demi-fratries (familles recomposées).
- **API** : CRUD relations, participants vérifiés membres de l'arbre.
- **UI** : formulaire d'ajout de relation + vue familiale en cartes.

### Tests

- 92 unitaires + 6 E2E verts.

## [0.2.0] — 2026-08-31 · itération 1 : Personnes, arbres et noms (`iter-1-persons-trees-names`)

### Ajouté

- **Modèle de noms** culturellement neutre (prénoms, parties de nom, particule, suffixe, forme originale conservée).
- **Personnes** liées aux arbres via `Membership` (une personne peut appartenir à plusieurs arbres).
- **API** : CRUD personnes + ajout/retrait à un arbre.
- **UI** : page arbre (formulaire + liste verticale), fiche personne (Identité).

### Corrigé

- **URL fonctionnelles** (`iter-1-slugs`) : slugs lisibles (`/arbres/famille-martin`, `/personnes/marie-martin`) remplaçant les IDs uniques dans les URL publiques ; les IDs restent internes à l'API.

### Tests

- 62 unitaires + 5 E2E verts.

## [0.1.0] — 2026-08-31 · itération 0 : Fondations + Design system (`iter-0-design-system`)

### Ajouté

- **Fondations** : shell Next.js App Router (port 3100), CRUD arbre minimal, i18n fr, pipeline de test (Vitest + Testing Library + Playwright).
- **Design system « Papier & encre »** : palette crème/ambre, typographies Fraunces + Geist, mode clair/sombre opt-in, primitives UI (`Button`, `TextField`, `Card`, `Badge`), header sticky.

### Tests

- 25 unitaires + 4 E2E verts.

---

## Prochaines versions

- [ ] V2 — Lieux historiques (coordonnées, historique de noms), fusion de personnes, ZIP, invitations par e-mail, dérivés médias, métadonnées EXIF, conflits concurrents, accessibilité avancée, cartographie