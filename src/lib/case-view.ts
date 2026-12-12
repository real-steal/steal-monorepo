/** "12/12/2026 13:42"; an unreadable date shows a dash instead of "Invalid Date". */
export function formatCaseDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}
