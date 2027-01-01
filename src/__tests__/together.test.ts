import {
  Party,
  addressOf,
  isFree,
  newsOf,
  paceTo,
  placeNow,
  readEntry,
  readInvites,
  readParty,
  waitedFor,
  wishOf,
} from '../renderer/lib/together';
import { saidOf } from '../renderer/lib/systemNotices';

const episode = {
  path: 'shahiid:5:frieren',
  series: '/shahiid/seasons/frieren',
  title: 'Frieren',
  label: 'Episode 5',
  cover: '',
  movie: false,
};
const chapter = {
  ...episode,
  path: '12',
  series: '/atsumaru/manga/abc',
  label: 'Chapter 12',
};
const person = (username: string, more: object = {}) => ({
  username,
  name: username.toUpperCase(),
  here: true,
  away: false,
  waited: false,
  ...more,
});
const party = (more: object = {}) =>
  readParty(
    {
      id: 'one',
      kind: 'watching',
      entry: episode,
      playing: true,
      running: true,
      place: 100,
      speed: 1,
      rev: 4,
      by: '',
      people: [person('me'), person('odlan')],
      ...more,
    },
    1000,
  ) as Party;

describe('What the others have open', () => {
  it('is an episode or a chapter, and nothing else', () => {
    expect(readEntry(episode, 'watching')?.path).toBe('shahiid:5:frieren');
    expect(readEntry(chapter, 'reading')?.series).toBe('/atsumaru/manga/abc');
    expect(readEntry(chapter, 'watching')).toBeNull();
    expect(readEntry(episode, 'reading')).toBeNull();
    expect(readEntry({ ...chapter, series: '' }, 'reading')).toBeNull();
    expect(readEntry({ ...episode, title: '' }, 'watching')).toBeNull();
    expect(readEntry('x', 'watching')).toBeNull();
  });

  it('leads nowhere else', () => {
    ['../settings', 'a/b', '..', 'a?b', 'a%2e%2e%2fb', '%252e', ''].forEach(
      (path) => expect(readEntry({ ...episode, path }, 'watching')).toBeNull(),
    );
    expect(
      readEntry({ ...episode, series: '/settings' }, 'watching')?.series,
    ).toBe('');
  });

  it('shows covers only from where the sources keep theirs', () => {
    const cover = 'https://evil.example/track.png';
    expect(readEntry({ ...episode, cover }, 'watching')?.cover).toBe('');
  });

  it('has an address here', () => {
    expect(addressOf('watching', episode)).toBe('/es/shahiid%3A5%3Afrieren');
    expect(addressOf('watching', { ...episode, movie: true })).toBe(
      '/es/movies/shahiid%3A5%3Afrieren',
    );
    expect(addressOf('reading', chapter)).toBe('/atsumaru/read/abc/12');
  });
});

describe('How it stands', () => {
  it('is over without an answer', () => {
    expect(readParty(null)).toBeNull();
    expect(readParty({ id: 'one', entry: {} })).toBeNull();
  });

  it('goes on since it was heard, at its speed', () => {
    expect(placeNow(party(), 3000)).toBe(102);
    expect(placeNow(party({ speed: 1.5 }), 3000)).toBe(103);
    expect(placeNow(party({ running: false }), 3000)).toBe(100);
  });

  it('keeps the speed within what a video can do', () => {
    expect(party({ speed: 900 }).speed).toBe(4);
    expect(party({ speed: 'x' }).speed).toBe(1);
  });

  it('waits for whoever is still loading, but only if it should play', () => {
    const people = [person('me'), person('odlan', { waited: true })];
    expect(waitedFor(party({ people })).map((one) => one.username)).toEqual([
      'odlan',
    ]);
    expect(waitedFor(party({ people, playing: false }))).toEqual([]);
  });
});

describe('Keeping up', () => {
  it('leaves small differences alone and makes up for others slowly', () => {
    expect(paceTo(0.05, 1)).toBe(1);
    expect(paceTo(0.2, 1)).toBeCloseTo(1.05);
    expect(paceTo(0.5, 1)).toBeCloseTo(1.1);
    expect(paceTo(5, 1)).toBeCloseTo(1.1);
    expect(paceTo(-5, 2)).toBeCloseTo(1.8);
  });
});

