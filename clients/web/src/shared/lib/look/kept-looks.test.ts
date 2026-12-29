// @vitest-environment jsdom
import { saveLocalePref } from '@kromatv/client';
import { beforeEach, describe, expect, it } from 'vitest';
import { forgetLooks, lookHere, putLook } from './kept-looks';
import { builtPage, SHEET } from './look-page.fixture';

const HOME = { html: '<p>home</p>', reader: 'ada', sheet: SHEET };

const open = (path: string) => history.replaceState(null, '', path);

let store: ReturnType<typeof builtPage>['store'];

beforeEach(() => {
  open('/');
  store = builtPage().store;
});

describe('the look of a page', () => {
  it('is there again on the next visit of that page alone', async () => {
    open('/movies?sort=title');
    await putLook(HOME);

    const again = await lookHere(SHEET);
    open('/movies');
    const elsewhere = await lookHere(SHEET);

    expect(again).toEqual(HOME);
    expect(elsewhere).toBeNull();
  });

  it.each([
    ['another build', () => lookHere('/assets/kroma-2.css')],
    [
      'a window of another width',
      () => {
        window.innerWidth = 390;
        return lookHere(SHEET);
      },
    ],
    [
      'another language',
      () => {
        saveLocalePref('ja');
        return lookHere(SHEET);
      },
    ],
  ])('is not shown in %s', async (_, visit) => {
    await putLook(HOME);

    expect(await visit()).toBeNull();
  });

  it('is kept for the twelve pages opened last', async () => {
    const visits = Array.from({ length: 14 }, (_, at) => `/movies/${at}`);
    await visits.reduce(async (before, path) => {
      await before;
      open(path);
      await putLook(HOME);
    }, Promise.resolve());

    const paths = await store.paths('kroma-looks');
    expect(paths).toHaveLength(12);
    expect(paths[0]).toBe('/movies/2');
  });

  it('is forgotten with the account', async () => {
    await putLook(HOME);

    await forgetLooks();

    expect(await lookHere(SHEET)).toBeNull();
  });
});
