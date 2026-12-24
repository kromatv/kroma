// @vitest-environment jsdom

import type { BottomSheetModalProps } from '@gorhom/bottom-sheet';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SheetModalProps } from './sheet-props';

const drawer = vi.hoisted(() => {
  const drawn: BottomSheetModalProps[] = [];
  return { drawn };
});

vi.mock('@gorhom/bottom-sheet', async () => {
  const { drawerStub } = await import('./drawer.fixture');
  return {
    ...drawerStub,
    BottomSheetModal: (props: BottomSheetModalProps) => {
      drawer.drawn.push(props);
      return null;
    },
  };
});
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const { PhoneSheet } = await import('./phone-sheet.component');

function drawnWith(props: Partial<SheetModalProps> = {}) {
  render(
    <PhoneSheet title="Genres" {...props}>
      {null}
    </PhoneSheet>,
  );
  return drawer.drawn.at(-1);
}

beforeEach(() => {
  drawer.drawn.length = 0;
});
afterEach(cleanup);

describe('a drawer on a phone', () => {
  it('is as tall as what it holds, and leaves the keyboard alone', () => {
    const drawn = drawnWith();

    expect(drawn).toMatchObject({ enableDynamicSizing: true });
    expect(drawn).not.toHaveProperty('snapPoints');
    expect(drawn).not.toHaveProperty('keyboardBehavior');
  });

  it('rests at its share of the screen, whatever it holds', () => {
    expect(drawnWith({ share: '70%' })).toMatchObject({
      snapPoints: ['70%'],
      enableDynamicSizing: false,
    });
  });

  it('makes room for the keyboard, and settles back once it is gone', () => {
    expect(drawnWith({ keyboard: 'extend' })).toMatchObject({
      keyboardBehavior: 'extend',
      keyboardBlurBehavior: 'restore',
      android_keyboardInputMode: 'adjustResize',
    });
  });

  it('says it is shown at its first height, and not as it leaves', () => {
    const onPresent = vi.fn();
    const drawn = drawnWith({ onPresent });

    act(() => drawn?.onChange?.(-1, 0, 0));
    expect(onPresent).not.toHaveBeenCalled();

    act(() => drawn?.onChange?.(0, 0, 0));
    expect(onPresent).toHaveBeenCalledOnce();
  });

  it('rises when nobody asked to be told', () => {
    const drawn = drawnWith();

    expect(() => drawn?.onChange?.(0, 0, 0)).not.toThrow();
  });
});
