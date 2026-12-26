import { normalizeEvent, RawUsageEvent, trimAll } from "./normalize.js";

export type DuplicateReason = 'DUPLICATE_EXACT' | 'DUPLICATE_CONFLICT';

export interface DedupeResult {
  unique: RawUsageEvent[];
  duplicates: Array<{ reason: DuplicateReason; row: RawUsageEvent }>;
}

function signatureWithoutId(row: RawUsageEvent): string {
  return JSON.stringify([
    row.timestamp,
    row.user_email.toLowerCase(),
    row.project_code.toUpperCase(),
    row.model.toLowerCase(),
    row.input_tokens,
    row.cached_input_tokens,
    row.output_tokens,
    row.status.toLowerCase(),
  ]);
}

export function deduplicateEvents(rows: RawUsageEvent[]): DedupeResult {
  const seen = new Map<string, string>();
  const unique: RawUsageEvent[] = [];
  const duplicates: Array<{ reason: DuplicateReason; row: RawUsageEvent }> = [];

  for (const raw of rows) {
    const trimmed = trimAll(raw);
    const norm = normalizeEvent(trimmed);
    const sig = signatureWithoutId(trimmed);
    const firstSig = seen.get(norm.event_id);

    if (firstSig === undefined) {
      seen.set(norm.event_id, sig);
      unique.push(norm);
    } else {
      duplicates.push({
        reason: firstSig === sig ? 'DUPLICATE_EXACT' : 'DUPLICATE_CONFLICT',
        row: norm,
      });
    }
  }

  return { unique, duplicates };
}