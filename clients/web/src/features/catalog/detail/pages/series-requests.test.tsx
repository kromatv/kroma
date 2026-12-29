import { act, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  heldSeason,
  heldShow,
  showOnTitlePage,
  TAKEN_REQUEST,
  titleServer,
  wantedSeason,
} from '#web/features/catalog/detail/title-stage.fixture';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { SeriesScreen } from './series-screen.component';
import { watchSights } from './sights.fixture';

const toast = vi.hoisted(() => vi.fn());

vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  toast,
}));

const MAY_ASK = { canRequest: true };

const Together = () => <p>watch together</p>;

const open = (seasons: TitleSeason[], viewer: Partial<TitleView> = MAY_ASK) =>
  showOnTitlePage(
    <SeriesScreen initial={heldShow({ ...viewer, seasons })} similar={[]} together={Together} />,
  );

const asks = () =>
  screen.queryAllByRole('button', { name: /^Request/ }).map((button) => button.textContent);

const openMenu = () => {
  const [ofTheTitle] = screen.getAllByRole('button', { name: 'More actions' });
  return act(async () => ofTheTitle?.click());
};

beforeEach(() => {
  toast.mockReset();
  titleServer();
  watchSights();
});

describe('the seasons a series lacks', () => {
  const partly = heldSeason(1, { episodeCount: 6, available: false });

  it('are asked for by one button that says what is missing', async () => {
    const asked = titleServer({ 'POST /requests': TAKEN_REQUEST });
    await open([partly]);

    await press('Request 5 missing episodes');

    expect(asked.at(-1)?.body).toMatchObject({ seasons: [1] });
    expect(screen.queryByRole('button', { name: 'Request 5 missing episodes' })).toBeNull();
  });

  it('are counted in words, and those announced say so', async () => {
    await open([partly, wantedSeason(2, { episodeCount: 0 })]);

    expect(screen.getAllByText('1 of 6 episodes')).toHaveLength(2);
    expect(screen.getAllByText('Not out yet')).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Request season 2' })).toBeTruthy();
  });

  it('are all asked for from the menu of the title', async () => {
    const asked = titleServer({ 'POST /requests': TAKEN_REQUEST });
    await open([partly, wantedSeason(2)]);

    await openMenu();
    await press('Request every season', 'menuitem');

    expect(asked.at(-1)?.body).toMatchObject({ seasons: null });
  });

  it('are not all asked for at once when only one lacks something', async () => {
    await open([partly, heldSeason(2)]);

    await openMenu();

    expect(screen.queryByRole('menuitem', { name: 'Request every season' })).toBeNull();
    expect(screen.getAllByRole('menuitem')).not.toHaveLength(0);
  });

  it('are not offered for a season that is whole', async () => {
    await open([heldSeason(1)]);

    expect(asks()).toEqual([]);
  });

  it('are not offered to a viewer who may not ask', async () => {
    await open([partly], { canRequest: false });

    expect(asks()).toEqual([]);
  });

  it('say why when the server refuses', async () => {
    titleServer({
      'POST /requests': Response.json({ error: 'Too many requests' }, { status: 429 }),
    });
    await open([partly]);

    await press('Request 5 missing episodes');

    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ icon: 'alert-triangle' }));
  });
});
