
export interface RawUsageEvent {
    event_id: string;
    timestamp: string;
    user_email: string;
    project_code: string;
    model: string;
    input_tokens: string;
    cached_input_tokens: string;
    output_tokens: string;
    status: string;
}

export function trimAll(event: RawUsageEvent): RawUsageEvent {
  return Object.fromEntries(
    Object.entries(event).map(([key, value]) => [key, value.trim()])
  ) as RawUsageEvent;
}

export function normalizeEvent(row: RawUsageEvent): RawUsageEvent {
  const t = trimAll(row);
  return {
    ...t,
    event_id: t.event_id.toUpperCase(),
    project_code: t.project_code.toUpperCase(),
    user_email: t.user_email.toLowerCase(),
    model: t.model.toLowerCase(),
    status: t.status.toLowerCase(),
  };
}