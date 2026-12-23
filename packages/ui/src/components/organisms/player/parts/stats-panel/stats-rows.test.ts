import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { statGroups, summaryPairs } from './stats-rows';

const NOTHING_CHARTED = new Set<string>();
const t: Translate = (key: string, _vars?: unknown) => key;

describe('statGroups', () => {
  it('gathers the rows of a block under its title, in the order they were first named', () => {
    const extra = [
      { group: 'Transport', label: 'Stalls', value: '0' },
      { group: 'Client', label: 'State', value: 'ready' },
      { group: 'Transport', label: 'Downloaded', value: '4 GB' },
    ];

    const groups = statGroups({ extra }, NOTHING_CHARTED);

    expect(groups).toEqual([
      { title: 'Transport', rows: [extra[0], extra[2]] },
      { title: 'Client', rows: [extra[1]] },
    ]);
  });

  it('leaves out a row that is empty, charted or in no block', () => {
    const extra = [
      { group: 'Transport', label: 'Stalls', value: '' },
      { group: 'Transport', label: 'Bandwidth', value: '46 Mb/s' },
      { label: 'Title', value: 'Interstellar' },
    ];

    expect(statGroups({ extra }, new Set(['Bandwidth']))).toEqual([]);
  });

  it('has no block for a player that reports no row', () => {
    expect(statGroups({}, NOTHING_CHARTED)).toEqual([]);
  });
});

describe('summaryPairs', () => {
  it('names each field in one order, then the rows that belong to no block', () => {
    const stats = {
      resolution: '3840×2160',
      videoCodec: 'HEVC',
      fps: '24 fps',
      audioFormat: 'EAC3 5.1',
      bitrate: '28 Mb/s',
      buffer: '12 s',
      dropped: '1 / 900',
      extra: [
        { label: 'Title', value: 'Interstellar' },
        { group: 'Client', label: 'State', value: 'ready' },
      ],
    };

    expect(summaryPairs(stats, t, NOTHING_CHARTED)).toEqual([
      'stats.resolution 3840×2160',
      'stats.video HEVC · 24 fps',
      'stats.audio EAC3 5.1',
      'stats.avgBitrate 28 Mb/s',
      'stats.buffer 12 s',
      'stats.droppedFrames 1 / 900',
      'Title Interstellar',
    ]);
  });

  it('leaves out what is empty and what is drawn as a chart', () => {
    const stats = { fps: '24 fps', buffer: '12 s', extra: [{ label: 'Title', value: '' }] };

    const pairs = summaryPairs(stats, t, new Set(['stats.buffer']));

    expect(pairs).toEqual(['stats.video 24 fps']);
  });

  it('says nothing for a player that reports nothing', () => {
    expect(summaryPairs({}, t, NOTHING_CHARTED)).toEqual([]);
  });
});
