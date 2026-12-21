export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function toStr(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

export function toInt(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    const n = Number.parseInt(trimmed, 10);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

// A missing list indicates a failed feed. An explicit empty list is valid.
export function soopGameList(payload: unknown): unknown[] | null {
  if (Array.isArray(payload)) return payload;
  return isRecord(payload) && Array.isArray(payload.list) ? payload.list : null;
}

export function soopMatchList(payload: unknown): unknown[] | null {
  if (isRecord(payload) && Array.isArray(payload.match_list)) return payload.match_list;
  return soopGameList(payload);
}
