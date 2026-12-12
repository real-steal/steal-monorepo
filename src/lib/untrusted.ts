// Text scraped from public pages (or echoed by an LLM) is untrusted data: one line, bounded, no delimiter tokens.
// Two passes so "<<<<<<CONVERSA>>>>>>" loses both bracket runs; case-insensitive on purpose.
export const defang = (t: string): string =>
  t.replace(/<{2,}\s*(CONVERSA|REGRAS|TEXTO)/gi, '$1').replace(/(CONVERSA|REGRAS|TEXTO)\s*>{2,}/gi, '$1');

export const oneLine = (t: string, max: number): string => defang(t.replace(/\s+/g, ' ').trim()).slice(0, max).trim();
