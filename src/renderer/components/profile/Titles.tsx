/** What some of them stand for, shown when they are pointed at */
const REASONS: Record<string, string> = {
  Creator: 'Made Reimi',
  Developer: 'Builds Reimi',
  'Day One': 'Here since the very start',
  'Mod Without Power': 'Can ban nobody',
  Tester: 'Tries new things before everyone else',
};

const reasonOf = (title: string) =>
  /^\d+\w\w member$/.test(title)
    ? 'One of the first ten accounts'
    : REASONS[title];

/** What someone was given by whoever runs Reimi; nobody can choose their own */
export default function Titles({ titles }: { titles: string[] }) {
  if (!titles.length) return null;
  return (
    <ul aria-label="Titles" className="mt-3 flex flex-wrap gap-2">
      {titles.map((title) => (
        <li
          key={title}
          title={reasonOf(title)}
          className={`cursor-default rounded-md px-2.5 py-1 text-sm font-semibold leading-5 ${
            title === 'Creator'
              ? 'bg-ink text-paper'
              : 'bg-ink/10 text-ink ring-1 ring-inset ring-ink/20'
          }`}
        >
          <bdi>{title}</bdi>
        </li>
      ))}
    </ul>
  );
}
