import TitleItem from './profile/TitleItem';
import Row from './ui/Row';
import useDetails from './useDetails';
import { useCovers } from '../lib/continue';
import { library, releases } from '../lib/store';
import { safeDecode } from '../lib/text';

/** Titles with chapters or episodes that came out since they were opened */
export default function NewInLibrary() {
  const all = releases.use();
  const coverOf = useCovers();
  const { ask, details } = useDetails();
  const items = library
    .use()
    .flatMap((item) => {
      const release = all[safeDecode(item.path)];
      return release?.fresh ? { item, release } : [];
    })
    .sort((a, b) => b.release.at - a.release.at);
  return (
    <>
      {items.length > 0 && (
        <Row title="New in your library">
          {items.map(({ item, release }) => (
            <TitleItem
              key={item.path}
              title={item.title}
              path={item.path}
              coverURL={coverOf(item)}
              note={
                release.fresh > 1
                  ? `${release.fresh} new, ${release.label}`
                  : release.label
              }
              onAsk={(e) =>
                ask(e, {
                  title: {
                    title: item.title,
                    path: item.path,
                    coverURL: coverOf(item),
                  },
                })
              }
            />
          ))}
        </Row>
      )}
      {details}
    </>
  );
}
