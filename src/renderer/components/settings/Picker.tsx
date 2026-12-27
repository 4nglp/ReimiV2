import { useCallback, useState } from 'react';
import Menu from '../ui/Menu';

/** One of many, in a menu that opens from what is chosen now */
export default function Picker<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const close = useCallback(() => setAt(null), []);
  return (
    <>
      <button
        type="button"
        data-menu
        aria-haspopup="menu"
        aria-expanded={!!at}
        aria-label={`${label}: ${options.find((one) => one.value === value)?.label}`}
        className="btn btn-quiet"
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setAt(at ? null : { x: box.left, y: box.bottom + 8 });
        }}
      >
        {options.find((one) => one.value === value)?.label}
      </button>
      {at && (
        <Menu
          at={at}
          items={options.map((option) => ({
            label: option.label,
            note: option.value === value ? 'Now' : undefined,
            onSelect: () => onChange(option.value),
          }))}
          onClose={close}
        />
      )}
    </>
  );
}
