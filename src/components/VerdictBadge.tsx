import { VERDICT_ICON } from '@/lib/verdict-view';
import type { Verdict } from '@/lib/types';

/** Icon plus text, and a different shape per verdict: never color alone. */
export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <span className={`badge badge--${verdict.toLowerCase()}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={VERDICT_ICON[verdict]} />
      </svg>
      {verdict}
    </span>
  );
}
