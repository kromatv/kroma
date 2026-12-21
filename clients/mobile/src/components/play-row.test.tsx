// @vitest-environment jsdom

import type { MediaItem } from '@kromatv/client/media';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';

const page = vi.hoisted(() => ({ reachable: true, status: 'signedIn' }));

vi.mock('#mobile/lib/offline/offline', () => ({ useServerReachable: () => page.reachable }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ status: page.status }) }));
vi.mock('@kromatv/app', () => ({
  WatchTogether: ({ title }: { title: string }) => <span>together on {title}</span>,
}));

const { PlayRow } = await import('#mobile/components/play-row.component');

const LISTED = movie([]);

function drawn(item: MediaItem | undefined) {
  render(
    <PlayRow item={item} title="Dune">
      <span>play</span>
    </PlayRow>,
  );
}

beforeEach(() => {
  Object.assign(page, { reachable: true, status: 'signedIn' });
});

afterEach(cleanup);

describe("a title page's Play", () => {
  it('offers to watch the title together beside Play', () => {
    drawn(LISTED);

    expect(screen.getByText('play')).toBeTruthy();
    expect(screen.getByText('together on Dune')).toBeTruthy();
  });

  it.each([
    ['the title is not listed by the server', {}, undefined],
    ['the server is out of reach', { reachable: false }, LISTED],
    ['nobody is signed in', { status: 'signedOut' }, LISTED],
  ])('offers Play alone while %s', (_while, state, item) => {
    Object.assign(page, state);

    drawn(item);

    expect(screen.getByText('play')).toBeTruthy();
    expect(screen.queryByText('together on Dune')).toBeNull();
  });
});
