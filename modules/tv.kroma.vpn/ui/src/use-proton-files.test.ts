// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useProtonFiles } from './use-proton-files.hook';

const CONFIG = '[Interface]\nPrivateKey = k\n[Peer]\nPublicKey = p\nEndpoint = 192.0.2.4:51820';

const file = (name: string, text = CONFIG) => new File([text], name);

async function dropped(...files: File[]) {
  const { result } = renderHook(() => useProtonFiles());
  await act(() => result.current.take(files));
  return result;
}

describe('the files dropped for Proton', () => {
  it('has nothing to save, and nothing to refuse, before the first drop', () => {
    const { result } = renderHook(() => useProtonFiles());

    expect(result.current).toMatchObject({ files: [], valid: false, refused: false });
  });

  it('keeps every config with its name and its text', async () => {
    const result = await dropped(file('a.conf'), file('b.conf'));

    expect(result.current).toMatchObject({ valid: true, refused: false });
    expect(result.current.files.map((one) => [one.name, one.text])).toEqual([
      ['a.conf', CONFIG],
      ['b.conf', CONFIG],
    ]);
  });

  it('refuses the drop when one of its files is not a config', async () => {
    const result = await dropped(file('a.conf'), file('b.conf', 'hello'));

    expect(result.current).toMatchObject({ valid: false, refused: true });
  });

  it('replaces the last drop with the next one', async () => {
    const result = await dropped(file('a.conf', 'hello'));

    await act(() => result.current.take([file('b.conf')]));

    expect(result.current).toMatchObject({ valid: true, refused: false });
    expect(result.current.files.map((one) => one.name)).toEqual(['b.conf']);
  });

  it('still says so when a file of the same drop was turned away', async () => {
    const { result } = renderHook(() => useProtonFiles());

    await act(async () => {
      const read = result.current.take([file('a.conf')]);
      result.current.refuse();
      await read;
    });

    expect(result.current).toMatchObject({ valid: true, refused: true });
  });

  it('keeps the configs it holds when another file is turned away', async () => {
    const result = await dropped(file('a.conf'));

    act(() => result.current.refuse());

    expect(result.current).toMatchObject({ valid: true, refused: true });
  });
});
