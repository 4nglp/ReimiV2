import { useHistory } from '../../lib/continue';
import { yearKept } from '../../lib/store';
import { YEAR, atYearsEnd } from '../../lib/year';

/** Everything of the year, with the posters that were chosen here */
export default function useYearItems() {
  const now = useHistory();
  const kept = yearKept.use();
  return atYearsEnd(now, kept?.year === YEAR ? kept.items : null);
}
