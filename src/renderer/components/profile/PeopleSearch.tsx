import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SearchField, useSlash } from '../ui/SearchField';

/** Looks for people as one types; the text is in the route's `?q=`. */
export default function PeopleSearch() {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const query = new URLSearchParams(search).get('q') ?? '';
  useSlash(input);

  const find = (text: string) =>
    navigate(`/people${text ? `?q=${encodeURIComponent(text)}` : ''}`, {
      replace: pathname === '/people',
    });

  return (
    <div role="search" className="w-80">
      <SearchField
        ref={input}
        aria-label="Search people"
        placeholder="Search people"
        value={query}
        onChange={(e) => find(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          // Otherwise Escape also leaves the page.
          e.stopPropagation();
          if (query) find('');
          else input.current?.blur();
        }}
        onClear={() => {
          find('');
          input.current?.focus();
        }}
      />
    </div>
  );
}
