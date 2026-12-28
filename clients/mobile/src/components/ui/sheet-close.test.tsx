import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { SheetWayOut, useSpokenClose } = await import('./sheet-close.component');

function spokenIn({ slides, close = vi.fn() }: { slides: boolean; close?: () => void }) {
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <SheetWayOut close={close} slides={slides}>
      {children}
    </SheetWayOut>
  );
  return renderHook(() => useSpokenClose(), { wrapper }).result.current;
}

const chosen = (actionName: string) => ({ nativeEvent: { actionName } });

describe('what a screen reader is told of a sheet that slides away', () => {
  it('can close it from its title', () => {
    const close = vi.fn();
    const title = spokenIn({ slides: true, close });

    title.onAccessibilityAction?.(chosen('close'));

    expect(title.accessibilityActions).toEqual([{ name: 'close', label: 'common.close' }]);
    expect(close).toHaveBeenCalledOnce();
  });

  it('leaves it open on any other action', () => {
    const close = vi.fn();

    spokenIn({ slides: true, close }).onAccessibilityAction?.(chosen('activate'));

    expect(close).not.toHaveBeenCalled();
  });

  it('says nothing more where a close button is drawn', () => {
    expect(spokenIn({ slides: false })).toEqual({});
  });
});
