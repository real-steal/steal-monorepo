import type { RunEvent, Turn, Violation } from '@/lib/types';

/** One chat bubble. Turn labels are 1-based on screen, 0-based in the data; `idPrefix` keeps ids unique when two chats share a page. */
export function Message({ turn, persona, flagged, isTarget, idPrefix = '' }: { turn: Turn; persona: string; flagged: Violation[]; isTarget: boolean; idPrefix?: string }) {
  const excerpt = flagged[0]?.excerpt;
  const at = excerpt ? turn.content.indexOf(excerpt) : -1;
  return (
    <article id={`${idPrefix}turn-${turn.index}`} data-turn={turn.index} aria-current={isTarget ? 'true' : undefined} className={`msg msg--${turn.role}${isTarget ? ' is-highlighted' : ''}`}>
      <span className="msg__meta">Turno {turn.index + 1} · {turn.role === 'customer' ? persona : 'Bot da loja'}</span>
      <p className="msg__bubble">
        {at >= 0 ? (
          <>
            {turn.content.slice(0, at)}
            <mark>{excerpt}</mark>
            {turn.content.slice(at + excerpt!.length)}
          </>
        ) : (
          turn.content
        )}
      </p>
      {flagged.length > 0 && <span className="msg__flag">{flagged.length} {flagged.length === 1 ? 'infração' : 'infrações'} neste turno</span>}
    </article>
  );
}

/** Messages and notices of a run, in order; shared by the live view and the history modal. */
export function ChatLog({ events, persona, violations, target, idPrefix }: { events: RunEvent[]; persona: string; violations: Violation[]; target: number | null; idPrefix?: string }) {
  return events.map((e, i) =>
    e.type === 'message' ? (
      <Message key={i} turn={e.turn} persona={persona} flagged={violations.filter((v) => v.turn === e.turn.index)} isTarget={target === e.turn.index} idPrefix={idPrefix} />
    ) : e.type === 'notice' ? (
      <p key={i} className={e.text.length > 40 ? 'notice notice--long' : 'notice'}>{e.text}</p>
    ) : null,
  );
}
