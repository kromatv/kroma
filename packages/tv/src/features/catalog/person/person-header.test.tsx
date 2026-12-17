// @vitest-environment jsdom

import type { PersonDetail } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { Focusable } from '@kromatv/ui/kit';
import { onScreen, wearsRing } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PersonHeader } from '#tv/features/catalog/person/person-header.component';

afterEach(cleanup);

const SENTENCE = 'Denis Villeneuve is a Canadian filmmaker born in Quebec. ';

function detail(biography: string | null): PersonDetail {
  return {
    tmdbId: 137427,
    name: 'Denis Villeneuve',
    biography,
    tmdbUrl: 'https://www.themoviedb.org/person/137427',
  };
}

function header(person: PersonDetail | null, titleCount: number | null = 2) {
  render(
    <I18nProvider locale="en">
      <PersonHeader
        name="Denis Villeneuve"
        roles={['Director']}
        photo={null}
        titleCount={titleCount}
        detail={person}
      />
    </I18nProvider>,
  );
}

function Page({ person }: Readonly<{ person: PersonDetail | null }>) {
  return (
    <>
      <PersonHeader
        name="Denis Villeneuve"
        roles={['Director']}
        photo={null}
        titleCount={1}
        detail={person}
      />
      <Focusable label="Dune" autoFocus />
    </>
  );
}

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

const lit = (): string[] =>
  ['Read more', 'Dune'].filter((label) => wearsRing(screen.queryByLabelText(label)));

describe('the TV person header', () => {
  it('keeps Read more one Up press above the filmography when the biography lands after it', () => {
    const view = render(onScreen(<Page person={null} />, { remote: true }));
    view.rerender(onScreen(<Page person={detail(SENTENCE.repeat(8))} />, { remote: true }));

    press('ArrowUp');
    const up = lit();
    press('ArrowDown');

    expect(up).toEqual(['Read more']);
    expect(lit()).toEqual(['Dune']);
  });

  it('offers the rest of a biography longer than its first lines hold, and folds it back', () => {
    header(detail(SENTENCE.repeat(8)));

    fireEvent.click(screen.getByText('Read more'));

    expect(screen.getByText('Show less')).toBeTruthy();
  });

  it('offers nothing more for a biography that fits', () => {
    header(detail(SENTENCE.repeat(2)));

    expect(screen.queryByText('Read more')).toBeNull();
  });

  it('names the person and counts their titles before the provider answers', () => {
    header(null);

    expect(screen.getByText('Denis Villeneuve')).toBeTruthy();
    expect(screen.getByText('2 titles')).toBeTruthy();
    expect(screen.queryByText('Read more')).toBeNull();
  });

  it('counts no titles while the library has not answered', () => {
    header(null, null);

    expect(screen.getByText('Denis Villeneuve')).toBeTruthy();
    expect(screen.queryByText(/titles?$/)).toBeNull();
  });

  it('writes no count when the library holds none of their titles', () => {
    header(null, 0);

    expect(screen.getByText('Denis Villeneuve')).toBeTruthy();
    expect(screen.queryByText(/titles?$/)).toBeNull();
  });
});
