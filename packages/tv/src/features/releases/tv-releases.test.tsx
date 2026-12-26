import type { ReleasesView } from '@kromatv/client/releases';
import { fakeClient } from '@kromatv/client/test';
import { createInputTestHost, layout, onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TvClientProvider, TvNavProvider } from '#tv/shared/navigation/router';
import { TvReleases } from '#tv/features/releases/tv-releases.component';

const inputHost = createInputTestHost();

vi.mock('#tv/shared/providers/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#tv/shared/providers/auth')>()),
  useAuth: () => ({ user: { id: 'u1' }, ready: true }),
}));

const POSTPLAY = {
  title: 'When a film ends, another is ready',
  body: 'The player shows the title closest to the one you just watched.',
};
const REQUESTS = {
  title: 'Request the film that is missing',
  body: 'Search the catalogue for a title the library does not have.',
};
const FIX = 'A paused film no longer starts again on its own.';

const VIEW: ReleasesView = {
  current: '0.1.39',
  unseen: null,
  releases: [
    {
      version: '0.1.39',
      date: '2026-09-13',
      action: [],
      highlights: [POSTPLAY],
      fixed: [FIX],
      owner: [],
    },
    {
      version: '0.1.38',
      action: [],
      highlights: [REQUESTS],
      fixed: [],
      owner: ['Requests land in Requests.'],
    },
  ],
};

async function openHistory() {
  const client = fakeClient({ releases: { list: vi.fn().mockResolvedValue(VIEW) } });
  inputHost.render(
    onScreen(
      <TvClientProvider client={client}>
        <TvNavProvider screens={{} as never}>
          <TvReleases />
        </TvNavProvider>
      </TvClientProvider>,
      { remote: true },
    ),
  );
  await screen.findByText(POSTPLAY.body);
  await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('option')[0]));
}

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

const textOf = (name: string) => screen.getByRole('region', { name });

function measureText(name: string, content: number) {
  const scroller = textOf(name).firstElementChild;
  const inner = scroller?.firstElementChild;
  if (!scroller || !inner) {
    throw new Error('the text holds no scroller');
  }
  layout(scroller, { width: 900, height: 800 });
  layout(inner, { width: 900, height: content });
}

async function openFixes(content: number) {
  await openHistory();
  press('ArrowDown');
  measureText('Fixed', content);
}

describe('TvReleases', () => {
  it('opens on the newest release', async () => {
    await openHistory();

    expect(screen.getByText('KROMA 0.1.39')).toBeTruthy();
  });

  it('shows the fixes once their row is picked, and still when its version is picked again', async () => {
    await openHistory();

    fireEvent.click(screen.getByText('Fixed'));
    fireEvent.click(screen.getByText('0.1.39'));

    expect(screen.getByText(FIX)).toBeTruthy();
  });

  it('opens another version on its first row, whichever row was picked before', async () => {
    await openHistory();
    fireEvent.click(screen.getByText('Fixed'));

    fireEvent.click(screen.getByText('0.1.38'));

    expect(screen.getByText(REQUESTS.body)).toBeTruthy();
  });
});

describe('the text of a row longer than the screen', () => {
  it.each(['ArrowRight', 'ArrowDown', 'Enter'])('takes the focus on %s', async (key) => {
    await openFixes(1200);

    press(key);

    expect(document.activeElement).toBe(textOf('Fixed'));
  });

  it('hands the focus back to its row on Left', async () => {
    await openFixes(1200);
    press('ArrowRight');

    press('ArrowLeft');

    expect(document.activeElement).toBe(screen.getByRole('option', { name: 'Fixed' }));
  });
});

describe('the text of a row that fits the screen', () => {
  it.each(['ArrowRight', 'ArrowDown', 'Enter'])(
    'leaves the focus on the row on %s',
    async (key) => {
      await openFixes(600);

      press(key);

      expect(document.activeElement).toBe(screen.getByRole('option', { name: 'Fixed' }));
    },
  );
});
