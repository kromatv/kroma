import type { DiscoverEntry } from '@kromatv/client/discovery';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { NewRequestDialog } from '#admin/features/requests/request-new-dialog.component';
import { discovered, discoverEntry, mediaRequest } from '#admin/shared/titles/requests.fixture';

const inputHost = createInputTestHost();

const KEYBOARD = { entry: { physicalKeyboard: true } };

const ARRIVAL = discoverEntry({ tmdbId: 329865, title: 'Arrival', year: 2016, rating: 7.0 });

const ASKED = discoverEntry({ tmdbId: 693134, title: 'Dune: Part Two', requestId: 'r-9' });

const HELD = discoverEntry({ tmdbId: 438631, title: 'Dune', inLibrary: true, localId: 'm-1' });

const SHOGUN = discoverEntry({ kind: 'show', tmdbId: 126308, title: 'Shogun', year: null });

interface Asking {
  found?: readonly DiscoverEntry[] | Response | (() => Promise<unknown>);
  created?: unknown;
}

function asking({ found = [ARRIVAL], created = mediaRequest({ id: 'r-2' }) }: Asking = {}) {
  const opened: string[] = [];
  const made: string[] = [];
  const answer = Array.isArray(found) ? discovered(found) : found;
  const client = answeringClient({ '/discover/search': answer, 'POST /requests': created });
  inputHost.render(
    <ConsoleStage client={client}>
      <KitProvider config={KEYBOARD}>
        <NewRequestDialog
          open
          onClose={() => undefined}
          onOpenRequest={(id) => opened.push(id)}
          onCreated={() => made.push('created')}
        />
      </KitProvider>
    </ConsoleStage>,
  );
  return { opened, made };
}

async function search(needle: string) {
  fireEvent.change(await screen.findByPlaceholderText('Film or show title...'), {
    target: { value: needle },
  });
}

async function press(name: string) {
  fireEvent.click(await screen.findByRole('button', { name }));
}

describe('asking for a title', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  it('asks for two letters before it searches', async () => {
    asking();

    expect(await screen.findByText('Find a title')).toBeTruthy();
  });

  it('lists what TMDB finds with its year, kind and rating', async () => {
    asking({ found: [ARRIVAL, SHOGUN] });

    await search('ar');

    expect(await screen.findByText('2016 · Movie')).toBeTruthy();
    expect(screen.getByText('7.0')).toBeTruthy();
    expect(screen.getByText('Show')).toBeTruthy();
  });

  it('marks what was already asked for and what the library holds', async () => {
    asking({ found: [ASKED, HELD] });

    await search('du');

    expect(await screen.findByText('Already requested')).toBeTruthy();
    expect(screen.getByText('On disk')).toBeTruthy();
  });

  it('asks for a title and says so', async () => {
    const { made } = asking();
    await search('ar');

    await press('Request');

    expect(await screen.findByText('“Arrival” has been requested.')).toBeTruthy();
    expect(made).toEqual(['created']);
  });

  it('opens the request a title already has', async () => {
    const { opened } = asking({ found: [ASKED] });
    await search('du');

    await press('Open');

    await waitFor(() => expect(opened).toEqual(['r-9']));
  });

  it('says why asking for a title failed', async () => {
    asking({ created: Response.json({ error: 'Quota reached' }, { status: 429 }) });
    await search('ar');

    await press('Request');

    expect(await screen.findByText('Quota reached')).toBeTruthy();
  });

  it('says so when TMDB finds nothing', async () => {
    asking({ found: [] });

    await search('zz');

    expect(await screen.findByText('No title matches.')).toBeTruthy();
  });

  it('forgets what it found, and what is still on its way, once the search is cleared', async () => {
    const answers: ((found: unknown) => void)[] = [];
    const answer = (found: DiscoverEntry) => act(async () => answers.at(-1)?.(discovered([found])));
    asking({ found: () => new Promise((answered) => void answers.push(answered)) });
    await search('ar');
    await waitFor(() => expect(answers).toHaveLength(1));
    await answer(ARRIVAL);
    expect(await screen.findByText('Arrival')).toBeTruthy();
    await search('arr');
    await waitFor(() => expect(answers).toHaveLength(2));

    await search('');
    await answer(SHOGUN);

    expect(await screen.findByText('Find a title')).toBeTruthy();
    expect(screen.queryByText('Shogun')).toBeNull();
  });

  it('says so when the search fails', async () => {
    asking({ found: Response.json({}, { status: 500 }) });

    await search('zz');

    expect(await screen.findByText('Search failed')).toBeTruthy();
  });
});
