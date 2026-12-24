// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { fireEvent, render, screen } from '@testing-library/react';
import { createContext, use, useState } from 'react';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { describe, expect, it, vi } from 'vitest';
import { type ConsoleLayout, ConsoleLayoutContext } from '#mobile/lib/console-layout';

vi.mock('react-native-safe-area-context', () => {
  const SafeAreaInsetsContext = createContext<EdgeInsets>({
    top: 24,
    right: 8,
    bottom: 20,
    left: 8,
  });
  return { SafeAreaInsetsContext, useSafeAreaInsets: () => use(SafeAreaInsetsContext) };
});
vi.mock('#mobile/components/console-sidebar.component', () => ({
  ConsoleSidebar: ({ serverUrl }: Readonly<{ serverUrl: string }>) => <nav>{serverUrl}</nav>,
}));

const { useSafeAreaInsets } = await import('react-native-safe-area-context');
const { NavBesideContext } = await import('#mobile/lib/layout');
const { ConsoleFrame } = await import('./console-frame.component');

function Page() {
  const insets = useSafeAreaInsets();
  const beside = use(NavBesideContext);
  const [presses, press] = useState(0);
  return (
    <button type="button" onClick={() => press(presses + 1)}>
      {`beside ${beside}, left ${insets.left}, right ${insets.right}, pressed ${presses}`}
    </button>
  );
}

const framed = (layout: ConsoleLayout) => (
  <KitProvider>
    <ConsoleLayoutContext value={layout}>
      <ConsoleFrame serverUrl="https://media.example">
        <Page />
      </ConsoleFrame>
    </ConsoleLayoutContext>
  </KitProvider>
);

describe('ConsoleFrame', () => {
  it('stands the menu beside the page and tells the page the room it takes', () => {
    render(framed('split'));

    expect(screen.getByRole('navigation').textContent).toBe('https://media.example');
    expect(screen.getByRole('button').textContent).toBe('beside 320, left 0, right 8, pressed 0');
  });

  it('gives a phone the page alone, with the whole window', () => {
    render(framed('stack'));

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('button').textContent).toBe('beside 0, left 8, right 8, pressed 0');
  });

  it('keeps the page as it was when the window is made narrower', () => {
    const { rerender } = render(framed('split'));
    fireEvent.click(screen.getByRole('button'));

    rerender(framed('stack'));

    expect(screen.getByRole('button').textContent).toBe('beside 0, left 8, right 8, pressed 1');
  });
});