describe('What is said of the others', () => {
  const by = (change: string, more: object = {}) =>
    newsOf(party(), party({ rev: 5, by: 'odlan', change, ...more }), 'me');

  it('says what they did', () => {
    expect(by('pause')).toBe('ODLAN paused');
    expect(by('place', { place: 754 })).toBe('ODLAN went to 12:34');
    expect(by('speed', { speed: 1.5 })).toBe('ODLAN set the speed to 1.5x');
    expect(by('entry')).toBe('ODLAN opened Episode 5');
  });

  it('says nothing of what one did oneself, or was said', () => {
    expect(by('pause', { by: 'me' })).toBe('');
    expect(by('pause', { rev: 4 })).toBe('');
  });

  it('says who comes and goes', () => {
    const alone = party({ people: [person('me')] });
    expect(newsOf(alone, party(), 'me')).toBe('ODLAN joined');
    expect(newsOf(party(), alone, 'me')).toBe('ODLAN left');
  });
});

describe('Who is in control', () => {
  const asked = (what: string, more: object = {}, over: object = {}) => {
    const now = party({
      rule: 'vote',
      leader: 'me',
      vote: {
        id: 'v',
        by: 'odlan',
        what,
        change: more,
        yes: ['odlan'],
        left: 9,
      },
      ...over,
    });
    return wishOf(now, now.vote!);
  };

  it('is everyone, as long as nothing else is known', () => {
    expect(party({ rule: 'x' }).rule).toBe('all');
    expect(isFree(party(), 'odlan')).toBe(true);
  });

  it('is only the leader, if they want it so', () => {
    const now = party({ rule: 'leader', leader: 'me' });
    expect(isFree(now, 'me')).toBe(true);
    expect(isFree(now, 'odlan')).toBe(false);
  });

  it('is nobody alone in a vote, unless there is nobody to ask', () => {
    const now = party({ rule: 'vote', leader: 'me' });
    expect(isFree(now, 'me')).toBe(false);
    const people = [person('me'), person('odlan', { away: true })];
    expect(isFree(party({ rule: 'vote', people }), 'me')).toBe(true);
  });

  it('asks in words', () => {
    expect(asked('pause')).toBe('pause');
    expect(asked('place', { place: 754 })).toBe('go to 12:34');
    expect(asked('entry', { entry: chapter })).toBe('open Chapter 12');
    const reading = { kind: 'reading', entry: chapter, place: 5 };
    expect(asked('place', { place: 6 }, reading)).toBe('turn to page 6');
    expect(asked('place', { place: 4 }, reading)).toBe('turn back to page 4');
  });

  it('says how it went', () => {
    const vote = { id: 'v', by: 'me', what: 'pause', yes: ['me'] };
    const before = party({ rule: 'vote', vote });
    expect(newsOf(before, party({ rule: 'vote' }), 'me')).toBe(
      "The vote didn't pass",
    );
    const after = party({ rule: 'vote', rev: 5, by: 'me', change: 'pause' });
    expect(newsOf(before, after, 'me')).toBe('');
  });

  it('is passed on when the leader leaves', () => {
    const before = party({ rule: 'leader', leader: 'odlan' });
    const after = party({
      rule: 'leader',
      leader: 'me',
      people: [person('me')],
    });
    expect(newsOf(before, after, 'me')).toBe('ODLAN left, you lead now');
  });
});

describe('Invitations', () => {
  it('are left out when they lead nowhere', () => {
    const one = { ...person('odlan'), id: 'a', kind: 'watching', at: 5 };
    const all = [{ ...one, entry: episode }, { ...one, entry: {} }, null];
    expect(readInvites(all).map(({ id, name }) => [id, name])).toEqual([
      ['a', 'ODLAN'],
    ]);
  });

  it('say in Windows who asks for what', () => {
    expect(
      saidOf({
        id: 'party:a',
        kind: 'together',
        title: 'Odlan',
        note: 'Watch together',
        text: 'Frieren, Episode 5',
        path: '/together/a',
        at: 1,
        seen: false,
      }),
    ).toEqual({
      title: 'Odlan asks you to watch together',
      text: 'Frieren, Episode 5',
    });
  });
});
