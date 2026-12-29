import { ShowId } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { windowWidth } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EpisodeRow } from '#web/features/catalog/detail/episode-row.component';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const mocks = vi.hoisted(() => ({
  info: vi.fn(),
  artwork: vi.fn(),
  report: vi.fn(),
  user: { id: 'u1', permissions: ['library.manage'] },
}));

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => ({ user: mocks.user }) }));

vi.mock('#web/features/catalog/title-info/title-info-dialog.component', () => ({
  TitleInfoDialog: { call: mocks.info },
}));

vi.mock('#web/features/catalog/artwork/artwork-dialog.component', () => ({
  ArtworkDialog: { call: mocks.artwork },
}));

vi.mock('#web/features/catalog/detail/report-dialog.component', () => ({
  ReportDialog: { call: mocks.report },
}));

afterEach(() => {
  mocks.user.permissions = ['library.manage'];
});

const PILOT = { id: 'e1', kind: 'episode', season: 1, episode: 1, episodeTitle: 'Pilot' } as const;

function rowOf({ showId = 's1', watched = false }: { showId?: string | null; watched?: boolean }) {
  const runtime = createWebTestRuntime({});
  const queries = new QueryClient();
  const invalidate = vi.spyOn(queries, 'invalidateQueries');
  const onPlay = vi.fn();
  const onToggleWatched = vi.fn();
  render(
    <QueryClientProvider client={queries}>
      <WebRuntimeProvider value={runtime}>
        <I18nProvider locale="en">
          <EpisodeRow
            episode={mediaItem({ ...PILOT, showId })}
            progress={null}
            watched={watched}
            onPlay={onPlay}
            onToggleWatched={onToggleWatched}
          />
        </I18nProvider>
      </WebRuntimeProvider>
    </QueryClientProvider>,
  );
  return { runtime, invalidate, onPlay, onToggleWatched };
}

function pick(name: string) {
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
  fireEvent.click(screen.getByRole('menuitem', { name }));
}

describe("the buttons of an episode's row", () => {
  it('opens the episode to editing and reloads its show once closed', async () => {
    mocks.info.mockResolvedValue(undefined);
    const { runtime, invalidate } = rowOf({});

    pick('Edit info');

    expect(mocks.info).toHaveBeenCalledWith({
      kind: 'episode',
      id: 'e1',
      title: 'S01E01 · Pilot',
    });
    const show = runtime.queries.catalogQueries.show(ShowId.parse('s1'));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: show.queryKey }));
  });

  it('opens the thumbnail of the episode and reloads its show once closed', async () => {
    mocks.artwork.mockResolvedValue(undefined);
    const { runtime, invalidate } = rowOf({});

    pick('Edit thumbnail');

    expect(mocks.artwork).toHaveBeenCalledWith({
      kind: 'item',
      id: 'e1',
      title: 'S01E01 · Pilot',
      roles: ['still'],
    });
    const show = runtime.queries.catalogQueries.show(ShowId.parse('s1'));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: show.queryKey }));
  });

  it('reloads nothing for an episode that belongs to no show', async () => {
    mocks.info.mockResolvedValue(undefined);
    const { invalidate } = rowOf({ showId: null });

    pick('Edit info');

    await waitFor(() => expect(mocks.info).toHaveBeenCalled());
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('keeps editing from a person who cannot manage the library', () => {
    mocks.user.permissions = [];
    rowOf({});

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));

    expect(screen.queryByRole('menuitem', { name: 'Edit info' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Edit thumbnail' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Report a problem' })).toBeTruthy();
  });

  it('reports a problem with the episode, named by its place in the show', () => {
    rowOf({});

    pick('Report a problem');

    expect(mocks.report).toHaveBeenCalledWith({
      subjectKind: 'episode',
      subjectId: 'e1',
      subjectTitle: 'S01E01 · Pilot',
    });
  });

  it('marks the episode watched from the menu without playing it', () => {
    const { onPlay, onToggleWatched } = rowOf({});

    pick('Mark as watched');

    expect(onToggleWatched).toHaveBeenCalledOnce();
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('marks it unwatched with the button beside the menu, on a window with the room for it', () => {
    windowWidth(1280);
    const { onPlay, onToggleWatched } = rowOf({ watched: true });

    fireEvent.click(screen.getByRole('button', { name: 'Mark as unwatched' }));

    expect(onToggleWatched).toHaveBeenCalledOnce();
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('leaves that button out of a narrow window, where the menu holds it', () => {
    windowWidth(390);
    rowOf({ watched: true });

    expect(screen.queryByRole('button', { name: 'Mark as unwatched' })).toBeNull();
    expect(screen.getByRole('button', { name: 'More actions' })).toBeTruthy();
  });
});
