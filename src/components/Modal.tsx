'use client';

import { shouldCloseOnBackdrop } from '@/lib/modal-backdrop';
import { useEffect, useRef, type ReactNode } from 'react';

type Props = { titleId: string; title: ReactNode; onClose: () => void; wide?: boolean; children: ReactNode };

/**
 * Native modal dialog: showModal() gives the focus trap and the inert background.
 * Closes with Esc, the "Fechar" button or a click on the backdrop; `onClose` fires for all three.
 */
export default function Modal({ titleId, title, onClose, wide, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const down = useRef<EventTarget | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal(); // Strict Mode runs this twice on the same element
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`modal${wide ? ' modal--wide' : ''}`}
      aria-labelledby={titleId}
      onClose={onClose}
      // The dialog has no padding, so only the backdrop can be the target; a drag-selection that ends there must not close it.
      onMouseDown={(e) => { down.current = e.target; }}
      onClick={(e) => shouldCloseOnBackdrop(down.current, e.target, e.currentTarget) && e.currentTarget.close()}
    >
      <div className="modal__panel">
        <div className="modal__bar">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="pill pill--sm pill--ghost" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
            Fechar
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
