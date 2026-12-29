import type { ItemId } from '@kromatv/client/media';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  heldFilm,
  showOnTitlePage,
  titleServer,
} from '#web/features/catalog/detail/title-stage.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { FilmScreen } from './film-screen.component';

const Together = () => <p>watch together</p>;
const Ahead = ({ id }: Readonly<{ id: ItemId }>) => <p>{`ahead: ${id}`}</p>;

const names = (role: string) => screen.queryAllByRole(role).map((one) => one.textContent);

beforeEach(() => {
  titleServer();
});

describe('the new page of a film', () => {
  const film = heldFilm({
    tagline: 'It begins.',
    overview: 'A young man travels to a desert.',
    cast: [{ name: 'Zendaya', character: 'Chani', profileUrl: '/zendaya.jpg' }],
    studios: ['Legendary'],
  });

  it('tells its story, then its people, its file and the films like it', async () => {
    const similar = [mediaItem({ id: 'it2', title: 'Arrival' })];

    await showOnTitlePage(<FilmScreen initial={film} similar={similar} together={Together} />);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Dune');
    expect(screen.getByText('It begins.')).toBeTruthy();
    expect(names('heading')).toEqual(expect.arrayContaining(['Cast and crew', 'Similar titles']));
    expect(screen.getByText('Legendary')).toBeTruthy();
  });

  it('says when it would end, once its length is known', async () => {
    const long = heldFilm({ playable: mediaItem({ durationMs: 7_200_000 }) });
    const unknown = heldFilm({ playable: mediaItem({ durationMs: null }) });

    await showOnTitlePage(<FilmScreen initial={long} similar={[]} together={Together} />);
    await showOnTitlePage(<FilmScreen initial={unknown} similar={[]} together={Together} />);

    expect(screen.getAllByText(/^Ends at /)).toHaveLength(1);
  });

  it('plays from its opening', async () => {
    const router = await showOnTitlePage(
      <FilmScreen initial={film} similar={[]} together={Together} ahead={Ahead} />,
    );

    await press('Play');

    expect(router.state.location.pathname).toBe('/watch/it1');
  });

  it('gets ready what Play would open', async () => {
    await showOnTitlePage(
      <FilmScreen initial={film} similar={[]} together={Together} ahead={Ahead} />,
    );

    expect(screen.getByText('ahead: it1')).toBeTruthy();
  });
});
