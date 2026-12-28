/** As high as real ones, so none looks like the one beside it */
const HEIGHTS = [20, 24, 18, 22, 26, 19, 23];

/** How far a tour is: one book for each step, white once it was opened */
export default function Shelf({ count, at }: { count: number; at: number }) {
  return (
    <span
      aria-hidden
      className="flex h-8 items-end gap-[3px] border-b-2 border-ink/25 px-1"
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          // They only differ in their place.
          // eslint-disable-next-line react/no-array-index-key
          key={i}
          style={{ height: HEIGHTS[i % HEIGHTS.length] }}
          className={`rounded-t-[2px] ${i === at ? 'w-3.5' : 'w-2'} ${i <= at ? 'bg-ink' : 'border border-b-0 border-ink/35'}`}
        />
      ))}
    </span>
  );
}
