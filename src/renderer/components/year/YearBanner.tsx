import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import useYearItems from './useYearItems';
import { YEAR, YEAR_PATH, isSeason, yearOf } from '../../lib/year';

/** Over the library, for the month that it is there */
export default function YearBanner() {
  const items = useYearItems();
  if (!isSeason(Date.now())) return null;
  const { empty, anime, manga, novels } = yearOf(items);
  if (empty) return null;
  const covers = [
    ...[anime, manga, novels].flatMap(({ most }) => most.slice(0, 1)),
    ...[anime, manga, novels].flatMap(({ most }) => most.slice(1)),
  ].slice(0, 5);
  return (
    <Link
      to={YEAR_PATH}
      className="group mb-10 flex h-32 items-center gap-6 overflow-hidden rounded-xl bg-surface ps-8"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-heading text-3xl font-semibold">
          Your {YEAR}
        </span>
        <span className="mt-1 block truncate text-muted">
          What you watched and read, and what you couldn&apos;t put down
        </span>
      </span>
      <span className="btn btn-primary shrink-0">Look back</span>
      <span aria-hidden className="flex h-full shrink-0">
        {covers.map(({ key, coverURL }) => (
          <Cover
            key={key}
            src={coverURL}
            title=""
            className="h-full w-[86px] !rounded-none"
          />
        ))}
      </span>
    </Link>
  );
}
