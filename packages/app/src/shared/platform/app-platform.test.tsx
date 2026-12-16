// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { render, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { type AppPlatform, AppPlatformContext, useAppPlatform } from './app-platform';
import { testPlatform } from './app-platform.fixture';

const SHELL: AppPlatform = testPlatform({
  imageUrl: (path) => `https://kroma.test${path}`,
  feedback: () => undefined,
});

function Unmounted() {
  const { TitleLink } = useAppPlatform();
  return <TitleLink type="show" id="shw_1" />;
}

function UnmountedGutters() {
  const { PageGutters } = useAppPlatform();
  return <PageGutters>{() => null}</PageGutters>;
}

function UnmountedPlayer() {
  const { PlayLink, PlayPress } = useAppPlatform();
  return <PlayPress>{() => <PlayLink id={ItemId.parse('itm_1')} />}</PlayPress>;
}

function UnmountedList() {
  const { MyList } = useAppPlatform();
  return <MyList id={ItemId.parse('itm_1')}>{() => null}</MyList>;
}

function UnmountedFront() {
  const { PageInFront } = useAppPlatform();
  return <PageInFront>{() => null}</PageInFront>;
}

function UnmountedDock() {
  const { EdgeDock } = useAppPlatform();
  return <EdgeDock>{null}</EdgeDock>;
}

function inShell({ children }: Readonly<{ children: ReactNode }>) {
  return <AppPlatformContext value={SHELL}>{children}</AppPlatformContext>;
}

describe('the platform a shell hands its screens', () => {
  it('is the one the shell mounted', () => {
    const { result } = renderHook(useAppPlatform, { wrapper: inShell });

    expect(result.current).toBe(SHELL);
  });

  it('refuses an image address outside a shell', () => {
    const { result } = renderHook(useAppPlatform);

    expect(() => result.current.imageUrl('/logo.svg')).toThrow(/AppPlatformContext/);
  });

  it('refuses the client outside a shell', () => {
    const { result } = renderHook(useAppPlatform);

    expect(() => result.current.client).toThrow(/AppPlatformContext/);
  });

  it('has no browser of its own and no touch to answer with outside a shell', () => {
    const { result } = renderHook(useAppPlatform);

    expect(result.current.lan).toBeUndefined();
    expect(result.current.feedback).toBeUndefined();
  });

  it('refuses to open a title outside a shell', () => {
    const { result } = renderHook(useAppPlatform);

    expect(() => result.current.openTitle({ type: 'movie', id: 'itm_1' })).toThrow(
      /AppPlatformContext/,
    );
  });

  it('refuses to draw a link to a title outside a shell', () => {
    expect(() => render(<Unmounted />)).toThrow(/AppPlatformContext/);
  });

  it('refuses the gutters of a page outside a shell', () => {
    expect(() => render(<UnmountedGutters />)).toThrow(/AppPlatformContext/);
  });

  it("refuses the page's own padding outside a shell", () => {
    const { result } = renderHook(useAppPlatform);

    expect(() => result.current.pagePadding).toThrow(/AppPlatformContext/);
  });

  it('refuses to play a film outside a shell', () => {
    expect(() => render(<UnmountedPlayer />)).toThrow(/AppPlatformContext/);
  });

  it("refuses the viewer's list outside a shell", () => {
    expect(() => render(<UnmountedList />)).toThrow(/AppPlatformContext/);
  });

  it('refuses to say whether a page is in front outside a shell', () => {
    expect(() => render(<UnmountedFront />)).toThrow(/AppPlatformContext/);
  });

  it("refuses to pin a control to the screen's edge outside a shell", () => {
    expect(() => render(<UnmountedDock />)).toThrow(/AppPlatformContext/);
  });
});
