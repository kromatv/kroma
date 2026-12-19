// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native-safe-area-context', async () => {
  const { createContext, use } = await import('react');
  const SafeAreaInsetsContext = createContext({ top: 40, right: 0, bottom: 20, left: 0 });
  const SafeAreaFrameContext = createContext({ x: 0, y: 0, width: 1600, height: 1000 });
  return {
    SafeAreaInsetsContext,
    SafeAreaFrameContext,
    useSafeAreaInsets: () => use(SafeAreaInsetsContext),
    useSafeAreaFrame: () => use(SafeAreaFrameContext),
  };
});

const { useSafeAreaFrame, useSafeAreaInsets } = await import('react-native-safe-area-context');
const { WindowZoom } = await import('@kromatv/ui/kit');
const { ZoomedSafeArea } = await import('./zoomed-safe-area.component');

afterEach(cleanup);

function Probe() {
  const { top, bottom } = useSafeAreaInsets();
  const { width } = useSafeAreaFrame();
  return <Text testID="probe">{`${top} ${bottom} ${width}`}</Text>;
}

function inZoom(by: number | undefined, children: ReactNode) {
  return render(<WindowZoom by={by}>{children}</WindowZoom>);
}

describe('ZoomedSafeArea', () => {
  it("hands the screens the system's insets in the app's own points", () => {
    inZoom(
      2,
      <ZoomedSafeArea>
        <Probe />
      </ZoomedSafeArea>,
    );

    expect(screen.getByTestId('probe').textContent).toBe('20 10 800');
  });

  it('passes the insets through when nothing is zoomed', () => {
    inZoom(
      undefined,
      <ZoomedSafeArea>
        <Probe />
      </ZoomedSafeArea>,
    );

    expect(screen.getByTestId('probe').textContent).toBe('40 20 1600');
  });
});
