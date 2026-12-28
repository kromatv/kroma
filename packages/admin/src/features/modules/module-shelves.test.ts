import { describe, expect, it } from 'vitest';
import { featuredIn, foundIn, shelvesOf } from '#admin/features/modules/module-shelves';
import { catalogOf, catalogRow } from '#admin/features/modules/module-store.fixture';

const idsOf = (modules: readonly { id: string }[]) => modules.map(({ id }) => id);

const TRAILERS = catalogRow('tv.kroma.trailers', {
  name: 'Trailers',
  category: 'playback',
  translations: { fr: { name: 'Bandes-annonces', tagline: 'Un aperçu du film.' } },
});
const LIGHTS = catalogRow('tv.kroma.lights', { name: 'Lights', category: 'playback' });

describe('shelvesOf', () => {
  it('stands each module on the shelf of its category, by the name the reader sees', () => {
    const vpn = catalogRow('tv.kroma.vpn', { name: 'VPN', category: 'network' });

    const shelves = shelvesOf([vpn, LIGHTS, TRAILERS], 'fr');

    expect(shelves.map(({ shelf, modules }) => [shelf, idsOf(modules)])).toEqual([
      ['playback', ['tv.kroma.trailers', 'tv.kroma.lights']],
      ['network', ['tv.kroma.vpn']],
    ]);
  });

  it('stands a module that names no category on the last shelf', () => {
    const shelves = shelvesOf([catalogRow('tv.x.notes'), LIGHTS], 'en');

    expect(shelves.map(({ shelf }) => shelf)).toEqual(['playback', 'other']);
  });

  it('puts a module that only serves others after the rest', () => {
    const library = catalogRow('tv.kroma.base', { name: 'Base', library: true });

    const [shelf] = shelvesOf([library, catalogRow('tv.x.notes', { name: 'Notes' })], 'en');

    expect(idsOf(shelf?.modules ?? [])).toEqual(['tv.x.notes', 'tv.kroma.base']);
  });
});

const official = (id: string, row: Record<string, unknown> = {}) =>
  catalogRow(id, { official: true, ...row });
const offering = (
  modules: ReturnType<typeof catalogRow>[],
  setup: ReturnType<typeof catalogRow>[] = [],
) => ({ ...catalogOf(modules), setup: setup.map(({ id }) => id) });

describe('featuredIn', () => {
  it('shows what the registry suggests and this server lacks, in its order', () => {
    const [a, b, c] = [official('tv.a'), official('tv.b'), official('tv.c')];

    const featured = featuredIn(offering([a, b, c], [c, official('tv.gone'), a]));

    expect(idsOf(featured)).toEqual(['tv.c', 'tv.a', 'tv.b']);
  });

  it('shows three at most', () => {
    const modules = ['tv.a', 'tv.b', 'tv.c', 'tv.d'].map((id) => official(id));

    expect(featuredIn(offering(modules))).toHaveLength(3);
  });

  it('shows a suggested one the server holds after those it lacks', () => {
    const held = official('tv.a', { installedVersion: '1.0.0' });

    const featured = featuredIn(offering([held, official('tv.b')], [held]));

    expect(idsOf(featured)).toEqual(['tv.b', 'tv.a']);
  });

  it('leaves out what this server cannot run, what serves others and what a stranger made', () => {
    const modules = [
      official('tv.a', { compatible: false }),
      official('tv.b', { library: true }),
      catalogRow('tv.x.c'),
    ];

    expect(featuredIn(offering(modules, modules.slice(0, 2)))).toEqual([]);
  });
});

describe('foundIn', () => {
  const modules = [TRAILERS, LIGHTS, catalogRow('tv.x.notes', { name: 'Notes', author: 'Ada' })];

  it.each([
    ['a word of its name', 'light', 'tv.kroma.lights'],
    ["a word in the reader's language, with no accent", 'apercu', 'tv.kroma.trailers'],
    ['its English name in any language', 'TRAILERS', 'tv.kroma.trailers'],
    ['who made it', 'ada', 'tv.x.notes'],
    ['its id', 'tv.x.', 'tv.x.notes'],
  ])('finds a module by %s', (_, query, id) => {
    expect(idsOf(foundIn(modules, query, 'fr'))).toEqual([id]);
  });

  it('keeps them all while nothing is asked', () => {
    expect(foundIn(modules, '  ', 'fr')).toBe(modules);
  });
});
