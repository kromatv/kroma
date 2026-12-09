// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Signed {
  user: { audioLanguage?: string | null } | null;
}

const session = vi.hoisted((): Signed => ({ user: null }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => session }));

const { useOnlyMyAudio } = await import('./only-my-audio.hook');
const { useDownloadOrder } = await import('./download-order.hook');
const { dub, movie } = await import('./media-item.fixture');

const item = movie([dub(0, 'eng'), dub(1, 'fre')]);

beforeEach(() => {
  session.user = { audioLanguage: 'fr' };
});

describe('useDownloadOrder', () => {
  it('keeps every track while the viewer has not asked for less', () => {
    const { result } = renderHook(() => useDownloadOrder());

    expect(result.current(item)).toEqual({ item, audio: null });
  });

  it('keeps only the profile language once the viewer asked for that', () => {
    const setting = renderHook(() => useOnlyMyAudio());
    act(() => setting.result.current.change(true));

    const { result } = renderHook(() => useDownloadOrder());

    expect(result.current(item)).toEqual({ item, audio: [1] });
  });

  it('keeps every track for a profile with no audio language', () => {
    const setting = renderHook(() => useOnlyMyAudio());
    act(() => setting.result.current.change(true));
    session.user = null;

    const { result } = renderHook(() => useDownloadOrder());

    expect(result.current(item)).toEqual({ item, audio: null });
  });
});
