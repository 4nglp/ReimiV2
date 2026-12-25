import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SearchField, useSlash } from './ui/SearchField';
import { safeDecode } from '../lib/text';

/**
 * Filters the library, or the open category, as you type. The text is kept in
 * the route's `?q=`, so it is still there coming back from a title.
 */
export default function LibrarySearch() {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const query = params.get('q') ?? '';
  const category = pathname.match(/^\/category\/(.+)$/)?.[1];
  const hearts = pathname === '/favorites';
  const here = pathname === '/' || hearts || !!category;
  const label = category
    ? `Search ${safeDecode(category)}`
    : `Search your ${hearts ? 'favorites' : 'library'}`;
  useSlash(input);

  const find = (text: string) => {
    if (text) params.set('q', text);
    else params.delete('q');
    // Settings and Downloads have nothing to filter.
    navigate(`${here ? pathname : '/'}?${params}`, { replace: here });
  };

  return (
    <div role="search" className="w-80">
      <SearchField
        ref={input}
        aria-label={label}
        placeholder={label}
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
