import { AppState, type AppStateStatus } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type KeptStarts, startsOf } from './starts';

function disk(lost = 0) {
  const kept = { lost };
  const films: KeptStarts = {
    lostStarts: () => kept.lost,
    setLostStarts: (starts) => {
      kept.lost = starts;
    },
  };
  return { kept, films };
}

function phone() {
  const hears = new Set<(state: AppStateStatus) => void>();
  vi.spyOn(AppState, 'addEventListener').mockImplementation((_, hear) => {
    hears.add(hear);
    return { remove: () => hears.delete(hear) };
  });
  return { hears, turn: (state: AppStateStatus) => hears.forEach((hear) => hear(state)) };
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe('the starts that a film did not live through', () => {
  it('counts a start as lost from before the film is there', () => {
    const { kept, films } = disk();

    startsOf(films).begin();

    expect(kept.lost).toBe(1);
  });

  it.each([
    [0, true],
    [1, true],
    [2, false],
  ])('after %i lost starts in a row, says that a film may play: %s', (lost, mayPlay) => {
    expect(startsOf(disk(lost).films).mayPlay).toBe(mayPlay);
  });

  it('forgets the lost ones once a film was taken down and the app went on', () => {
    const { kept, films } = disk(1);
    const { hears } = phone();

    const settle = startsOf(films).begin();
    settle();
    vi.advanceTimersByTime(1999);
    const before = kept.lost;
    vi.advanceTimersByTime(1);

    expect(before).toBe(2);
    expect(kept.lost).toBe(0);
    expect(hears.size).toBe(0);
  });

  it('counts no start that somebody left before its end', () => {
    const { kept, films } = disk();
    const { turn } = phone();
    startsOf(films).begin();

    turn('background');
    const away = kept.lost;
    turn('active');

    expect(away).toBe(0);
    expect(kept.lost).toBe(1);
  });

  it('goes on counting while a second film took the place of the first', () => {
    const { kept, films } = disk();
    phone();
    const starts = startsOf(films);

    const first = starts.begin();
    first();
    const second = starts.begin();
    vi.advanceTimersByTime(5000);
    const between = kept.lost;
    second();
    vi.advanceTimersByTime(2000);

    expect(between).toBe(1);
    expect(kept.lost).toBe(0);
  });

  it('plays nothing where the player itself does not load', () => {
    const broken: KeptStarts = {
      lostStarts: () => {
        throw new Error('dlopen failed');
      },
      setLostStarts: vi.fn(),
    };

    expect(startsOf(broken).mayPlay).toBe(false);
  });
});
