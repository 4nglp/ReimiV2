import { ReactNode, useEffect, useId, useRef } from 'react';
import { CloseIcon } from './icons';

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** For the ones that show covers */
  wide?: boolean;
  children: ReactNode;
};

/** Native modal dialog: focus trapping, Escape and the backdrop come with it. */
export default function Dialog({
  open,
  onClose,
  title,
  wide = false,
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onMouseDown={(e) => {
        // On press: a text selected by dragging may end out here.
        if (e.target === ref.current) onClose();
      }}
      className={`sheet m-auto w-[calc(100%-48px)] overflow-hidden rounded-2xl border border-ink/10 bg-surface p-0 text-ink shadow-[0_30px_80px_rgb(0_0_0/0.7)] ${wide ? 'max-w-[760px]' : 'max-w-md'}`}
    >
      {/* What doesn't fit the window scrolls, below the title. */}
      <div className="flex max-h-[calc(100vh-48px)] flex-col">
        <div className="flex shrink-0 items-start justify-between gap-4 px-6 pb-4 pt-6">
          <h2 id={titleId} className="text-xl font-bold leading-8">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close"
            title="Close (Esc)"
            onClick={onClose}
            className="-me-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-ink hover:text-paper"
          >
            <CloseIcon aria-hidden className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-6 pb-6">
          {children}
        </div>
      </div>
    </dialog>
  );
}
