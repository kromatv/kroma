import { i18n } from '@kromatv/core';
import { expect, it } from 'vitest';
import { rightsIn, rightsLine } from './rights';

it('puts the rights in the order KROMA lists them, and leaves out a name it does not know', () => {
  expect(rightsIn(['requests.create', 'fly', 'playback'])).toEqual(['playback', 'requests.create']);
});

it('holds no right when none is named', () => {
  expect(rightsIn([])).toEqual([]);
});

it('says the rights on one line, in the same order', () => {
  const line = rightsLine(['requests.create', 'playback'], i18n.translator('en'));

  expect(line).toBe('Playback · Requests');
});
