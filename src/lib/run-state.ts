/** Per-run UI state. Every new run (mount or "Rodar de novo") starts from exactly this. */
export const freshRunState = (): { target: number | null; analysisOpen: boolean; saved: boolean; savedId: string | null } => ({ target: null, analysisOpen: false, saved: false, savedId: null });
