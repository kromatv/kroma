// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { createRef, type ReactNode, type Ref } from 'react';
import { Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@gorhom/bottom-sheet', async () => {
  const { useImperativeHandle, useState } = await import('react');
  function BottomSheetModal({
    ref,
    children,
    onChange,
    onDismiss,
  }: Readonly<{
    ref: Ref<{ present(): void; dismiss(): void }>;
    children: ReactNode;
    onChange?: (index: number) => void;
    onDismiss?: () => void;
  }>) {
    const [open, setOpen] = useState(false);
    useImperativeHandle(ref, () => ({
      present: () => {
        setOpen(true);
        onChange?.(0);
      },
      dismiss: () => {
        setOpen(false);
        onDismiss?.();
      },
    }));
    return open ? <div data-sheet="drawer">{children}</div> : null;
  }
  return {
    BottomSheetModal,
    BottomSheetBackdrop: () => null,
    BottomSheetView: ({ children }: Readonly<{ children: ReactNode }>) => children,
    BottomSheetFlatList: () => <div data-list="drawer" />,
    BottomSheetTextInput: () => <input data-field="drawer" />,
  };
});

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const { SheetFlatList, SheetHeader, SheetModal } = await import('./sheet-modal.component');
const { SheetBody } = await import('./sheet');

type Handle = { present(): void; dismiss(then?: () => void): void };

function windowOf(width: number) {
  Object.defineProperty(document.documentElement, 'clientWidth', {
    configurable: true,
    value: width,
  });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

function sheet({ onDismiss = vi.fn(), onPresent = vi.fn() } = {}) {
  const handle = createRef<Handle>();
  render(
    <SheetModal ref={handle} title="Genres" onPresent={onPresent} onDismiss={onDismiss}>
      <SheetHeader>
        <Text>Pick a genre</Text>
      </SheetHeader>
      <SheetBody>
        <SheetFlatList
          data={['Drama', 'Comedy', 'Horror']}
          keyExtractor={(genre) => genre}
          renderItem={({ item }) => <Text>{item}</Text>}
        />
      </SheetBody>
    </SheetModal>,
  );
  return handle;
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document.documentElement, 'clientWidth');
  window.dispatchEvent(new Event('resize'));
});

describe('a sheet on a wide window', () => {
  beforeEach(() => windowOf(1024));

  it('opens as a dialog named by its title, with every row of its list', () => {
    const handle = sheet();

    act(() => handle.current?.present());

    expect(screen.getByRole('dialog', { name: 'Genres' })).toBeTruthy();
    expect(screen.getByText('Pick a genre')).toBeTruthy();
    expect(screen.getAllByText(/Drama|Comedy|Horror/)).toHaveLength(3);
  });

  it('runs what follows a dismiss, and says it was dismissed', () => {
    const onDismiss = vi.fn();
    const handle = sheet({ onDismiss });
    act(() => handle.current?.present());
    const after = vi.fn();

    act(() => handle.current?.dismiss(after));

    expect(onDismiss).toHaveBeenCalledOnce();
    expect(after).toHaveBeenCalledOnce();
  });

  it('runs what follows a dismiss at once when nothing was open', () => {
    const handle = sheet();
    const after = vi.fn();

    act(() => handle.current?.dismiss(after));

    expect(after).toHaveBeenCalledOnce();
  });
});

describe('a sheet on a phone', () => {
  it('rises as a bottom sheet with the sheet-only list', () => {
    windowOf(390);
    const handle = sheet();

    act(() => handle.current?.present());

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('[data-sheet="drawer"] [data-list="drawer"]')).toBeTruthy();
  });

  it('leaves the space above the title to the drawer', () => {
    windowOf(390);
    const handle = sheet();

    act(() => handle.current?.present());
    const title = screen.getByText('Pick a genre');

    expect(title.parentElement && getComputedStyle(title.parentElement).paddingTop).toBe('0px');
  });

  it('says it is shown once the sheet has risen', () => {
    windowOf(390);
    const onPresent = vi.fn();
    const handle = sheet({ onPresent });

    act(() => handle.current?.present());

    expect(onPresent).toHaveBeenCalledOnce();
  });

  it('acts on a dismiss straight away, as the sheet slides off', () => {
    windowOf(390);
    const handle = sheet();
    act(() => handle.current?.present());
    const after = vi.fn();

    act(() => handle.current?.dismiss(after));

    expect(after).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-sheet="drawer"]')).toBeNull();
  });
});
