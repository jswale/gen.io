# Règles de rendu de l'arbre "vue famille" d'Ancestry.fr

Analyse produite en observant directement l'arbre `EnglishTudorRoyalFamily` (id 212461866,
compte de test) dans la vue "Affichage traditionnel" d'Ancestry.fr — c'est la vue qui centre
l'arbre sur une "personne souche" avec parents/fratrie au-dessus et conjoint(s)/enfants
en dessous, ce qui correspond au besoin exprimé de "vue famille". Ancestry ne propose pas
de mode nommé "vue famille" distinct du reste de l'arbre pédigrée ; les boutons
masquer/afficher parents-fratrie-enfants font partie de cette même vue.

Chaque règle ci-dessous est annotée `[vérifié]` (observé directement, captures à l'appui) ou
`[à confirmer]` (observé une fois, comportement exact encore ambigu — à re-tester avant de
l'implémenter tel quel dans la tâche 2).

## 1. Primitives de layout

- **Génération = ligne horizontale.** Chaque génération (arrière-grands-parents, grands-parents,
  parents, personne souche + fratrie, enfants, petits-enfants) occupe sa propre ligne, empilées
  verticalement — même principe que les `GENERATION_GAP` de `layout.ts`. `[vérifié]`
- **Couple = deux cartes adjacentes** reliées par un court trait horizontal coloré (rouge/rose).
  Aucun espace n'est laissé entre les deux cartes d'un couple. `[vérifié]`
- **Fratrie = rangée inline** au même niveau que la personne pivot, positionnée immédiatement à
  côté de son propre couple parental, sans séparation visuelle entre demi-frères/sœurs et
  frères/sœurs germains (mêmes cartes, même rangée, pas de sous-groupe visuel). `[vérifié]`
- **Enfants = rangée inline** sous le couple parent, chaque enfant marié affichant son
  conjoint immédiatement à côté de lui dans la même rangée. `[vérifié]`
- **Compteur "+N" replié — uniquement côté fratrie, jamais côté enfants.** Quand la fratrie
  d'une personne est masquée, la flèche `<`/`>` qui la remplace porte un petit badge numéroté
  (ex. "3") indiquant le nombre de frères/sœurs cachés — vérifié en cliquant dessus (infobulle
  "Masquer/Afficher la fratrie", déploiement effectif des bonnes personnes). Ce badge n'apparaît
  qu'à certains niveaux de zoom (visible autour de 85%, disparaît en zoomant davantage). **Le
  chevron "enfants"**, lui, reste un simple chevron sans aucun chiffre, y compris pour des
  couples ayant 5 ou 11+ enfants (testé à plusieurs niveaux de zoom) : la rangée d'enfants est
  toujours rendue intégralement à plat une fois dépliée, sans agrégation ni pagination, le
  défilement horizontal et le zoom étant la seule réponse à la largeur. `[vérifié]`
- **L'expansion récursive des parents ne suit QUE la lignée de sang du pivot — jamais un
  conjoint.** `[vérifié]` — testé en dépliant systématiquement les parents de Henry Tudor sur
  5 générations : Henry Tudor → Edmund Tudor/Margaret Beaufort → Owen Tudor/Catherine of Valois
  → à la fois Mareudydd ap Tudor/Margaret V Dafydd (côté Owen) et Charles VI de Valois/Isabeau
  von Bayern (côté Catherine). Chaque maillon de cette chaîne (les deux membres de chaque couple
  ascendant, puisqu'un grand-père et une grand-mère sont tous deux des ascendants par le sang)
  possède son propre bouton "Afficher/Masquer les parents". **En revanche, Elizabeth of York —
  simple épouse du pivot Henry Tudor, pas son ascendante — n'a aucun bouton de ce type sur sa
  carte**, ni dans son popup ("...") : impossible de déplier ses propres parents sans la faire
  devenir pivot via "Afficher son arbre généalogique". Cette même Elizabeth of York avait bien un
  bouton parents/fratrie quand elle était testée comme ascendante d'un autre pivot (Margaret
  Tudor) — la différence est bien le statut ascendant-par-le-sang vs conjoint, pas la personne
  elle-même. Par extension logique (non testée directement), les conjoints "alternatifs" d'un
  ascendant affichés via le menu unions ne devraient pas non plus avoir ce bouton.
- **Les ancêtres inconnus n'arrêtent pas la récursion.** Une case en pointillés
  "Ajouter le père"/"Ajouter la mère" apparaît à la place, en conservant la géométrie du couple —
  y compris plusieurs générations plus haut (testé jusqu'à la 6e génération, où les parents de
  Mareudydd ap Tudor et le père de Charles VI de Valois sont inconnus). `[vérifié]`

## 2. Types de nœuds et états

| Élément | Rendu observé |
|---|---|
| Carte personne | photo (placeholder si absente), nom, années naissance-décès |
| Personne pivot ("personne souche") | carte à fond sombre/contrasté, distincte de toutes les autres `[vérifié]` |
| Parent inconnu | carte en pointillés avec icône "+" et libellé "Ajouter le père"/"Ajouter la mère", couleur genrée (bleu/rose) `[vérifié]` |
| Conjoint "biologique" affiché parmi plusieurs unions | bordure colorée/surlignée distinguant l'union qui a produit la lignée affichée `[vérifié]` |
| Conjoint additionnel (union alternative activée manuellement) | carte ajoutée dans la même rangée, sans bordure spéciale, aucun enfant de la lignée du pivot ne lui est raccroché `[vérifié]` |
| Icône en haut à gauche d'une tuile (double cercle bleu/rose) | raccourci "Afficher son arbre généalogique" pour cette personne, rattaché directement à la tuile — action identique à celle du popup de détail, ne signale pas une demi-fratrie `[vérifié]` |
| Bandeau "personne dupliquée" | dans le popup d'une personne apparaissant à plusieurs endroits de l'arbre : *"Cette même personne est présente de manière répétée N x dans cet arbre. Quelle en est la raison ?"* (lien d'aide) `[vérifié]` |

### Personne dupliquée devenue pivot (cas Catherine of Aragon)

Testé en basculant le pivot sur Catherine of Aragon, mariée successivement à Arthur Tudor puis
(après la mort de celui-ci) à Henry Tudor VIII — le cas type qu'Ancestry appelle lui-même
*"Duplicates Caused by Intra-Familial Marriages"* (lien vers cet article officiel trouvé dans le
bandeau d'avertissement). `[vérifié]`

- **Réconciliation en un seul nœud canonique** : ses deux mariages apparaissent comme deux
  entrées dans SA PROPRE liste "Afficher les unions de Catherine" — ce n'est pas traité comme
  deux personnes distinctes une fois qu'elle est pivot, malgré le bandeau "présente 2x dans cet
  arbre" affiché ailleurs dans l'arbre.
- **Un seul conjoint affiché par défaut** (Arthur, le premier chronologiquement) ; l'autre
  (Henry VIII) est désactivé par défaut, comme pour toute union multiple.
- **Menu contextuel indisponible depuis la carte.** Le bouton "..." de sa carte dans le canevas
  ne fait rien (aucun menu ne s'ouvre, testé plusieurs fois) — contrairement à toutes les autres
  cartes testées. Il a fallu passer par sa page profil (Outils → "Visualiser dans l'arbre") pour
  la faire devenir pivot. `[à confirmer]` si ce blocage est spécifique aux personnes dupliquées
  ou un bug isolé de cet arbre de test.
- **Activer le second conjoint l'ajoute de l'autre côté du pivot**, en miroir (Arthur à gauche,
  Catherine au centre, Henry VIII à droite) — confirme et étend la règle additive déjà observée
  pour Margaret Beaufort (section 3), ici visible symétriquement autour du pivot plutôt que dans
  une rangée de fratrie.
- **La rangée d'enfants se recompose selon les unions actives** : le nombre de cartes enfants
  affichées change nettement selon qu'un ou les deux conjoints sont activés — cohérent avec
  l'idée que chaque enfant reste rattaché à son couple parental réel (cf. section 4), même si les
  données historiques de cet arbre d'exemple semblent elles-mêmes approximatives sur ce point
  précis (à ne pas prendre comme référence généalogique, seulement comme test de rendu).

## 3. Règles d'interaction

- **Basculer parents+fratrie.** Une petite flèche `<`/`>` accolée à la carte de la personne
  (et un chevron équivalent au-dessus de la rangée) masque/affiche **simultanément** le couple
  de parents ET toute la rangée de fratrie qui en découle — les deux ne sont pas indépendants
  dans cette vue : masquer les parents fait disparaître la fratrie avec eux, et les réafficher
  restaure les deux d'un coup. `[vérifié]` — à confirmer s'il existe un mode où l'on peut garder
  les parents visibles tout en masquant seulement la fratrie (non trouvé dans les cas testés).
- **Basculer enfants.** Un chevron sous un couple masque/affiche toute sa rangée d'enfants
  (avec leurs conjoints). Binaire, pas de dévoilement partiel. Le chevron n'apparaît que si la
  personne a au moins un enfant enregistré ; une personne sans enfant n'a aucune affordance. `[vérifié]`
- **Unions multiples.** Le bouton "Afficher les unions de *Prénom*" ouvre une liste déroulante
  de tous les conjoints connus, chacun avec un interrupteur ON/OFF indépendant (pas un choix
  exclusif) : on peut activer plusieurs conjoints en même temps, chacun apparaissant comme une
  carte distincte dans la rangée. `[vérifié]`
- **Changer de personne pivot.** Le menu contextuel "..." d'une carte propose "Afficher son
  arbre généalogique" : l'arbre est **entièrement recalculé** autour de cette personne (ce
  n'est pas un simple recentrage visuel de l'arbre existant). `[vérifié]`
  - **Sort de l'ancien pivot :** s'il est un ascendant/descendant par le sang du nouveau pivot,
    il reste visible dans le nouvel arbre mais rétrogradé en carte ordinaire (plus de fond
    sombre), avec sa propre branche **repliée par défaut**. S'il n'est relié que par alliance
    (ex. un gendre devient pivot), il **disparaît entièrement** du canevas — plus aucune carte
    ne le représente, il n'est plus atteignable que via le fil d'Ariane. `[vérifié]`
  - **Fil d'Ariane cumulatif** en bas à gauche (petits avatars + prénoms des pivots visités
    successivement), cliquable pour revenir instantanément à un pivot précédent — mais sans
    restaurer son état d'expansion précédent (repart sur le défaut, cf. règle suivante). `[vérifié]`
  - **L'état déplié/replié de chaque personne est mémorisé au niveau de la session (ou du
    compte), pas seulement au niveau de l'écran courant.** `[vérifié]` — testé sur 3 changements
    de pivot successifs :
    1. Pivot → Margaret Tudor (état vierge) : sa mère Elizabeth of York s'affiche avec ses
       propres parents (Edward IV + Elizabeth Wydvill) et toute sa fratrie développés d'emblée ;
       son père Henry Tudor reste replié.
    2. Pivot → Arthur Tudor (autre enfant du même couple, sans avoir touché à rien entre-temps) :
       **exactement le même déploiement** réapparaît côté Elizabeth of York, alors que je n'ai
       jamais cliqué sur son bouton "parents" dans cette vue précise.
    3. Pivot → Edmund Tudor (père de Henry Tudor — branche jamais touchée de la session) : ni son
       père Owen Tudor ni sa mère Catherine of Valois ne se déplient — les deux restent sur
       "Afficher les parents" (repliés).
    
    Conclusion : ce n'est pas "la branche maternelle se déplie toujours", ni une histoire de
    volume de données — Elizabeth of York restait développée parce que je l'avais dépliée
    manuellement plus tôt dans la session ; Catherine of Valois, jamais touchée, restait repliée
    par défaut. **Le repli/dépli semble donc être un état persistant par personne (session ou
    compte), et non un état propre à l'écran/pivot courant.**
- **Persistance partielle, à nuancer.** Le point précédent contredit en partie l'observation
  initiale du fil d'Ariane (retour à un pivot précédent sans restaurer *son propre* état
  d'expansion) — il faudrait un test dédié pour savoir si c'est le pivot lui-même qui ne mémorise
  jamais son état, ou si mon test précédent n'avait simplement pas touché à ses sections avant de
  changer de pivot. `[à confirmer]`
- **Clic sur une carte** ouvre un popup (Profil / Rechercher / Indices / "...") ; cliquer
  ailleurs dans le canevas le ferme. Cliquer précisément sur la vignette photo ouvre au
  contraire un sélecteur de photo de profil — cible d'interaction distincte du reste de la carte. `[vérifié]`

## 4. Règles de connecteurs

- **Union :** trait horizontal court, coloré, entre les deux cartes d'un couple. `[vérifié]`
- **Filiation :** un tronc vertical descend du milieu du trait d'union vers une ligne
  horizontale ("bus") qui dessert tous les enfants, avec une chute verticale individuelle vers
  chaque carte enfant — identique au principe de tronc commun déjà implémenté dans
  `layout.ts` (edges "child" avec chemins arrondis). `[vérifié]`
- **Demi-fratrie :** chaque enfant reste raccroché uniquement au(x) parent(s) qu'il partage
  réellement (pas de tronc unique factice reliant tous les demi-frères/sœurs à un couple
  commun inexistant) — cohérent avec le concept `parentIds` de `GenealogyChild` déjà présent
  dans le moteur gen.io. `[vérifié]`

## 5. Cas limites observés

- **0 parent connu :** cases "Ajouter le père"/"Ajouter la mère" en pointillés, gardant la
  géométrie du couple même quand aucun parent n'existe. `[vérifié]`
- **Familles recomposées / personne présente à plusieurs endroits :** bandeau d'avertissement
  explicite dans le popup de la personne, avec lien d'explication — Ancestry choisit de
  signaler activement le doublon plutôt que de le rendre silencieusement. `[vérifié]`
- **Fratrie nombreuse (7-8 demi-frères/sœurs) et descendance nombreuse (11+ petits-enfants) :**
  aucune agrégation/compteur, tout est rendu à plat avec défilement horizontal. `[vérifié]`
- **Personne sans enfant :** aucun chevron d'expansion, pas d'état "désactivé" visible. `[vérifié]`

## 6. Correspondance avec les concepts existants de gen.io

| Concept Ancestry observé | Concept gen.io existant | Écart / action |
|---|---|---|
| Rangée de fratrie inline, demi-fratrie mêlée | `GenealogyFamily.children` + `GenealogyChild.parentIds` (`src/lib/domain/genealogy/tree.ts`) | Déjà couvert structurellement ; à vérifier que le rendu visuel ne sépare pas visuellement les demi-frères/sœurs |
| Tronc commun couple → enfants | Edges "child" avec chemins arrondis (`layout.ts`) | Déjà implémenté, correspond au rendu observé |
| Bascule parents+fratrie couplée | `VisibilityToggleButton` (`GenealogyTree.tsx`) — actuellement distincte pour parents et fratrie | gen.io sépare déjà les deux ; décider si on aligne sur le comportement couplé d'Ancestry ou si l'on garde la séparation (plus flexible) |
| Bascule enfants tout-ou-rien | Boutons expand ascendants/descendants (`onExpand`) + toggle fratrie/parents | Comportement équivalent déjà présent |
| Cases "Ajouter le père/mère" | Boutons "add father/add mother" (`onToggleAddParents`/`onAddParent`) | Déjà implémenté, rendu très proche |
| Unions multiples avec interrupteurs indépendants | `SwitchSpouseButton` (dropdown, actuellement exclusif : un seul conjoint actif) | Écart : Ancestry permet d'afficher plusieurs conjoints simultanément avec une bordure distinguant l'union "biologique" ; gen.io n'affiche qu'un conjoint à la fois |
| Changement de pivot + fil d'Ariane | Navigation vers `/people/[slug]` sans historique de pivots visités | Écart : pas de fil d'Ariane de pivots dans gen.io actuellement |
| Bandeau "personne dupliquée" | Type `"elsewhere"` de `GenealogyChild` (structurel, pas de bandeau utilisateur) | Écart : gen.io gère la duplication structurellement mais ne le signale pas explicitement à l'utilisateur |
| Badge "+N" sur la fratrie repliée (aucun équivalent côté enfants) | Pas de concept équivalent dans gen.io (`VisibilityToggleButton` est un simple chevron, tout-ou-rien) | Écart mineur : ajouter un compteur au bouton fratrie serait cohérent avec Ancestry ; aucune action nécessaire côté enfants |
| Numérotation Sosa | `src/lib/domain/genealogy/sosa.ts` | Non observé dans l'UI Ancestry testée (pas affiché dans cette vue) |

## Limites de cette analyse

- Un seul arbre de test (généalogie royale anglaise, compte créé pour cette analyse), pas
  l'arbre 212461866 attendu initialement par l'utilisateur — à recouper avec un arbre réel si
  des cas de figure spécifiques (familles très nombreuses avec vrai badge de comptage,
  adoption, etc.) doivent être vérifiés plus précisément.
- Le couplage strict parents+fratrie (section 3) mériterait d'être re-testé sur une personne
  ayant une fratrie nombreuse mais des parents déjà repliés par ailleurs, pour confirmer qu'il
  n'existe aucun mode de masquage partiel.
