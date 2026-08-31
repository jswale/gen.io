export const messages = {
  app: {
    name: "Généalogie",
  },
  nav: {
    trees: "Arbres",
    search: "Recherche",
    sources: "Sources",
    activity: "Activité",
    settings: "Paramètres",
  },
  theme: {
    dark: "Sombre",
    light: "Clair",
    toDark: "Activer le thème sombre",
    toLight: "Activer le thème clair",
  },
  trees: {
    title: "Mes arbres",
    subtitle:
      "Chaque arbre regroupe les personnes et les liens qui composent une branche de votre histoire.",
    empty: "Aucun arbre pour le moment. Créez votre premier arbre.",
    badge: "Arbre",
    create: "Créer un arbre",
    nameLabel: "Nom de l'arbre",
    namePlaceholder: "Ex. : Famille Martin",
    submit: "Créer",
    created: "Arbre créé.",
    error: "Une erreur est survenue lors de la création.",
  },
  placeholder: {
    title: "À venir",
    body: "Cette page sera développée dans une prochaine itération.",
    badge: "Itération suivante",
  },
} as const;

export type Messages = typeof messages;