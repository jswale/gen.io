// Collaboration et notifications (voir plan.md §18).
// Une activité décrit ce qui s'est passé ; une notification est ce qui doit
// être porté à l'attention d'un utilisateur.

export const NOTIFICATION_TYPES = {
  INVITATION: "INVITATION",
  MENTION: "MENTION",
  COMMENT: "COMMENT",
  COLLABORATION: "COLLABORATION",
  IMPORT_COMPLETED: "IMPORT_COMPLETED",
  IMPORT_CONFLICT: "IMPORT_CONFLICT",
  MERGE_REVIEW: "MERGE_REVIEW",
  PERMISSION_CHANGE: "PERMISSION_CHANGE",
  EXPORT_COMPLETED: "EXPORT_COMPLETED",
  SECURITY_ALERT: "SECURITY_ALERT",
} as const;

export type NotificationType =
  (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];

export const ACTIVITY_TYPES = {
  COMMENT_CREATED: "COMMENT_CREATED",
  PERSON_CREATED: "PERSON_CREATED",
  PERSON_UPDATED: "PERSON_UPDATED",
  MEMBER_ADDED: "MEMBER_ADDED",
  IMPORT_CONFIRMED: "IMPORT_CONFIRMED",
} as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[keyof typeof ACTIVITY_TYPES];

export function isNotificationType(value: unknown): value is NotificationType {
  return Object.values(NOTIFICATION_TYPES).includes(value as NotificationType);
}