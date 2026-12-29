import { CrewMember } from '@kromatv/client/media';
import { mediaItem, metadata } from '@kromatv/client/test';
import { createQueryClient } from '@kromatv/client/query';
import { sizedBy, windowWidth } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react';
import { Dimensions } from 'react-native';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppPlatform, TitleMenuProps } from '#app/shared/platform/app-platform';
import { recordingLifts } from '#app/shared/platform/app-platform.fixture';
import { drawInShell } from '../home/home-shell.fixture';
import { AlikeTitles } from './alike-titles.component';
import { CastFaces } from './cast-faces.component';
import { SameHand } from './same-hand.component';
import { FileFacts } from './file-facts.component';
import { TitleStory } from './title-story.component';

const PHONE = 390;
const WIDE = 1440;

const mann = CrewMember.parse({ name: 'Michael Mann', job: 'Director', tmdbId: 638 });

const actor = (name: string, profileUrl: string | null = `/faces/${name}.jpg`) => ({
  name,
  character: `Part of ${name}`,
  profileUrl,
});

const company = (count: number) =>
  Array.from({ length: count }, (_, at) => actor(`Actor ${at + 1}`));

const linked = () => screen.queryAllByRole('link').map((link) => link.getAttribute('href'));

const byMann = (id: string, title: string, director = mann.name) => {
  const crew = [{ name: director, job: 'Director' }];
  return {
    type: 'movie',
    item: mediaItem(id, { title, year: 1995, metadata: metadata({ crew }) }),
  };
};

function drawHand(results: unknown[], shell: Partial<AppPlatform> = {}) {
  const fetch = async () => Response.json({ name: mann.name, results });
  const client = createQueryClient({ baseUrl: 'https://nas.test', fetch });
  drawInShell(
    <QueryClientProvider client={new QueryClient()}>
      <SameHand director={mann} except="heat" />
    </QueryClientProvider>,
    { client, ...shell },
  );
}

beforeAll(() => sizedBy(() => ({ width: WIDE, height: 400 })));

beforeEach(() => {
  windowWidth(PHONE);
});

describe('the story of a title', () => {
  it.each([PHONE, WIDE])('is its tagline, its summary and what follows them at %i px', (width) => {
    windowWidth(width);

    drawInShell(
      <TitleStory tagline="A Los Angeles crime saga" overview="Two men, one city.">
        <p>Crime</p>
      </TitleStory>,
    );

    expect(screen.getByText('A Los Angeles crime saga')).toBeTruthy();
    expect(screen.getAllByText('Two men, one city.')).not.toHaveLength(0);
    expect(screen.getByText('Crime')).toBeTruthy();
  });

  it('is its genres alone under a tagline with no summary', () => {
    drawInShell(
      <TitleStory tagline={'A line too long to stand in the largest type of the page '.repeat(2)}>
        <p>Crime</p>
      </TitleStory>,
    );

    expect(screen.getByText(/^A line too long/)).toBeTruthy();
    expect(screen.getByText('Crime')).toBeTruthy();
  });

  it('is not there for a title nobody wrote about', () => {
    drawInShell(
      <TitleStory>
        <p>Crime</p>
      </TitleStory>,
    );

    expect(screen.queryByText('Crime')).toBeNull();
  });
});

