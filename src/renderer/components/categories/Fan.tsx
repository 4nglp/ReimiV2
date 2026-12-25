import Cover from '../ui/Cover';
import { useCovers } from '../../lib/continue';
import { SeriesItem } from '../../lib/store';

type Place = { rest: string; spread: string };

/** From the back to the front, for one, two and three covers */
const places: Place[][] = [
  [{ rest: '', spread: 'group-hover/fan:scale-[1.05]' }],
  [
    {
      rest: 'translate-x-[36%] rotate-[6deg] scale-[0.94]',
      spread: 'group-hover/fan:translate-x-[54%] group-hover/fan:rotate-[9deg]',
    },
    {
      rest: '-translate-x-[36%] -rotate-[4deg]',
      spread:
        'group-hover/fan:-translate-x-[54%] group-hover/fan:-rotate-[7deg]',
    },
  ],
  [
    {
      rest: '-translate-x-[52%] -rotate-[7deg] scale-[0.88]',
      spread:
        'group-hover/fan:-translate-x-[78%] group-hover/fan:-rotate-[11deg]',
    },
    {
      rest: 'translate-x-[52%] rotate-[7deg] scale-[0.88]',
      spread:
        'group-hover/fan:translate-x-[78%] group-hover/fan:rotate-[11deg]',
    },
    { rest: '', spread: 'group-hover/fan:-translate-y-1.5' },
  ],
];

/**
 * Up to three covers held like cards, which spread when the element with
 * `group/fan` is pointed at. Only real ones: with fewer, they are arranged
 * differently instead of leaving a gap.
 */
export default function Fan({
  items,
  className,
}: {
  items: SeriesItem[];
  /** Its height; the covers follow */
  className: string;
}) {
  const coverOf = useCovers();
  const [front, ...behind] = items.slice(0, 3);
  // The first one goes in front.
  const cards = front ? [...behind, front] : [];
  return (
    <span
      aria-hidden
      className={`relative flex w-full items-center justify-center ${className}`}
    >
      {cards.map((item, i) => {
        const { rest, spread } = places[cards.length - 1][i];
        return (
          <Cover
            key={item.path}
            src={coverOf(item)}
            title={item.title}
            className={`motion-move !absolute aspect-[2/3] h-full !rounded-lg shadow-[0_6px_20px_rgb(0_0_0/0.55)] transition-transform duration-300 ease-out ${rest} ${spread}`}
          />
        );
      })}
      {!front && (
        <span className="aspect-[2/3] h-full rounded-lg border border-dashed border-ink/25" />
      )}
    </span>
  );
}
