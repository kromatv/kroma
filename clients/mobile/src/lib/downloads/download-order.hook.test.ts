// @vitest-environment jsdom

import { FlagsProvider } from '@kromatv/core/react';
import { act, renderHook } from '@testing-library/react';
import { createElement, type PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Signed {
  serverUrl?: string;
  user: { id?: string; audioLanguage?: string | null } | null;
}

const session = vi.hoisted((): Signed => ({ user: null }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => session }));

const { useOnlyMyAudio } = await import('./only-my-audio.hook');
const { useDownloadOrder } = await import('./download-order.hook');
const { dub, movie } = await import('./media-item.fixture');
const { hold } = await import('./smaller/held');
const { keepTaken } = await import('./ahead/taken');

const item = movie([dub(0, 'eng'), dub(1, 'fre')]);

beforeEach(() => {
  session.user = { audioLanguage: 'fr' };
});

const flags = { value: { parallelDownloads: true } };
const InLanes = ({ children }: PropsWithChildren) => createElement(FlagsProvider, flags, children);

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

  it('keeps the least audio it can for a smaller download', () => {
    const { result } = renderHook(() => useDownloadOrder());

    expect(result.current(item, 'small')).toEqual({ item, audio: [1], size: 'small' });
  });

  it('keeps to Wi-Fi for a title the phone took by itself for this account only', () => {
    const owner = { serverUrl: 'https://attic', userId: 'u1' };
    keepTaken(localStorage, owner, [item.id]);
    Object.assign(session, { serverUrl: owner.serverUrl, user: { id: 'u1' } });
    const { result, rerender } = renderHook(() => useDownloadOrder());
    const theirs = result.current(item);

    session.user = { id: 'u2' };
    rerender();

    expect(theirs).toEqual({ item, audio: null, wifiOnly: true });
    expect(result.current(item)).toEqual({ item, audio: null });
  });

  it('takes the smaller size of a title held in it on this phone', () => {
    hold(localStorage, { serverUrl: 'https://attic', userId: 'u1', item, made: true });

    const { result } = renderHook(() => useDownloadOrder());

    expect(result.current(item)).toEqual({ item, audio: [1], size: 'small' });
  });

  it('lets several connections carry a title, in either size, once the account has that', () => {
    const { result } = renderHook(() => useDownloadOrder(), { wrapper: InLanes });

    expect(result.current(item)).toEqual({ item, audio: null, lanes: true });
    expect(result.current(item, 'small')).toMatchObject({ size: 'small', lanes: true });
  });
});
