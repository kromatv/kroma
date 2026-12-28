import type { BottomSheetModalProps } from '@gorhom/bottom-sheet';
import { act, render } from '@testing-library/react';
import { type Ref, useImperativeHandle } from 'react';
import { BackHandler } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SheetModalProps } from './sheet-props';

const drawer = vi.hoisted(() => {
  const drawn: BottomSheetModalProps[] = [];
  return { drawn, dismiss: vi.fn() };
});

vi.mock('@gorhom/bottom-sheet', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@gorhom/bottom-sheet')>()),
  BottomSheetModal: (props: BottomSheetModalProps & { ref: Ref<{ dismiss(): void }> }) => {
    drawer.drawn.push(props);
    useImperativeHandle(props.ref, () => ({ dismiss: drawer.dismiss }));
    return null;
  },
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

function raised(props: Partial<SheetModalProps> = {}) {
  const drawn = drawnWith(props);
  act(() => drawn?.onChange?.(0, 0, 0));
}

beforeEach(() => {
  drawer.drawn.length = 0;
  drawer.dismiss.mockReset();
});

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

describe("Android's Back", () => {
  const remove = vi.fn();
  const pressed = vi.fn<() => unknown>();
  const listened = vi.fn();

  beforeEach(() => {
    remove.mockReset();
    pressed.mockReset();
    listened.mockReset();
    vi.spyOn(BackHandler, 'addEventListener').mockImplementation((name, handler) => {
      listened(name);
      pressed.mockImplementation(() => handler(new Event(name)));
      return { remove };
    });
  });

  it('closes the drawer that is up, and goes no further', () => {
    raised();

    const handled = pressed();

    expect(handled).toBe(true);
    expect(drawer.dismiss).toHaveBeenCalledOnce();
  });

  it('is left to the page while the drawer is down', () => {
    drawnWith();

    expect(listened).not.toHaveBeenCalled();
  });

  it('goes back to the page once the drawer has left', () => {
    const onDismiss = vi.fn();
    raised({ onDismiss });

    act(() => drawer.drawn.at(-1)?.onDismiss?.());

    expect(onDismiss).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
  });
});
