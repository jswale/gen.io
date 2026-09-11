// Sérialisation des histoires (récits libres attachés à un événement).

export type StoryRecord = {
  treeId: string;
  eventId: string;
  title?: string;
  body: string;
};

export function parseStoryInput(value: unknown): StoryRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Partial<StoryRecord>;

  if (typeof record.treeId !== "string" || record.treeId.length === 0) {
    return null;
  }
  if (typeof record.eventId !== "string" || record.eventId.length === 0) {
    return null;
  }
  if (typeof record.body !== "string" || record.body.trim().length === 0) {
    return null;
  }

  return {
    treeId: record.treeId,
    eventId: record.eventId,
    body: record.body.trim(),
    ...(record.title !== undefined && typeof record.title === "string"
      ? { title: record.title.trim() || undefined }
      : {}),
  };
}
