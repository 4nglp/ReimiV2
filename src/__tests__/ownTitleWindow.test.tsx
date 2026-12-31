import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OwnTitle from '../renderer/components/profile/OwnTitle';
import { touring } from '../renderer/lib/guide';
import { invited } from '../renderer/lib/store';
import { welcome } from '../renderer/lib/welcome';

test('it goes on when a tour starts and ends, and after an invitation', () => {
  // That one is over the app at first, and nothing else counted then.
  welcome.set(false);
  const { unmount } = render(
    <MemoryRouter>
      <OwnTitle />
    </MemoryRouter>,
  );
  expect(() => {
    act(() => touring.set({ id: 'x', steps: [] }));
    act(() => invited.set(true));
    act(() => touring.set(null));
    act(() => invited.set(false));
  }).not.toThrow();
  unmount();
});
