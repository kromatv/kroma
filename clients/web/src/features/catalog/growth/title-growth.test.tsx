import { openingFrame } from '@kromatv/app';
import type { MediaItem } from '@kromatv/client/media';
import { Outlet, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { metadataOf } from '#web/features/catalog/catalog-stage.fixture';
import { memoryRouter } from '#web/shared/lib/navigation/memory-router.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { pageHost, PageProviders } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { TitleLink } from '#web/shared/ui/navigation/title-link.component';
import { POSTER, standAt } from './tiles.fixture';
import { TitleGrowth } from './title-growth.component';

const onScreen = (picture: HTMLImageElement | null) => {
  if (picture) {
    standAt(picture, POSTER);
  }
};

const Home = () => (
  <TitleLink type="movie" id="heat">
    <img ref={onScreen} src="/heat.jpg" alt="Heat" />
  </TitleLink>
);
const Film = () => <h1>Heat</h1>;
const Frame = () => (
  <section aria-label="Pages">
    <TitleGrowth />
    <Outlet />
  </section>
);

const lessMotion = (asked: { is: boolean }) =>
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(asked.is);
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const wholeMove = async () => {
  await wait(50);
  await wait(1700);
  await wait(50);
  await wait(400);
};
const growth = async () => {
  await wait(50);
  await wait(450);
  await wait(50);
  await wait(300);
};
const pageOfTitle = () => screen.getByRole('heading', { name: 'Heat' });
const isHidden = (one: Element | null): boolean =>
  one !== null && (getComputedStyle(one).opacity === '0' || isHidden(one.parentElement));
const layer = () => document.querySelector<HTMLElement>('[aria-hidden="true"]');

const pictured = metadataOf({ backdropUrl: '/heat-wide.jpg' });
const heat = (metadata: MediaItem['metadata']) => mediaItem({ id: 'heat', metadata });

async function onTheHome(film = heat(pictured)) {
  const runtime = createWebTestRuntime({});
  runtime.queryClient.setQueryData(runtime.queries.catalogQueries.item(film.id).queryKey, film);
  const pages = { '/': Home, '/movies/$id': Film };
  const router = await memoryRouter(pages, { frame: Frame });
  await act(() => {
    pageHost.render(
      <PageProviders runtime={runtime}>
        <RouterProvider router={router} />
      </PageProviders>,
    );
    return vi.advanceTimersByTimeAsync(50);
  });
  return { router, runtime };
}

async function openTheFilm(film?: MediaItem) {
  const stage = await onTheHome(film);
  fireEvent.click(screen.getByAltText('Heat'));
  await wait(20);
  return stage;
}

beforeEach(() => {
  vi.useFakeTimers();
  lessMotion({ is: false });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', () => new Promise(() => undefined));
});

describe('the picture of a title', () => {
  it('covers the page that is left, then gives way to the page of the title', async () => {
    await openTheFilm();

    const poster = layer()?.querySelector('img[src$="/heat.jpg"]') ?? null;
    expect(poster).toBeTruthy();
    expect(isHidden(poster)).toBe(false);
    await wholeMove();
    expect(layer()).toBeNull();
    expect(pageOfTitle()).toBeTruthy();
  });

  it('is drawn with the first frame, where the tile would be an empty box until it is', async () => {
    await openTheFilm();

    expect(layer()?.querySelector('img[src$="/heat.jpg"]')?.getAttribute('decoding')).toBe('sync');
  });

  it('gives way once the wide picture of the page is there, and not before', async () => {
    await openTheFilm();
    await growth();
    const waiting = layer();

    fireEvent.load(document.querySelector('img[src*="/heat-wide.jpg"]') ?? document.body);
    await wait(50);
    await wait(300);

    expect(waiting).toBeTruthy();
    expect(layer()).toBeNull();
  });

  it('waits for nothing on the page of a title that has no wide picture', async () => {
    await openTheFilm(heat(null));
    await growth();

    expect(layer()).toBeNull();
    expect(pageOfTitle()).toBeTruthy();
  });

  it('waits for a title it knows nothing about yet', async () => {
    await openTheFilm(mediaItem({ id: 'ali' }));
    await growth();

    expect(layer()).toBeTruthy();
  });

  it('fills the place of the wide picture, whole', async () => {
    await onTheHome();
    const [stage = document.body] = screen.getByRole('region', { name: 'Pages' }).children;
    standAt(stage, { left: 260, top: 0, width: 1000, height: 0 });
    const { height } = openingFrame({ pageWidth: 1000, windowHeight: innerHeight });

    fireEvent.click(screen.getByAltText('Heat'));
    await wait(20);

    const poster = layer()?.querySelector<HTMLElement>('img[src$="/heat.jpg"]');
    expect(layer()?.style).toMatchObject({ left: '260px', top: '0px', width: '1000px' });
    expect(poster?.style.height).toBe(`${height}px`);
    expect(Number.parseFloat(poster?.style.width ?? '')).toBeCloseTo((height * 160) / 240);
  });

  it('has the next page wait until it hides this one, and starts no more inside that page', async () => {
    const { router, runtime } = await onTheHome();
    const hold = vi.spyOn(runtime.pageCover, 'hold');

    fireEvent.click(screen.getByAltText('Heat'));
    await wait(20);
    router.history.push('/movies/heat#cast');
    await wait(20);

    expect(hold).toHaveBeenCalledExactlyOnceWith(110);
  });

  it('goes back to its tile with the viewer', async () => {
    const { router } = await openTheFilm();
    await wholeMove();

    router.history.back();
    await wait(20);

    expect(layer()).toBeTruthy();
    await wholeMove();
    expect(layer()).toBeNull();
    expect(screen.getByAltText('Heat')).toBeTruthy();
  });

  it('is nowhere on the way to a title that was opened without its tile', async () => {
    const { router } = await onTheHome();

    router.history.push('/movies/heat');
    await wait(20);

    expect(layer()).toBeNull();
    expect(pageOfTitle()).toBeTruthy();
  });

  it('stays where it is for a viewer who asked for less motion', async () => {
    lessMotion({ is: true });

    await openTheFilm();

    expect(layer()).toBeNull();
    expect(pageOfTitle()).toBeTruthy();
  });
});
