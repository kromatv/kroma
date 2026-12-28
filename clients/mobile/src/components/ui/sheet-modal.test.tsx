import { I18nProvider } from '@kromatv/ui';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef, type ReactNode, type Ref } from 'react';
import { Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/i18n', async () => ({ useT: (await import('@kromatv/ui')).useT }));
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

const { SheetFlatList, SheetHeader, SheetModal } = await import('./sheet-modal.component');
const { SheetBody, SheetTitle } = await import('./sheet');

function English({ children }: Readonly<{ children: ReactNode }>) {
  return <I18nProvider locale="en">{children}</I18nProvider>;
}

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

function titled(onDismiss = vi.fn()) {
  const handle = createRef<Handle>();
  render(
    <SheetModal ref={handle} title="Genres" onDismiss={onDismiss}>
      <SheetBody>
        <SheetTitle>Genres</SheetTitle>
      </SheetBody>
    </SheetModal>,
    { wrapper: English },
  );
  act(() => handle.current?.present());
  return onDismiss;
}

describe('the title of a sheet', () => {
  it('has a close button in a dialog, which closes it', () => {
    windowOf(1024);
    const onDismiss = titled();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('has none in a drawer, which slides away', () => {
    windowOf(390);

    titled();

    expect(screen.getByText('Genres')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('has none where nothing around it closes', () => {
    render(<SheetTitle>Genres</SheetTitle>, { wrapper: English });

    expect(screen.queryByRole('button')).toBeNull();
  });
});

afterEach(() => {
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
