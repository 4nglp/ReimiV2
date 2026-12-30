import Switch from '../ui/Switch';

type PicksProps = {
  label: string;
  options: { id: string; name: string; note?: string }[];
  /** Those that aren't wanted */
  off: string[];
  onChange: (off: string[]) => void;
};

/** Several that are each on or off, a row for each */
export default function Picks({ label, options, off, onChange }: PicksProps) {
  return (
    <ul
      aria-label={label}
      className="grid w-full grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-12"
    >
      {options.map(({ id, name, note }) => {
        const on = !off.includes(id);
        return (
          <li
            key={id}
            className="flex h-12 items-center gap-3 border-t border-line"
          >
            <span className={on ? '' : 'text-muted'}>{name}</span>
            {note && <span className="text-sm text-muted">{note}</span>}
            <span className="ms-auto flex">
              <Switch
                label={name}
                on={on}
                onChange={(next) =>
                  onChange(
                    next ? off.filter((other) => other !== id) : [...off, id],
                  )
                }
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
