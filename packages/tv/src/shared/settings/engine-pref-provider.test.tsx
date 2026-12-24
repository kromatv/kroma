// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import {
  createEnginePref,
  EnginePrefProvider,
  useEnginePref,
} from '#tv/shared/settings/engine-pref';

function deviceStore(engine: string) {
  return { getItem: () => engine, setItem: () => undefined, removeItem: () => undefined };
}

it('is the one its television provides', () => {
  const provided = createEnginePref(deviceStore('mpv'));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <EnginePrefProvider value={provided}>{children}</EnginePrefProvider>
  );

  const { result } = renderHook(() => useEnginePref(), { wrapper });

  expect(result.current).toBe(provided);
});

function Device({ children }: Readonly<{ children: ReactNode }>) {
  return <KitProvider config={{ deviceStore: deviceStore('remux') }}>{children}</KitProvider>;
}

it('reads the device where no television provides one, and stays the same', () => {
  const { result, rerender } = renderHook(() => useEnginePref(), { wrapper: Device });
  const first = result.current;

  rerender();

  expect(result.current).toBe(first);
  expect(first.get()).toBe('remux');
});

it('tells its readers of a new engine only, until they leave', () => {
  const pref = createEnginePref(deviceStore('auto'));
  const reader = vi.fn();
  const leave = pref.subscribe(reader);

  pref.set('auto');
  expect(reader).not.toHaveBeenCalled();
  pref.set('vlc');
  leave();
  pref.set('mpv');

  expect(reader).toHaveBeenCalledOnce();
});
