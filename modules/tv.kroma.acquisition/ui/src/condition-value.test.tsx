// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { blankCondition } from './condition-draft';
import { ConditionValue } from './condition-value.component';
import type { Condition, ConditionType } from './rules-schemas';
import { fill, onStage, openSelect, pick } from './stage.fixture';

function edit(type: ConditionType) {
  const changes: Condition[] = [];
  const condition = blankCondition(type);
  onStage(<ConditionValue condition={condition} onChange={(next) => changes.push(next)} />);
  return { condition, changes };
}

describe('the value of a condition', () => {
  it.each(['releaseTitle', 'releaseGroup', 'edition'] as const)('is a pattern for %s', (type) => {
    const { condition, changes } = edit(type);

    fill('acq.conditionPattern', 'VFF');

    expect(changes).toEqual([{ ...condition, pattern: 'VFF' }]);
  });

  it.each(['language', 'subtitle'] as const)('is a language for %s', (type) => {
    const { condition, changes } = edit(type);

    pick(`acq.condition.${type}`, 'acq.langOther');

    expect(changes).toEqual([{ ...condition, value: '' }]);
  });

  it.each([
    ['source', 'Blu-ray', 'BluRay'],
    ['resolution', '2160p', 'R2160'],
    ['videoCodec', 'AV1', 'Av1'],
    ['indexerFlag', 'acq.flag.internal', 'internal'],
    ['releaseType', 'acq.releaseType.multiEpisode', 'multiEpisode'],
    ['hdr', 'Dolby Vision', 'dolbyVision'],
  ] as const)('is one of a list for %s', (type, option, value) => {
    const { condition, changes } = edit(type);

    pick('acq.conditionValue', option);

    expect(changes).toEqual([{ ...condition, value }]);
  });

  it('can be any HDR format', () => {
    edit('hdr');

    expect(openSelect('acq.conditionValue')).toEqual([
      'acq.anyHdr',
      'HDR10',
      'HDR10+',
      'Dolby Vision',
      'HLG',
    ]);
  });

  it('is an audio codec and a number of channels', () => {
    const { condition, changes } = edit('audio');

    pick('acq.conditionAudioCodec', 'TrueHD');
    fill('acq.conditionMinChannels', '8');

    expect(changes).toEqual([
      { ...condition, codec: 'trueHd' },
      { ...condition, minChannels: 8 },
    ]);
  });

  it('is two sizes in gigabytes', () => {
    const { condition, changes } = edit('size');

    fill('acq.conditionMinGb', '2');
    fill('acq.conditionMaxGb', '80');

    expect(changes).toEqual([
      { ...condition, minGb: 2 },
      { ...condition, maxGb: 80 },
    ]);
  });

  it('is two years', () => {
    const { condition, changes } = edit('year');

    fill('acq.conditionMinYear', '1995');
    fill('acq.conditionMaxYear', '2010');

    expect(changes).toEqual([
      { ...condition, min: 1995 },
      { ...condition, max: 2010 },
    ]);
  });
});
