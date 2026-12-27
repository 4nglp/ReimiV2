type PicksProps = {
  label: string;
  options: { id: string; name: string }[];
  /** Those that aren't wanted */
  off: string[];
  onChange: (off: string[]) => void;
};

/** Several that are each on or off, side by side; those that are on are filled */
export default function Picks({ label, options, off, onChange }: PicksProps) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(({ id, name }) => {
        const on = !off.includes(id);
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(on ? [...off, id] : off.filter((other) => other !== id))
            }
            className={`h-10 rounded-lg px-4 text-sm font-medium transition-colors duration-150 ${on ? 'bg-ink text-paper' : 'bg-surface text-muted line-through hover:text-ink'}`}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}
