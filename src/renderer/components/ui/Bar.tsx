import { MouseEvent, ReactNode } from 'react';
import { BackIcon, Icon } from './icons';

/* What floats over a video or a page, in the player and the reader */

export const BAR_BUTTON =
  'flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-3 text-[15px] font-medium transition-colors duration-150 hover:bg-ink/15 active:bg-ink/25 disabled:pointer-events-none disabled:opacity-40';

export function BarButton({
  icon: ButtonIcon = undefined,
  label,
  hint = label,
  keys = '',
  tour = undefined,
  disabled = false,
  children = null,
  onClick,
}: {
  /** For the few that have no word */
  icon?: Icon;
  label: string;
  /** The tooltip, where it can say more than the label */
  hint?: string;
  keys?: string;
  /** What the guide calls it, if it points at it */
  tour?: string;
  disabled?: boolean;
  /** The word on it */
  children?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-tour={tour}
      aria-label={label}
      title={keys ? `${hint} (${keys})` : hint}
      disabled={disabled}
      onClick={onClick}
      className={BAR_BUTTON}
    >
      {ButtonIcon && <ButtonIcon aria-hidden className="h-6 w-6" />}
      {children}
    </button>
  );
}

/** Back, and what is open */
export function BarHeading({
  title,
  label,
  onBack,
}: {
  title: string;
  label: ReactNode;
  onBack: () => void;
}) {
  return (
    <>
      <BarButton icon={BackIcon} label="Back" keys="Esc" onClick={onBack} />
      <div className="min-w-0 flex-1">
        <bdi className="block truncate text-lg font-semibold leading-6">
          {title}
        </bdi>
        <bdi className="block truncate text-sm text-ink/75">{label}</bdi>
      </div>
    </>
  );
}

export function SettingsButton({
  open,
  onClick,
}: {
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-settings
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onClick}
      className={BAR_BUTTON}
    >
      Settings
    </button>
  );
}

/** Says in the middle of the screen what a key just changed */
export function Note({ text, detail = '' }: { text: string; detail?: string }) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute left-1/2 top-1/2 z-30 min-w-32 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-black/70 px-7 py-4 text-center"
    >
      <p className="text-3xl font-bold tabular-nums">{text}</p>
      {detail && (
        <p className="mt-0.5 text-[15px] tabular-nums text-ink/75">{detail}</p>
      )}
    </div>
  );
}

/** Or Space and Enter would press the button that was clicked last */
export function releaseFocus(e: MouseEvent) {
  const focused = document.activeElement;
  if (e.detail > 0 && focused?.closest('[data-bar]'))
    (focused as HTMLElement).blur();
}
