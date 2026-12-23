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

type FormArgs = Parameters<typeof useGenerationForm>;

const form = (...args: FormArgs) => renderHook(() => useGenerationForm(...args)).result;

const openForm = (...first: FormArgs) =>
  renderHook((args: FormArgs) => useGenerationForm(...args), { initialProps: first });

const generated = (index: number, subId: string): PlayerSub => ({ ...source(index), subId });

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

  it('stays on the source chosen when one before it goes away', () => {
    const { result, rerender } = openForm(TRANSLATE, [source(3), source(8), source(9)]);
    act(() => result.current.source.step(1));

    rerender([TRANSLATE, [source(8), source(9)]]);

    expect(result.current.source.value?.index).toBe(8);
  });

  it('follows a generated source that is numbered again', () => {
    const { result, rerender } = openForm(TRANSLATE, [generated(1000, 'a'), generated(1001, 'b')]);
    act(() => result.current.source.step(1));

    rerender([TRANSLATE, [generated(1000, 'b')]]);

    expect(result.current.request()).toEqual({ mode: 'translate', sourceIndex: 1000 });
    expect(result.current.source.value?.subId).toBe('b');
  });

  it('asks for the first source once the one chosen is gone', () => {
    const { result, rerender } = openForm(TRANSLATE, [source(3), source(8)]);
    act(() => result.current.source.step(1));

    rerender([TRANSLATE, [source(3)]]);

    expect(result.current.request()).toEqual({ mode: 'translate', sourceIndex: 3 });
  });

  it('goes round the sources both ways', () => {
    const { result } = openForm(TRANSLATE, [source(3), source(8)]);

    act(() => result.current.source.step(-1));
    const last = result.current.source.value?.index;
    act(() => {
      result.current.source.step(1);
      result.current.source.step(1);
    });

    expect([last, result.current.source.value?.index]).toEqual([8, 8]);
  });

  it('opens on the transcription once the server says that it is all it does', () => {
    const { result, rerender } = openForm(null, []);

    rerender([TRANSCRIBE, []]);

    expect(result.current.mode).toBe('transcribe');
  });

  it('leaves a mode the server no longer offers', () => {
    const { result, rerender } = openForm(BOTH, []);
    act(() => result.current.setMode('translate'));

    rerender([TRANSCRIBE, []]);

    expect(result.current.mode).toBe('transcribe');
  });
});
