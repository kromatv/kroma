// @vitest-environment jsdom

import type { StoryEntry } from '@kromatv/workbench';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const useFonts = vi.hoisted(() => vi.fn<() => [boolean, Error | null]>());

vi.mock('expo-font', () => ({ useFonts }));
vi.mock('expo-keep-awake', () => ({ useKeepAwake: () => undefined }));
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: Readonly<{ children: ReactNode }>) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('./config.component', () => ({ Kit: () => <p>the workbench</p> }));
vi.mock('./stories', () => ({
  STORIES: [
    { ready: () => ({ id: 'card', args: {}, render: () => <p>a card</p> }) },
    { ready: () => undefined },
  ] satisfies { ready: () => Partial<ReturnType<StoryEntry['ready']>> }[],
}));

import { App } from './app.component';

beforeEach(() => {
  useFonts.mockReturnValue([true, null]);
});

afterEach(cleanup);

describe('the app', () => {
  it('opens the workbench', async () => {
    render(<App />);

    expect(await screen.findByText('the workbench')).toBeDefined();
  });

  it('opens on the fonts of the device when its own cannot be read', async () => {
    useFonts.mockReturnValue([false, new Error('gone')]);

    render(<App />);

    expect(await screen.findByText('the workbench')).toBeDefined();
  });

  it('draws nothing before its fonts are there', async () => {
    useFonts.mockReturnValue([false, null]);

    const { container } = render(<App />);
    await act(async () => {});

    expect(container.textContent).toBe('');
  });

  it('measures the kit when a bench link opened it, and sends the report', async () => {
    const link = 'kroma-kit://bench?to=http://localhost:4100/report';
    vi.spyOn(Linking, 'getInitialURL').mockResolvedValue(link);
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response());
    vi.stubGlobal('fetch', send);

    render(<App />);
    await waitFor(() => expect(send).toHaveBeenCalled());

    const [to, sent] = send.mock.calls[0] ?? [];
    expect(to).toBe('http://localhost:4100/report');
    await expect(new Response(sent?.body).json()).resolves.toMatchObject({
      scenes: [{ id: 'card' }],
      failed: {},
    });
    expect(screen.queryByText('the workbench')).toBeNull();
  });
});
