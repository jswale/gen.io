// Modèle des relations (voir plan.md §2-3 et §6).
// Une Relation relie des personnes via des participations typées
// (rôle + séquence). Les invariants garantissent la cohérence :
// participants requis, pas d'auto-référence, structure selon le type.

export const RELATION_TYPES = {
  UNION: "UNION",
  PARENT_CHILD: "PARENT_CHILD",
} as const;

export type RelationType = (typeof RELATION_TYPES)[keyof typeof RELATION_TYPES];

export const RELATION_ROLES = {
  SPOUSE: "SPOUSE",
  PARENT: "PARENT",
  CHILD: "CHILD",
} as const;

export type RelationRole = (typeof RELATION_ROLES)[keyof typeof RELATION_ROLES];

export const RELATION_CERTAINTY = {
  UNKNOWN: "UNKNOWN",
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
} as const;

export type RelationCertainty =
  (typeof RELATION_CERTAINTY)[keyof typeof RELATION_CERTAINTY];

export type ParticipationInput = {
  personId: string;
  role: RelationRole;
  sequence?: number;
};

export type RelationInput = {
  type: RelationType;
  certainty: RelationCertainty;
  treeId: string;
  participations: ParticipationInput[];
};

export type ValidationResult = { ok: true } | { ok: false; errors: string[] };

const UNKNOWN_ERR = "Certitude inconnue.";

export function isRelationType(value: unknown): value is RelationType {
  return Object.values(RELATION_TYPES).includes(value as RelationType);
}

export function isRelationRole(value: unknown): value is RelationRole {
  return Object.values(RELATION_ROLES).includes(value as RelationRole);
}

export function isRelationCertainty(value: unknown): value is RelationCertainty {
  return Object.values(RELATION_CERTAINTY).includes(
    value as RelationCertainty,
  );
}

/** Valide une relation. Retourne la liste des erreurs (vide si valide). */
export function validateRelation(input: RelationInput): ValidationResult {
  const errors: string[] = [];

  if (!isRelationType(input.type)) {
    errors.push("Type de relation inconnu.");
  }
  if (!isRelationCertainty(input.certainty)) {
    errors.push(UNKNOWN_ERR);
  }

  const personIds = input.participations.map((p) => p.personId);
  if (personIds.length < 2) {
    errors.push("Une relation implique au moins deux personnes.");
  }

  const uniqueIds = new Set(personIds);
  if (uniqueIds.size !== personIds.length) {
    errors.push("Une personne ne peut pas participer deux fois à la même relation.");
  }

  for (const participation of input.participations) {
    if (!isRelationRole(participation.role)) {
      errors.push(`Rôle inconnu : ${participation.role}.`);
    }
  }

  if (input.type === RELATION_TYPES.UNION) {
    if (personIds.length !== 2) {
      errors.push("Une union implique exactement deux personnes.");
    }
    if (
      input.participations.some(
        (p) => p.role !== RELATION_ROLES.SPOUSE,
      )
    ) {
      errors.push("Une union ne comporte que des conjoints.");
    }
  }

  if (input.type === RELATION_TYPES.PARENT_CHILD) {
    const parents = input.participations.filter(
      (p) => p.role === RELATION_ROLES.PARENT,
    );
    const children = input.participations.filter(
      (p) => p.role === RELATION_ROLES.CHILD,
    );
    if (parents.length < 1) {
      errors.push("Une relation parent-enfant a au moins un parent.");
    }
    if (children.length < 1) {
      errors.push("Une relation parent-enfant a au moins un enfant.");
    }
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true };
}