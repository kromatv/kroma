// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PlayerSub } from '#ui/components/organisms/player/types';
import { useGenerationForm } from './generation-form.hook';

afterEach(cleanup);

const source = (index: number): PlayerSub => ({
  index,
  language: 'eng',
  codec: 'subrip',
  url: `/sub/${index}.vtt`,
  selectable: true,
});

const TRANSLATE = { transcribe: false, translate: true };
const TRANSCRIBE = { transcribe: true, translate: false };
const BOTH = { transcribe: true, translate: true };

const form = (...args: Parameters<typeof useGenerationForm>) =>
  renderHook(() => useGenerationForm(...args)).result;

describe('useGenerationForm', () => {
  it('has no request while there is nothing to translate', () => {
    const result = form(TRANSLATE, []);

    expect(result.current.request()).toBeNull();
  });

  it('asks for the source it stands on, by the index of the track', () => {
    const result = form(TRANSLATE, [source(3), source(8)]);

    act(() => result.current.source.step(1));

    expect(result.current.request()).toEqual({ mode: 'translate', sourceIndex: 8 });
  });

  it('turns to the other mode and back where the server does both', () => {
    const result = form(BOTH, []);

    act(() => result.current.turnMode());
    const turned = result.current.mode;
    act(() => result.current.turnMode());

    expect([turned, result.current.mode]).toEqual(['translate', 'transcribe']);
  });

  it.each([
    ['nothing yet', null],
    ['only the translation', TRANSLATE],
    ['only the transcription', TRANSCRIBE],
  ])('does not turn where the server offers %s', (_offer, caps) => {
    const result = form(caps, []);
    const before = result.current.mode;

    act(() => result.current.turnMode());

    expect(result.current.mode).toBe(before);
  });
});
