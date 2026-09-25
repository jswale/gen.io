export type ImportUnhandled = {
  context: string;
  tag: string;
  count: number;
  example?: string;
};

export type ImportResult = {
  id: string;
  created: number;
  skippedDuplicates: number;
  unhandled?: ImportUnhandled[];
};

/**
 * Lit la réponse NDJSON de POST /api/v1/import (confirm: true) : une ligne
 * JSON par événement de progression, puis un événement final "done".
 * Si la réponse n'expose pas de flux lisible (par ex. un mock de test),
 * on retombe sur `response.json()` sans progression.
 */
export async function readImportStream(
  response: Response,
  onProgress: (done: number, total: number) => void,
): Promise<ImportResult | undefined> {
  const reader = response.body?.getReader();
  if (!reader) {
    const body = (await response.json().catch(() => null)) as { import?: ImportResult } | null;
    return body?.import;
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let result: ImportResult | undefined;

  while (true) {
    const { value, done: streamDone } = await reader.read();
    if (streamDone) break;
    buffer += decoder.decode(value, { stream: true });
    let newlineIndex = buffer.indexOf("\n");
    while (newlineIndex !== -1) {
      const line = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);
      if (line) {
        const event = JSON.parse(line) as
          | { type: "progress"; done: number; total: number }
          | { type: "done"; import: ImportResult }
          | { type: "error"; message: string };
        if (event.type === "progress") onProgress(event.done, event.total);
        else if (event.type === "done") result = event.import;
        else if (event.type === "error") throw new Error(event.message);
      }
      newlineIndex = buffer.indexOf("\n");
    }
  }

  return result;
}
