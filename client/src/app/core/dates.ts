/** Format an ISO date (or date-only string) for display in the user's locale. */
export function formatDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '';
  // Date-only values ("2026-12-18") are stored as UTC midnight; show them as that calendar day.
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return withTime
    ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : d.toLocaleDateString(undefined, { dateStyle: 'full', timeZone: 'UTC' });
}

/** ISO -> "YYYY-MM-DD" for <input type="date">. */
export function toDateInput(iso: string | null | undefined): string {
  return iso ? new Date(iso).toISOString().slice(0, 10) : '';
}
