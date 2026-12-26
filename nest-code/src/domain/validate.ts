import { BillingConfig } from "./config.js";
import { RawUsageEvent } from "./normalize.js";

export type ExclusionReason = 'INVALID_TIMESTAMP' | 'OUT_OF_PERIOD' | 'INVALID_TOKENS' | 'CACHED_EXCEEDS_INPUT' | 'INVALID_STATUS';

export interface ValidatedEvent {
    event_id: string;
    timestamp_utc: string;
    utc_date: string; // YYYY-MM-DD
    user_email: string;
    project_code: string;
    model: string;
    input_tokens: number;
    cached_input_tokens: number;
    output_tokens: number;
    status: 'success' | 'error';
}

const ISO_UTC_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})?$/;
const DIGITS_RE = /^\d+$/;

export function parseUtcTimestamp(input: string): { utcIso: string; utcDate: string } | null {
    const match = ISO_UTC_RE.exec(input);
    if (!match) return null;

    const [, y, m, d, hh, mm, ss, offset] = match;
    const normalized = `${y}-${m}-${d}T${hh}:${mm}:${ss}Z`;
    const baseMs = Date.parse(normalized);
    if (Number.isNaN(baseMs)) return null;

    // Verify calendar validity (rejects 2026-11-31)
    const check = new Date(baseMs);
    if (
        check.getUTCFullYear() !== Number(y) ||
        check.getUTCMonth() + 1 !== Number(m) ||
        check.getUTCDate() !== Number(d)
    ) {
        return null;
    }

    let offsetMinutes = 0;
    if (offset && offset !== 'Z') {
        const sign = offset.startsWith('-') ? -1 : 1;
        const [oh, om] = offset.slice(1).split(':').map(Number);
        if (om >= 60) return null;
        offsetMinutes = sign * (oh * 60 + om);
    }

    const utcDateObj = new Date(baseMs - offsetMinutes * 60_000);
    const utcIso = utcDateObj.toISOString();
    return { utcIso, utcDate: utcIso.slice(0, 10) };
}

export function validateEvent(
    row: RawUsageEvent,
    config: BillingConfig,
): { ok: true; value: ValidatedEvent } | { ok: false; reason: ExclusionReason } {
    const ts = parseUtcTimestamp(row.timestamp);
    if (!ts) return { ok: false, reason: 'INVALID_TIMESTAMP' };

    const [yearStr, monthStr] = config.billingMonth.split('-');
    const startIso = `${yearStr}-${monthStr}-01T00:00:00.000Z`;
    const nextMonth = Number(monthStr) === 12 ? 1 : Number(monthStr) + 1;
    const nextYear = Number(monthStr) === 12 ? Number(yearStr) + 1 : Number(yearStr);
    const endIso = `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}-01T00:00:00.000Z`;

    if (ts.utcIso < startIso || ts.utcIso >= endIso) {
        return { ok: false, reason: 'OUT_OF_PERIOD' };
    }

    if (
        !DIGITS_RE.test(row.input_tokens) ||
        !DIGITS_RE.test(row.output_tokens) ||
        (row.cached_input_tokens !== '' && !DIGITS_RE.test(row.cached_input_tokens))
    ) {
        return { ok: false, reason: 'INVALID_TOKENS' };
    }

    const inputTokens = Number(row.input_tokens);
    const cachedTokens = row.cached_input_tokens === '' ? 0 : Number(row.cached_input_tokens);
    const outputTokens = Number(row.output_tokens);

    if (cachedTokens > inputTokens) {
        return { ok: false, reason: 'CACHED_EXCEEDS_INPUT' };
    }

    if (row.status !== 'success' && row.status !== 'error') {
        return { ok: false, reason: 'INVALID_STATUS' };
    }

    return {
        ok: true,
        value: {
            event_id: row.event_id,
            timestamp_utc: ts.utcIso,
            utc_date: ts.utcDate,
            user_email: row.user_email,
            project_code: row.project_code,
            model: row.model,
            input_tokens: inputTokens,
            cached_input_tokens: cachedTokens,
            output_tokens: outputTokens,
            status: row.status,
        },
    };
}