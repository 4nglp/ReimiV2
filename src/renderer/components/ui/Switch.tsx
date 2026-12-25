type SwitchProps = {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
};

/** For what is only on or off; two named choices are a `Segmented` */
export default function Switch({ label, on, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      // What can be clicked reaches further, so it is as easy to hit as a button.
      className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-200 ease-out after:absolute after:-inset-2 ${
        on
          ? 'border-ink bg-ink'
          : 'border-control bg-transparent hover:border-ink'
      }`}
    >
      <span
        aria-hidden
        className={`motion-move absolute left-[3px] top-[3px] h-5 w-5 rounded-full transition-[transform,background-color] duration-200 ease-out ${
          on ? 'translate-x-5 bg-paper' : 'bg-muted'
        }`}
      />
    </button>
  );
}
