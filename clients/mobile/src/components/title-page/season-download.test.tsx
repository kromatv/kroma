// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { episode } from '#mobile/lib/offline/catalogue.fixture';

const phone = vi.hoisted(() => {
  const states: Record<string, string> = {};
  return { states, start: vi.fn(), cancel: vi.fn() };
});

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({
    stateFor: (id: string) => ({ status: phone.states[id] ?? 'none', progress: 0 }),
    start: phone.start,
    cancel: phone.cancel,
  }),
}));
vi.mock('#mobile/components/progress-ring.component', () => ({ ProgressRing: () => null }));

const { SeasonDownload } = await import('./season-download.component');

const EPISODES = [1, 2, 3].map((number) => episode('s1', 1, number));

function holding(first: string, second: string, third: string) {
  Object.assign(phone.states, { 's1-s1e1': first, 's1-s1e2': second, 's1-s1e3': third });
}

beforeEach(() => {
  holding('none', 'none', 'none');
  phone.start.mockClear();
  phone.cancel.mockClear();
});

describe('the download of a season', () => {
  it('starts every episode on a press', () => {
    render(<SeasonDownload episodes={EPISODES} />);

    fireEvent.click(screen.getByText('offline.downloadSeason'));

    expect(phone.start.mock.calls).toEqual(EPISODES.map((each) => [each]));
  });

  it('counts the episodes done while others transfer, and cancels those on a press', () => {
    holding('done', 'downloading', 'queued');
    render(<SeasonDownload episodes={EPISODES} />);

    fireEvent.click(screen.getByText('1/3'));

    expect(phone.cancel.mock.calls).toEqual([['s1-s1e2'], ['s1-s1e3']]);
  });

  it('says the season is on the phone once every episode is', () => {
    holding('done', 'done', 'done');

    render(<SeasonDownload episodes={EPISODES} />);

    expect(screen.getByText('offline.downloaded')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers the rest again when nothing transfers', () => {
    holding('done', 'paused', 'none');

    render(<SeasonDownload episodes={EPISODES} />);

    expect(screen.getByText('offline.downloadSeason')).toBeTruthy();
  });

  it('is left out for a season with no episode', () => {
    const { container } = render(<SeasonDownload episodes={[]} />);

    expect(container.textContent).toBe('');
  });
});
