import { MediaItem } from '@kromatv/client/media';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { dub, episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import {
  back,
  chosen,
  engine,
  FILM,
  open,
  press,
  room,
  rows,
  subs,
  trail,
} from './track-sheet.fixture';

beforeEach(() => {
  trail.length = 0;
  room.live = false;
});

describe('every page of the sheet', () => {
  it.each(['menu', 'quality', 'audio', 'audioFilter', 'subtitles', 'appearance', 'speed'] as const)(
    'has a close button: %s',
    (initialView) => {
      open({ initialView });

      fireEvent.click(screen.getByRole('button', { name: 'common.close' }));

      expect(trail).toEqual(['close']);
    },
  );
});

describe('the menu of the sheet', () => {
  it('says how the title plays now', () => {
    open();

    expect(rows()).toEqual([
      'player.qualityplayer.qualityAuto',
      'player.audioTrackslang.fr · 2.0 · AAC',
      'player.audioFiltersplayer.audioFilterOff',
      'player.subtitlesFrench',
      'player.subAppearanceM',
      'player.speedplayer.normalSpeed',
      'player.stats',
      'report.action',
    ]);
  });

  it('leaves out the audio tracks of a title with one', () => {
    open({ item: MediaItem.parse({ ...movie([dub(0, 'fr')]), id: 'heat' }) });

    expect(rows()).not.toContain('player.audioTrackslang.fr · 2.0 · AAC');
  });

  it('leaves out the filters of a downloaded title', () => {
    open({ engine: { ...engine, offline: true } });

    expect(rows()).not.toContain('player.audioFiltersplayer.audioFilterOff');
  });

  it('names a speed of its own', () => {
    open({ engine: { ...engine, rate: 1.5 } });

    expect(rows()).toContain('player.speed1.5×');
  });

  it('names no audio track the title does not have', () => {
    open({ engine: { ...engine, audioIndex: 9 } });

    expect(rows()).toContain('player.audioTracks');
  });

  it('leaves the speed to the room while people watch together', () => {
    room.live = true;

    open();

    expect(rows()).toContain('player.stats');
    expect(rows().some((row) => row?.startsWith('player.speed'))).toBe(false);
  });

  it('turns the figures on and stays open', () => {
    open();

    press('player.stats');

    expect(trail).toEqual(['stats']);
  });

  it.each([
    { item: FILM, page: '/report/heat?kind=movie' },
    { item: episodeOf('office'), page: `/report/${episodeOf('office').id}?kind=episode` },
  ])('closes, then goes to $page', ({ item, page }) => {
    open({ item });

    press('report.action');

    expect(trail).toEqual(['close', `go to "${page}"`]);
  });
});

describe('the quality of the picture', () => {
  const uhd = MediaItem.parse({
    ...FILM,
    video: { codec: 'hevc', width: 3840, height: 2160, hdr: false, bitDepth: 10 },
  });

  it('offers the smaller pictures the server can make, and closes on the one picked', () => {
    open({ initialView: 'quality', item: uhd, engine: { ...engine, quality: '1080p' } });
    const offered = rows();

    press('720p');

    expect(offered.slice(1)).toEqual([
      expect.stringContaining('player.qualityAuto'),
      '1080p',
      '720p',
    ]);
    expect(chosen()).toEqual(['1080p']);
    expect(trail).toEqual(['quality "720p"', 'close']);
  });

  it('has only its own once the film is on the phone', () => {
    open({ initialView: 'quality', item: uhd, engine: { ...engine, offline: true } });

    expect(rows().slice(1)).toEqual([expect.stringContaining('player.qualityAuto')]);
  });
});

describe('a view of the sheet', () => {
  it.each([
    { row: 'player.quality', shown: ['player.quality', 'player.qualityAuto'] },
    {
      row: 'player.audioTracks',
      shown: ['player.audioTracks', 'lang.fr · 2.0 · AAC', 'lang.en · 2.0 · AAC'],
    },
    {
      row: 'player.audioFilters',
      shown: [
        'player.audioFilters',
        'player.audioFilterOff',
        'player.audioFilterStandard',
        'player.audioFilterNight',
        'player.audioFilterBoost',
      ],
    },
    {
      row: 'player.subtitles',
      shown: ['player.subtitles', 'player.subtitlesOff', 'French', 'Unknown'],
    },
    {
      row: 'player.speed',
      shown: ['player.speed', '0.75×', 'player.normalSpeed', '1.25×', '1.5×', '2×'],
    },
  ])('opens from $row', ({ row, shown }) => {
    open();

    press(row);

    expect(screen.getAllByText(/./).map(({ textContent }) => textContent)).toEqual(shown);
  });

  it.each([
    { view: 'quality', now: ['player.qualityAuto'] },
    { view: 'audio', now: ['lang.fr · 2.0 · AAC'] },
    { view: 'audioFilter', now: ['player.audioFilterOff'] },
    { view: 'subtitles', now: ['French'] },
    { view: 'speed', now: ['player.normalSpeed'] },
  ] as const)('marks the choice that runs in $view', ({ view, now }) => {
    open({ initialView: view });

    expect(chosen()).toEqual(now);
  });

  it('changes how the subtitles look', () => {
    open();
    press('player.subAppearance');

    press('XL');

    expect(trail).toEqual(['appearance {"size":"xl"}']);
  });

  it.each(['quality', 'audio', 'audioFilter', 'subtitles', 'appearance', 'speed'] as const)(
    'goes back to the menu from %s',
    (view) => {
      open({ initialView: view });

      back();

      expect(rows()).toContain('report.action');
      expect(trail).toEqual([]);
    },
  );

  it.each([
    { view: 'quality', title: 'player.quality' },
    { view: 'audio', title: 'player.audioTracks' },
    { view: 'audioFilter', title: 'player.audioFilters' },
    { view: 'subtitles', title: 'player.subtitles' },
    { view: 'appearance', title: 'player.subAppearance' },
    { view: 'speed', title: 'player.speed' },
  ] as const)('goes back to the menu from the title of $view', ({ view, title }) => {
    open({ initialView: view });

    press(title);

    expect(rows()).toContain('report.action');
  });

  it('closes when Back is pressed on the menu', () => {
    open();

    back();

    expect(trail).toEqual(['close']);
  });
});

describe('a choice in the sheet', () => {
  it.each([
    { view: 'quality', row: 'player.qualityAuto', does: ['quality "auto"', 'close'] },
    {
      view: 'audio',
      row: 'lang.en · 2.0 · AAC',
      does: ['audio 1', 'keep audio "en"', 'close'],
    },
    { view: 'audioFilter', row: 'player.audioFilterNight', does: ['filter "night"', 'close'] },
    {
      view: 'subtitles',
      row: 'player.subtitlesOff',
      does: ['subtitle null', 'keep subtitle "off"', 'close'],
    },
    { view: 'subtitles', row: 'French', does: ['subtitle 2', 'keep subtitle "fr"', 'close'] },
    { view: 'subtitles', row: 'Unknown', does: ['subtitle 5', 'close'] },
    { view: 'speed', row: '1.25×', does: ['rate 1.25', 'close'] },
  ] as const)('is made, kept and closes the sheet: $row', ({ view, row, does }) => {
    open({ initialView: view });

    press(row);

    expect(trail).toEqual(does);
  });

  it('keeps no language the audio track does not name', () => {
    const item = MediaItem.parse({
      ...movie([dub(0, 'fr'), { ...dub(1, 'en'), language: null }]),
      id: 'heat',
    });
    open({ item, initialView: 'audio' });

    fireEvent.click(screen.getAllByRole('button').at(-1) ?? document.body);

    expect(trail).toEqual(['audio 1', 'close']);
  });

  it('is refused for a subtitle that cannot be read', () => {
    open({ initialView: 'subtitles', subs: { ...subs, failed: new Set([5]) } });

    press('Unknown');

    expect(trail).toEqual([]);
    expect(rows()).toContain('Unknownerror.subtitleUnavailable');
  });

  it('says a subtitle is being prepared', () => {
    open({ initialView: 'subtitles', subs: { ...subs, loading: true } });

    expect(rows()).toContain('Frenchplayer.subPreparing');
  });

  it('marks no subtitles while they are off', () => {
    open({ initialView: 'subtitles', subs: { ...subs, active: null } });

    expect(chosen()).toEqual(['player.subtitlesOff']);
  });
});

describe('opening the sheet again', () => {
  it('starts from its first view, not from the last one seen', () => {
    const { change } = open();
    press('player.speed');

    change({ visible: false });
    change({ visible: true });

    expect(rows()).toContain('report.action');
  });

  it('starts from the view it is asked for', () => {
    const { change } = open({ visible: false });

    change({ visible: true, initialView: 'subtitles' });

    expect(chosen()).toEqual(['French']);
  });

  it('keeps the view while anything else changes', () => {
    const { change } = open();
    press('player.speed');

    change({ statsOn: true });

    expect(chosen()).toEqual(['player.normalSpeed']);
  });

  it('draws nothing while it is closed', () => {
    open({ visible: false });

    expect(rows()).toEqual([]);
  });
});
