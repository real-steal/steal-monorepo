/** Leading icon of a saved case: upload arrow for imported files, chat bubble for live runs. The label stays real text elsewhere. */
export function SourceIcon({ imported }: { imported: boolean }) {
  return (
    <span className="srcicon" {...(imported ? { 'data-source': 'import', title: 'Importado de arquivo JSON' } : { 'data-source': 'live' })}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
        {imported ? <path d="M12 16V4m0 0l-4 4m4-4l4 4M5 14v4a2 2 0 002 2h10a2 2 0 002-2v-4" /> : <path d="M5 5h14a1 1 0 011 1v9a1 1 0 01-1 1h-8l-4 3.5V16H5a1 1 0 01-1-1V6a1 1 0 011-1z" />}
      </svg>
    </span>
  );
}
