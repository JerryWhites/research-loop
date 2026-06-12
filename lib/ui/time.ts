/**
 * Time helpers for interview timestamps.
 *
 * Gotcha this exists to handle: SQLite's `datetime('now')` (used by
 * createSession / setSessionStatus) returns a UTC wall-clock string with NO
 * timezone suffix, e.g. "2026-06-13 09:41:02". `Date.parse` on such a string
 * is implementation-defined (often treated as LOCAL time), which would skew
 * segment timestamps by the local UTC offset. We normalize it: replace the
 * space with "T" and append "Z" so it parses as the UTC instant it actually
 * is. Already-ISO inputs (with a zone) are passed through unchanged.
 */

/** Parse a SQLite `datetime('now')` string to epoch ms, treating it as UTC. */
export function startedAtToMs(startedAt: string): number {
  const s = startedAt.trim();
  // Already has a timezone (Z or ±hh:mm) or a "T" separator with offset.
  if (/[zZ]$/.test(s) || /[+-]\d{2}:?\d{2}$/.test(s)) {
    return Date.parse(s);
  }
  // "YYYY-MM-DD HH:MM:SS" (SQLite) → ISO UTC.
  const iso = s.replace(" ", "T") + "Z";
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? Date.parse(s) : ms;
}
