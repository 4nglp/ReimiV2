/** What some of them stand for, shown when they are pointed at */
const REASONS: Record<string, string> = {
  Creator: 'Made Reimi',
  Developer: 'Builds Reimi',
  'Day One': 'Here since the very start',
  'Mod Without Power': 'Can ban nobody',
  Tester: 'Tries new things before everyone else',
};

/** The first ten have their number by themselves, others only by hand */
const reasonOf = (title: string) => {
  const place = /^(\d+)\w\w member$/.exec(title)?.[1];
  if (!place) return REASONS[title];
  return Number(place) <= 10
    ? 'One of the first ten accounts'
    : `Account number ${place}`;
};

const SHAPE = 'rounded-md px-2.5 py-1 text-sm font-semibold leading-5';
/** Only an outline, so that it isn't taken for one that was given */
const OWN = 'text-ink ring-1 ring-inset ring-ink/50';

/**
 * What someone was given by whoever runs Reimi, and at the end the one that
 * they made themselves, if they were there from day one.
 */
export default function Titles({
  titles,
  own,
  onOwn,
}: {
  titles: string[];
  own?: string | null;
  /** On one's own profile, to make or change it */
  onOwn?: () => void;
}) {
  if (!titles.length && !onOwn) return null;
  return (
    <ul aria-label="Titles" className="mt-3 flex flex-wrap gap-2">
      {titles.map((title) => {
        const isOwn = !!own && title === own;
        if (isOwn && onOwn) {
          return (
            <li key={title}>
              <button
                type="button"
                data-tour="own-title"
                title="Change your title"
                onClick={onOwn}
                className={`${SHAPE} ${OWN} transition-colors duration-150 hover:bg-ink hover:text-paper`}
              >
                <bdi>{title}</bdi>
              </button>
            </li>
          );
        }
        let look = 'bg-ink/10 text-ink ring-1 ring-inset ring-ink/20';
        if (title === 'Creator') look = 'bg-ink text-paper';
        if (isOwn) look = OWN;
        return (
          <li
            key={title}
            title={isOwn ? 'A title of their own' : reasonOf(title)}
            className={`cursor-default ${SHAPE} ${look}`}
          >
            <bdi>{title}</bdi>
          </li>
        );
      })}
      {onOwn && !own && (
        <li>
          <button
            type="button"
            data-tour="own-title"
            onClick={onOwn}
            className={`${SHAPE} text-muted underline-offset-4 hover:text-ink hover:underline`}
          >
            Create your own title
          </button>
        </li>
      )}
    </ul>
  );
}
