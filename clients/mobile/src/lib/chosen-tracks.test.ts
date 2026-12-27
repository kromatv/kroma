import { mediaItem } from '@kromatv/client/test';
import { LANG_OFF } from '@kromatv/core';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import {
  CHOSEN_TRACKS,
  chooseTracks,
  chosenTracks,
  markOf,
  openingAudio,
  openingSubtitle,
} from './chosen-tracks';
import { episode } from './offline/catalogue.fixture';

const HEAT = mediaItem('heat');
const DARK_1 = episode('dark', 1, 1);
const DARK_2 = episode('dark', 1, 2);

const VFF = { index: 0, language: 'fre', title: 'VFF AC3' };
const VFQ = { index: 1, language: 'fre', title: 'VFQ AC3' };
const ENGLISH = { index: 2, language: 'eng', title: null };
const DUBS = [VFF, VFQ, ENGLISH];

const FRENCH = { index: 0, language: 'fr', url: 'a', title: null };
const FRENCH_FORCED = { index: 1, language: 'fr', url: 'b', title: 'Forced', forced: true };
const FRENCH_SDH = { index: 2, language: 'fr', url: 'c', title: 'SDH' };
const GENERATED = { index: 1000, language: 'fr', url: 'd', generated: true };
const SUBTITLES = [FRENCH, FRENCH_FORCED, FRENCH_SDH, GENERATED];

const audioIn = (item: typeof HEAT, index: number) => markOf(item, DUBS, index);
const subtitleIn = (item: typeof HEAT, index: number) => markOf(item, SUBTITLES, index);

describe('the tracks picked in a title', () => {
  it('are kept side by side, each until another is picked', () => {
    const queryClient = new QueryClient();

    chooseTracks(queryClient, HEAT, { audio: audioIn(HEAT, 1) });
    chooseTracks(queryClient, HEAT, { subtitle: subtitleIn(HEAT, 2) });
    chooseTracks(queryClient, HEAT, { subtitle: LANG_OFF });

    expect(chosenTracks(queryClient, HEAT)).toEqual({
      audio: { ...VFQ, itemId: 'heat', forced: false, generated: false },
      subtitle: 'off',
    });
  });

  it('are those of every episode of the series, and of no other title', () => {
    const queryClient = new QueryClient();

    chooseTracks(queryClient, DARK_1, { subtitle: LANG_OFF });

    expect(chosenTracks(queryClient, DARK_2)).toEqual({ subtitle: 'off' });
    expect(chosenTracks(queryClient, HEAT)).toEqual({});
  });

  it('are none where the phone kept something else', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData([...CHOSEN_TRACKS, 'heat'], { audio: 'fr' });

    expect(chosenTracks(queryClient, HEAT)).toEqual({});
  });

  it('say nothing of a track that is not there', () => {
    expect(audioIn(HEAT, 9)).toBeUndefined();
  });

  it('name no language for a track the file names none for', () => {
    expect(markOf(HEAT, [{ index: 0 }], 0)?.language).toBeNull();
  });
});

describe('the audio track a title opens on', () => {
  it.each([
    { what: 'the one picked in it', item: HEAT, chosen: audioIn(HEAT, 1), opens: 1 },
    { what: 'the same one of another episode', item: DARK_2, chosen: audioIn(DARK_1, 1), opens: 1 },
    { what: 'the language of the account', item: HEAT, chosen: undefined, opens: 2 },
  ])('is $what', ({ item, chosen, opens }) => {
    expect(openingAudio(DUBS, { item, chosen, language: 'en' })).toBe(opens);
  });

  it('is the same dub under another name', () => {
    const chosen = audioIn(DARK_1, 1);
    const tracks = [
      { index: 0, language: 'fre', title: 'True French DTS' },
      { index: 1, language: 'fre', title: 'Québec DTS' },
    ];

    expect(openingAudio(tracks, { item: DARK_2, chosen, language: 'en' })).toBe(1);
  });

  it('is the language of the account where the one picked is missing', () => {
    const chosen = audioIn(DARK_1, 0);

    expect(openingAudio([ENGLISH], { item: DARK_2, chosen, language: 'en' })).toBe(2);
  });

  it('is left to the file when nothing says which', () => {
    expect(openingAudio(DUBS, { item: HEAT, chosen: undefined, language: null })).toBeNull();
  });

  it('is told apart by its place among tracks of the same name', () => {
    const twins = [ENGLISH, { ...ENGLISH, index: 3 }];
    const chosen = markOf(HEAT, twins, 3);

    expect(openingAudio(twins, { item: HEAT, chosen, language: 'en' })).toBe(3);
    expect(openingAudio(twins, { item: DARK_1, chosen, language: 'en' })).toBe(2);
  });
});

describe('the subtitle a title opens on', () => {
  it.each([
    { what: 'the one picked in it', item: HEAT, chosen: subtitleIn(HEAT, 2), opens: 2 },
    { what: 'the forced one picked before', item: DARK_2, chosen: subtitleIn(DARK_1, 1), opens: 1 },
    {
      what: 'the generated one picked before',
      item: DARK_2,
      chosen: subtitleIn(DARK_1, 1000),
      opens: 1000,
    },
    { what: 'none once turned off', item: HEAT, chosen: LANG_OFF, opens: null },
    { what: 'the language of the account', item: HEAT, chosen: undefined, opens: 0 },
  ] as const)('is $what', ({ item, chosen, opens }) => {
    expect(openingSubtitle(SUBTITLES, { item, chosen, language: 'fr' })).toBe(opens);
  });

  it('is another of the same language where the one picked is missing', () => {
    const chosen = subtitleIn(DARK_1, 2);

    expect(openingSubtitle([FRENCH_FORCED, FRENCH], { item: DARK_2, chosen, language: 'en' })).toBe(
      0,
    );
  });

  it('is the language of the account where none is like it', () => {
    const chosen = subtitleIn(DARK_1, 1000);

    expect(openingSubtitle([FRENCH], { item: DARK_2, chosen, language: 'fr' })).toBe(0);
    expect(openingSubtitle([FRENCH], { item: DARK_2, chosen, language: 'off' })).toBeNull();
  });
});
