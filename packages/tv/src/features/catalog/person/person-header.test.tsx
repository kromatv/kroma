import type { PersonDetail } from '@kromatv/client/media';
import { Focusable } from '@kromatv/ui/kit';
import { screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { openCatalog, pick, remote, walk } from '#tv/features/catalog/catalog-stage.fixture';
import { cutText, seenText } from '#tv/features/catalog/long-text.fixture';
import { PersonHeader } from '#tv/features/catalog/person/person-header.component';

const BIOGRAPHY = 'Denis Villeneuve is a Canadian filmmaker born in Quebec.';

const DETAIL: PersonDetail = {
  tmdbId: 137427,
  name: 'Denis Villeneuve',
  biography: BIOGRAPHY,
  tmdbUrl: 'https://www.themoviedb.org/person/137427',
};

interface Page {
  detail?: PersonDetail | null;
  titleCount?: number | null;
}

function open({ detail = null, titleCount = 2 }: Page = {}) {
  const Screen = () => {
    const [known, setKnown] = useState(detail);
    return (
      <>
        <PersonHeader
          name="Denis Villeneuve"
          roles={['Director']}
          photo={null}
          titleCount={titleCount}
          detail={known}
        />
        <Focusable label="Dune" autoFocus onPress={() => setKnown(DETAIL)} />
      </>
    );
  };
  return openCatalog({ screens: { home: Screen } }, (nav) => nav.go('home'));
}

describe('the TV person header', () => {
  it('keeps a cut biography one Up press above the filmography when it lands after it', async () => {
    await open();
    await pick('Dune');
    cutText(BIOGRAPHY);

    const walked = await walk(['ArrowUp', 'ArrowDown']);

    expect(walked).toEqual([expect.stringContaining(BIOGRAPHY), 'Dune']);
  });

  it('opens the whole of a biography it cuts', async () => {
    const { nav } = await open({ detail: DETAIL });
    cutText(BIOGRAPHY);
    await remote('ArrowUp');

    await remote('Enter');

    expect(nav().route).toEqual({
      name: 'reading',
      params: { kicker: 'Biography', title: 'Denis Villeneuve', text: BIOGRAPHY },
    });
  });

  it('offers nothing more for a biography that fits', async () => {
    await open({ detail: DETAIL });

    const walked = await walk(['ArrowUp']);

    expect(seenText(BIOGRAPHY)).toBeTruthy();
    expect(walked).toEqual(['Dune']);
  });

  it('names the person and counts their titles before the provider answers', async () => {
    await open();

    expect(screen.getByText('Denis Villeneuve')).toBeTruthy();
    expect(screen.getByText('2 titles')).toBeTruthy();
  });

  it('counts no titles while the library has not answered', async () => {
    await open({ titleCount: null });

    expect(screen.getByText('Denis Villeneuve')).toBeTruthy();
    expect(screen.queryByText(/titles?$/)).toBeNull();
  });

  it('writes no count when the library holds none of their titles', async () => {
    await open({ titleCount: 0 });

    expect(screen.getByText('Denis Villeneuve')).toBeTruthy();
    expect(screen.queryByText(/titles?$/)).toBeNull();
  });
});
