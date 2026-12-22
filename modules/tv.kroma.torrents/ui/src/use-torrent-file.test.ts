// @vitest-environment jsdom

import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { INSPECTED_EPISODE } from './manual-grab.fixture';
import { settle } from './module-stage.fixture';
import { useTorrentFile } from './use-torrent-file.hook';

const INSPECT = 'POST /downloads/torrent';
const TORRENT_FILE = new File(['d4:info'], 'severance.torrent');

function torrentFile(answers: Answers = {}) {
  const onPicked = vi.fn();
  const host = moduleHost(answers);
  const { result } = renderHook(() => useTorrentFile(onPicked), host);
  return { host, onPicked, result };
}

describe('a torrent file a person hands over', () => {
  it('becomes the release the server reads in it', async () => {
    const { onPicked, result } = torrentFile({ [INSPECT]: INSPECTED_EPISODE });

    act(() => result.current.take(TORRENT_FILE));
    await settle();

    expect(onPicked).toHaveBeenCalledOnce();
    expect(onPicked.mock.calls[0]?.[0]).toMatchObject({ title: 'Severance', kind: 'episode' });
  });

  it('says why the server could not read it', async () => {
    const { onPicked, result } = torrentFile({ [INSPECT]: new Error('not a torrent') });

    act(() => result.current.take(TORRENT_FILE));
    await settle();

    expect(result.current.error).toBe('not a torrent');
    expect(onPicked).not.toHaveBeenCalled();
  });

  it.each([
    ['size', 'manual.fileTooBig {"name":"severance.torrent"}'],
    ['type', 'manual.fileWrongKind {"name":"severance.torrent"}'],
  ] as const)(
    'says it was turned away for its %s, until another one is taken',
    async (reason, why) => {
      const { result } = torrentFile({ [INSPECT]: INSPECTED_EPISODE });

      act(() => result.current.refuse({ file: TORRENT_FILE, reason }));
      const refusal = result.current.refusal;
      act(() => result.current.take(TORRENT_FILE));
      await settle();

      expect(refusal).toBe(why);
      expect(result.current.refusal).toBeNull();
    },
  );

  it('does nothing about no file at all', () => {
    const { host, result } = torrentFile();

    act(() => result.current.take(undefined));
    act(() => result.current.refuse(undefined));

    expect(host.requests).toEqual([]);
    expect(result.current.refusal).toBeNull();
  });
});