describe('the people of a film', () => {
  it('lead to their own pages, who made it before who plays in it', () => {
    drawInShell(<CastFaces cast={company(3)} crew={[mann]} />);

    const people = screen.getAllByRole('link').map((link) => link.getAttribute('aria-label'));
    expect(people.slice(0, 2)).toEqual(['Michael Mann, Director', 'Actor 1, Part of Actor 1']);
    expect(people).toHaveLength(4);
    expect(linked()).toContain('/person/638');
  });

  it('are eight on a phone until the others are asked for', () => {
    drawInShell(<CastFaces cast={company(12)} crew={[]} />);
    const before = linked();

    fireEvent.click(screen.getByRole('button', { name: 'All 12 people' }));

    expect(before).toHaveLength(8);
    expect(linked()).toHaveLength(12);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('are one under the other for somebody who reads in very large text', () => {
    vi.spyOn(Dimensions, 'get').mockReturnValue({ ...Dimensions.get('window'), fontScale: 2 });

    drawInShell(<CastFaces cast={company(3)} crew={[]} />);

    expect(linked()).toEqual(['/person/Actor 1', '/person/Actor 2', '/person/Actor 3']);
  });

  it('are not there when nobody is credited', () => {
    drawInShell(<CastFaces cast={[]} crew={null} />);

    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('the other films of a director', () => {
  it.each([PHONE, WIDE])(
    'stand by their face, without the film on screen, at %i px',
    async (width) => {
      windowWidth(width);

      drawHand([
        byMann('heat', 'Heat'),
        byMann('ali', 'Ali'),
        byMann('ronin', 'Ronin', 'Somebody'),
      ]);

      expect(await screen.findByRole('link', { name: /Michael Mann/ })).toBeTruthy();
      expect(linked()).toEqual(['/person/638', '/movie/ali']);
    },
  );

  it('are held with the words beside their poster', async () => {
    const lifts: TitleMenuProps['lift'][] = [];

    drawHand([byMann('ali', 'Ali')], recordingLifts(lifts));

    expect(await screen.findByText('Ali')).toBeTruthy();
    expect(new Set(lifts)).toEqual(new Set(['page']));
  });

  it('are three lines at most on a phone', async () => {
    drawHand(['a', 'b', 'c', 'd'].map((id) => byMann(id, id.toUpperCase())));

    await screen.findByRole('link', { name: /Michael Mann/ });

    expect(linked()).toEqual(['/person/638', '/movie/a', '/movie/b', '/movie/c']);
  });
});

describe('what the file of a film offers', () => {
  it('is said in words', () => {
    const video = { codec: 'hevc', width: 3840, height: 2160, hdr: false, bitDepth: 10 };
    const tracks = {
      container: 'mkv',
      durationMs: null,
      relPath: null,
      audio: null,
      audioTracks: [],
      subtitles: [],
    };
    const file = { ...tracks, id: 'fil_heat', size: 24_000_000_000, probed: true, video };

    drawInShell(<FileFacts item={mediaItem('heat', { files: [file], video })} />);

    expect(screen.getByText('Picture')).toBeTruthy();
    expect(screen.getByText('4K')).toBeTruthy();
  });

  it('is left out where the file says nothing, over what follows it', () => {
    drawInShell(
      <FileFacts item={mediaItem('heat')}>
        <p>Imported yesterday</p>
      </FileFacts>,
    );

    expect(screen.getByText('Imported yesterday')).toBeTruthy();
  });

  it('leaves no gap where the file says nothing and nothing follows it', () => {
    const { container } = drawInShell(<FileFacts item={mediaItem('heat')} />);

    expect(container.querySelector('div:not(:has(*))')?.childElementCount).toBe(0);
    expect(container.textContent).toBe('');
  });
});

describe('the titles like a film', () => {
  it('are shown one at a time under their heading', () => {
    const entries = ['ali', 'ronin'].map((id) => ({ type: 'movie', item: mediaItem(id) }) as const);

    drawInShell(<AlikeTitles entries={entries} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Similar titles' })).toBeTruthy();
    expect(linked()).toEqual(['/watch/ali', '/movie/ali']);
  });

  it('turn at a press on the next, and at an arrow', () => {
    const entries = ['ali', 'ronin'].map((id) => ({ type: 'movie', item: mediaItem(id) }) as const);
    drawInShell(<AlikeTitles entries={entries} />);

    fireEvent.click(screen.getByRole('tab', { selected: false }));
    const pressed = linked();
    fireEvent.keyDown(screen.getByRole('tab', { selected: true }), { key: 'ArrowLeft' });

    expect(pressed).toEqual(['/watch/ronin', '/movie/ronin']);
    expect(linked()).toEqual(['/watch/ali', '/movie/ali']);
  });

  it('have nothing to turn to when there is one', () => {
    drawInShell(<AlikeTitles entries={[{ type: 'movie', item: mediaItem('ali') }]} />);

    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('are not there without one', () => {
    drawInShell(<AlikeTitles entries={[]} />);

    expect(screen.queryByRole('heading')).toBeNull();
  });
});
