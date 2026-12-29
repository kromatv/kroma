import { CardSection } from '@kromatv/client/media';
import { FlagsProvider } from '@kromatv/core/react';
import { windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  filmCard,
  serveCatalog,
  showCard,
  showInCatalog,
} from '#web/features/catalog/catalog-stage.fixture';
import type { HomeSection } from '#web/features/catalog/home/entries';
import {
  HomeSections,
  HomeSectionView,
  SectionsSkeleton,
} from '#web/features/catalog/home/home-sections.component';

const DARK = { type: 'show', show: showCard('Dark') } as const;
const DUNE = { type: 'movie', item: filmCard('Dune') } as const;

function section(layout: string, extra: Partial<HomeSection> = {}): HomeSection {
  return CardSection.parse({
    id: layout,
    title: 'A row',
    layout,
    notes: {},
    items: [DARK, DUNE],
    ...extra,
  });
}

beforeEach(() => {
  serveCatalog();
  windowWidth(1440);
});

const tiles = () => screen.queryAllByRole('link').map((tile) => tile.getAttribute('aria-label'));

describe('HomeSectionView', () => {
  it.each([
    ['rail', ['Dark', 'Dune']],
    ['wide', ['Dark', 'Dune']],
    ['ranked', ['Number 1, Dark', 'Number 2, Dune']],
  ])('draws the titles of a %s section under its name', async (layout, drawn) => {
    await showInCatalog(<HomeSectionView section={section(layout)} />);

    expect(screen.getByRole('heading', { name: 'A row' })).toBeTruthy();
    expect(tiles()).toEqual(drawn);
  });

  it('gives only the posters of a rail their quick actions', async () => {
    await showInCatalog(
      <>
        <HomeSectionView section={section('wide')} />
        <HomeSectionView section={section('rail')} />
      </>,
    );

    expect(screen.getAllByRole('toolbar', { name: 'Quick actions', hidden: true })).toHaveLength(2);
  });

  it.each([
    ['spotlight', ['More info']],
    ['collection', ['Dark', 'Dune']],
  ])('gives a %s the whole band', async (layout, drawn) => {
    await showInCatalog(<HomeSectionView section={section(layout)} />);

    expect(screen.getByRole('region', { name: 'A row' })).toBeTruthy();
    expect(tiles()).toEqual(drawn);
  });

  it.each([
    ['the hero, which the page draws above the viewer’s own rows', section('hero')],
    ['a section the server sent empty', section('rail', { items: [] })],
  ])('draws nothing for %s', async (_, sent) => {
    await showInCatalog(<HomeSectionView section={sent} />);

    expect(document.body.textContent).toBe('');
  });

  it('says why a row is there when the server gives a reason', async () => {
    await showInCatalog(
      <HomeSectionView section={section('rail', { reason: 'Because you watched Dune' })} />,
    );

    expect(screen.getByText('Because you watched Dune')).toBeTruthy();
  });
});

describe('HomeSections', () => {
  it('draws every section the server sent but the hero, in its order', async () => {
    serveCatalog({
      'GET /home': [
        section('hero', { title: 'On top' }),
        section('ranked', { title: 'Most watched' }),
        section('rail', { title: 'Just added' }),
        section('wide', { title: 'Soon gone' }),
      ],
    });

    await showInCatalog(<HomeSections />);

    await screen.findByRole('heading', { name: 'Soon gone' });
    const names = screen.getAllByRole('heading').map((name) => name.textContent);
    expect(names).toEqual(['Most watched', 'Just added', 'Soon gone']);
  });
});

describe('a section with a shape of its own', () => {
  beforeEach(() => {
    serveCatalog({ 'GET /home': [section('collection'), section('ranked', { title: 'Top ten' })] });
  });

  it('takes it for an account that has the new layouts, the top ten left as it was', async () => {
    await showInCatalog(
      <FlagsProvider value={{ newLayouts: true }}>
        <HomeSections />
      </FlagsProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'A row', level: 2 })).toBeTruthy();
    expect(screen.queryByText('Featured collection')).toBeNull();
    expect(tiles()).toEqual(expect.arrayContaining(['Number 1, Dark']));
  });

  it('keeps the band it had for everybody else', async () => {
    await showInCatalog(<HomeSections />);

    expect(await screen.findByText('Featured collection')).toBeTruthy();
  });
});

describe('SectionsSkeleton', () => {
  it('holds the room of two rails and says nothing', async () => {
    await showInCatalog(<SectionsSkeleton />);

    expect(document.querySelectorAll('[aria-hidden="true"]')).toHaveLength(14);
    expect(document.body.textContent).toBe('');
  });
});
