// Explicit coercion for the TracingInsights/FastF1 JSON. Missing values arrive as null, "None", "NaN" or "".
// Nothing here guesses: an unparseable value becomes null and the caller decides what that means.

export type Columnar = Record<string, readonly unknown[]>;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isMissing(value: unknown): boolean {
  return value === null || value === undefined || value === 'None' || value === 'NaN' || value === '';
}

export function toNumber(value: unknown): number | null {
  if (isMissing(value)) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toBoolean(value: unknown): boolean | null {
  if (isMissing(value)) return null;
  if (typeof value === 'boolean') return value;
  if (value === 'True' || value === 'true' || value === 1) return true;
  if (value === 'False' || value === 'false' || value === 0) return false;
  return null;
}

export function toText(value: unknown): string {
  return isMissing(value) ? '' : String(value);
}
