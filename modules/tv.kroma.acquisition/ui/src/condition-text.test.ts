// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useConditionText } from './condition-text.hook';
import type { Condition } from './rules-schemas';

const t = (key: string, params?: object) => (params ? `${key} ${JSON.stringify(params)}` : key);

vi.mock('@kromatv/module-sdk', () => {
  return { useT: () => t };
});

function read(condition: Record<string, unknown>) {
  const { result } = renderHook(() => useConditionText());
  return result.current({ negate: false, required: true, ...condition } as Condition);
}

const size = (minGb: number | null, maxGb: number | null) =>
  read({ type: 'size', minGb, maxGb }).replaceAll('\\"', '"');

describe('a condition text', () => {
  it('shows a pattern, or any when it is empty', () => {
    expect(read({ type: 'releaseGroup', pattern: 'GRP' })).toBe('acq.condition.releaseGroup = GRP');
    expect(read({ type: 'edition', pattern: '' })).toBe('acq.condition.edition = acq.anyValue');
  });

  it('names a language preset, or shows the raw tag', () => {
    expect(read({ type: 'language', value: 'fr-FR' })).toBe('acq.condition.language = acq.langVff');
    expect(read({ type: 'subtitle', value: 'de' })).toBe('acq.condition.subtitle = de');
    expect(read({ type: 'subtitle', value: '' })).toBe('acq.condition.subtitle = acq.anyValue');
  });

  it('writes a fact the way a release name does', () => {
    expect(read({ type: 'resolution', value: 'R1080' })).toBe('acq.condition.resolution = 1080p');
    expect(read({ type: 'source', value: 'WebDl' })).toBe('acq.condition.source = WEB-DL');
    expect(read({ type: 'hdr', value: 'dolbyVision' })).toBe('acq.condition.hdr = Dolby Vision');
    expect(read({ type: 'hdr', value: null })).toBe('acq.condition.hdr = acq.anyHdr');
  });

  it('translates a flag and a release type', () => {
    expect(read({ type: 'indexerFlag', value: 'freeleech' })).toBe(
      'acq.condition.indexerFlag = acq.flag.freeleech',
    );
    expect(read({ type: 'releaseType', value: 'seasonPack' })).toBe(
      'acq.condition.releaseType = acq.releaseType.seasonPack',
    );
  });

  it('joins the codec and the channel floor of an audio track', () => {
    expect(read({ type: 'audio', codec: 'dtsHdMa', minChannels: 6 })).toBe(
      'acq.condition.audio = DTS-HD MA · acq.channelsAtLeast {"count":6}',
    );
    expect(read({ type: 'audio', codec: null, minChannels: null })).toBe(
      'acq.condition.audio = acq.anyValue',
    );
  });

  it('writes a size range with whichever ends are set, in the unit of the language', () => {
    expect(size(1, 5)).toBe(
      'acq.condition.size = acq.rangeBetween {"from":"format.size.gigabytes {"size":1}","to":"format.size.gigabytes {"size":5}"}',
    );
    expect(size(1, null)).toBe(
      'acq.condition.size = acq.rangeFrom {"from":"format.size.gigabytes {"size":1}"}',
    );
    expect(size(null, 5)).toBe(
      'acq.condition.size = acq.rangeTo {"to":"format.size.gigabytes {"size":5}"}',
    );
    expect(size(null, null)).toBe('acq.condition.size = acq.anyValue');
  });

  it('writes a year range', () => {
    expect(read({ type: 'year', min: 1990, max: 1999 })).toContain(
      'acq.rangeBetween {"from":"1990","to":"1999"}',
    );
  });
});
