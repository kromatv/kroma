import { describe, expect, it } from 'vitest';
import type { Call, View } from './playground';
import { type Source, sourceOf, sourcesOf } from './scenes';

const VIEWS: readonly View[] = ['menu', 'page', 'row', 'settings', 'notice'];

const unmarked = ({ code, marks = [] }: Source) => marks.filter((mark) => !code.includes(mark));

describe('sourcesOf', () => {
  it.each(VIEWS)('marks only lines the code of the %s view really has', (view) => {
    const sources = sourcesOf(view);

    expect(sources.length).toBeGreaterThan(0);
    expect(sources.flatMap(unmarked)).toEqual([]);
  });

  it.each<Call>([
    { method: 'GET', path: '/kept' },
    { method: 'POST', path: '/pick' },
    { method: 'DELETE', path: '/kept/sintel' },
  ])('marks where the page makes a $method call', (last) => {
    const [page] = sourcesOf('page', last);

    expect(page?.marks).toHaveLength(1);
    expect(page && unmarked(page)).toEqual([]);
  });
});

describe('sourceOf', () => {
  it('gives a file whole, or the part that starts at a line', () => {
    expect(sourceOf('locales/fr.json').code).toContain('Ce soir');
    expect(sourceOf('server/src/lib.rs', 'fn jobs').code.split('\n').length).toBeLessThan(
      sourceOf('server/src/lib.rs').code.split('\n').length,
    );
  });
});
