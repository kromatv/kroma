import { describe, expect, it } from 'vitest';
import { servedAudioFilter } from './served-filter';

describe('servedAudioFilter', () => {
  it.each([
    ['off', {}],
    ['standard', { filter: 'standard' }],
    ['night', { filter: 'night' }],
    ['boost', { louder: true }],
  ] as const)('asks the server to play %s', (mode, asked) => {
    expect(servedAudioFilter(mode)).toEqual(asked);
  });
});
