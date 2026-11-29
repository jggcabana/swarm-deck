/** The single null vocabulary: unavailable, N/A, missing and "no machine" are never used. */
export const UNKNOWN = 'unknown';

type Instant = string | number | null | undefined;
const toMs = (at: Instant): number => typeof at === 'number' ? at : at ? Date.parse(at) : NaN;

/** Zero stays zero; only null, undefined, empty and non-finite values read as unknown. */
export function orUnknown(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === '' || (typeof value === 'number' && !Number.isFinite(value))
    ? UNKNOWN : String(value);
}

/** The first characters of an opaque ID (after a readable prefix such as "subagent-"); callers put the full ID in the title. */
export function shortId(id: string | null | undefined, length = 8): string {
  if (!id) return UNKNOWN;
  const prefixed = /^([a-z][a-z-]*-)([0-9a-f]{32})$/i.exec(id);
  if (prefixed) return `${prefixed[1]}${prefixed[2].slice(0, length)}`;
  const opaque = /^(?:[0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(id) || /^[^\p{L}\p{N}_]{21,}$/u.test(id);
  return opaque ? [...id].slice(0, length).join('') : id;
}

export const usagePercent = (value: number | null | undefined): string => value == null || !Number.isFinite(value)
  ? UNKNOWN : `${new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(value)} %`;
export const sentence = (text: string): string => /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;
export const identity = (machine: string, controller: string): string => machine === controller ? controller : `${machine} · ${controller}`;

/** Replay-relative time such as "+02:14.3" (minutes, seconds, tenths); hours appear past 60 min. */
export function replayOffset(at: Instant, origin: Instant): string {
  const ms = toMs(at) - toMs(origin);
  if (!Number.isFinite(ms)) return UNKNOWN;
  const tenths = Math.round(Math.abs(ms) / 100);
  const hours = Math.floor(tenths / 36000);
  const minutes = String(Math.floor(tenths / 600) % 60).padStart(2, '0');
  const seconds = ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
  return `${ms < 0 ? '-' : '+'}${hours ? `${hours}:` : ''}${minutes}:${seconds}`;
}

/** Wall-relative age/countdown for live timestamps; the caller supplies its ticking clock. */
export function relativeTime(at: Instant, now: Instant): string {
  const ms = toMs(now) - toMs(at);
  if (!Number.isFinite(ms)) return UNKNOWN;
  return ms >= 0 ? `${duration(Math.floor(ms / 1000))} ago` : `in ${duration(Math.ceil(-ms / 1000))}`;
}

/** Lease expiry relative to the selected source clock: replay time or the ticking live wall clock. */
export function leaseExpiry(expiresAt: Instant, now: Instant): string {
  const ms = toMs(expiresAt) - toMs(now);
  if (!Number.isFinite(ms)) return UNKNOWN;
  if (ms > 0) return `expires in ${duration(Math.ceil(ms / 1000))}`;
  return ms > -1000 ? 'expired just now' : `expired ${duration(Math.floor(-ms / 1000))} ago`;
}

function duration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return seconds % 60 ? `${minutes} min ${seconds % 60} s` : `${minutes} min`;
  return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`;
}
