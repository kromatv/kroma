import { color, KROMA } from '@kromatv/ui/kit';
import { act, render, screen } from '@testing-library/react';
import { createRef, type ReactNode } from 'react';
import { Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spacing } from '#mobile/lib/theme';
import { SheetBody, SheetTitle } from './sheet';
import { SheetFlatList, SheetHeader, SheetModal, SheetTextInput } from './sheet-modal.component';
import type { SheetHandle, SheetModalProps } from './sheet-props';

interface FormSheetProps {
  isOpen: boolean;
  detents: number[] | 'fitToContents';
  nativeContainerStyle: { backgroundColor: string };
  children: ReactNode;
  onWillAppear?(): void;
  onDismiss(): void;
  onNativeDismiss(): void;
}

const iphone = vi.hoisted(() => {
  const sheets: FormSheetProps[] = [];
  return { sheets, hasGlass: false };
});

vi.mock('react-native', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  Platform: { OS: 'ios', select: (of: Record<string, unknown>) => of.ios ?? of.default },
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#ui/lib/platform', () => ({ WEB: false }));
vi.mock('@kromatv/ui/expo-glass', () => ({
  get expoGlass() {
    return iphone.hasGlass ? () => null : undefined;
  },
}));
vi.mock('./phone-sheet.component', () => import('./phone-sheet.component.ios'));
vi.mock('react-native-screens/experimental', () => ({
  FormSheet: (props: FormSheetProps) => {
    iphone.sheets.push(props);
    return <section data-open={props.isOpen}>{props.children}</section>;
  },
}));
vi.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetFlatList: () => <div data-drawn-by="drawer" />,
  BottomSheetTextInput: () => <div data-drawn-by="drawer" />,
  BottomSheetView: () => <div data-drawn-by="drawer" />,
}));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 34, left: 0 }),
}));

const shown = () => iphone.sheets.at(-1);

function sheet(props: Partial<SheetModalProps> = {}) {
  const handle = createRef<SheetHandle>();
  render(
    <SheetModal ref={handle} title="Genres" {...props}>
      <SheetHeader>
        <Text>Pick a genre</Text>
      </SheetHeader>
      <SheetBody>
        <SheetTextInput placeholder="Search" />
        <SheetFlatList data={['Drama']} renderItem={({ item }) => <Text>{item}</Text>} />
      </SheetBody>
    </SheetModal>,
  );
  return handle;
}

function paddingAbove(title: HTMLElement) {
  return title.parentElement && getComputedStyle(title.parentElement).paddingTop;
}

beforeEach(() => {
  iphone.sheets.length = 0;
  iphone.hasGlass = false;
});

describe('a sheet on an iPhone', () => {
  it('draws nothing until it is presented', () => {
    sheet();

    expect(shown()?.isOpen).toBe(false);
    expect(screen.queryByText('Pick a genre')).toBeNull();
  });

  it('opens in the system sheet, on lists and fields of the system', () => {
    const handle = sheet();

    act(() => handle.current?.present());

    expect(shown()?.isOpen).toBe(true);
    expect(screen.getByText('Pick a genre')).toBeTruthy();
    expect(screen.getByText('Drama')).toBeTruthy();
    expect(screen.getByPlaceholderText('Search')).toBeTruthy();
    expect(document.querySelector('[data-drawn-by="drawer"]')).toBeNull();
  });

  it('keeps its title clear of the grabber', () => {
    const handle = sheet();

    act(() => handle.current?.present());

    expect(paddingAbove(screen.getByText('Pick a genre'))).toBe(`${spacing.lg}px`);
  });

  it.each([
    ['is as tall as its content', undefined, 'fitToContents'],
    ['rests at its share, then pulls up to the full height', '85%', [0.85, 1]],
  ] as const)('%s', (_name, share, detents) => {
    sheet({ share });

    expect(shown()?.detents).toEqual(detents);
  });

  it('stands on a solid colour where the phone has no Liquid Glass', () => {
    sheet();

    expect(shown()?.nativeContainerStyle.backgroundColor).toBe(KROMA.colors.surface2);
  });

  it('washes the glass of the phone with the same colour, to keep its text readable', () => {
    iphone.hasGlass = true;

    sheet();

    expect(shown()?.nativeContainerStyle.backgroundColor).toBe(color('surface2/88', KROMA));
  });

  it('says it is shown as it starts to rise', () => {
    const onPresent = vi.fn();
    const handle = sheet({ onPresent });
    act(() => handle.current?.present());
    const asked = onPresent.mock.calls.length;

    act(() => shown()?.onWillAppear?.());

    expect(asked).toBe(0);
    expect(onPresent).toHaveBeenCalledOnce();
  });

  it('keeps its content until it has left the screen, then runs what follows', () => {
    const onDismiss = vi.fn();
    const after = vi.fn();
    const handle = sheet({ onDismiss });
    act(() => handle.current?.present());

    act(() => handle.current?.dismiss(after));
    const leaving = { open: shown()?.isOpen, drawn: screen.queryByText('Pick a genre') !== null };
    const early = after.mock.calls.length;
    act(() => shown()?.onDismiss());

    expect(leaving).toEqual({ open: false, drawn: true });
    expect(early).toBe(0);
    expect(after).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(screen.queryByText('Pick a genre')).toBeNull();
  });

  it('draws no close button, since the phone slides it away', () => {
    const handle = createRef<SheetHandle>();
    render(
      <SheetModal ref={handle} title="Genres">
        <SheetTitle>Pick a genre</SheetTitle>
      </SheetModal>,
    );
    act(() => handle.current?.present());

    expect(screen.getByText('Pick a genre')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('has nothing to put away before it is presented', () => {
    const onDismiss = vi.fn();
    const handle = sheet({ onDismiss });

    act(() => handle.current?.dismiss());

    expect(onDismiss).not.toHaveBeenCalled();
    expect(shown()?.isOpen).toBe(false);
  });

  it('closes when it is swiped down, and opens again', () => {
    const onDismiss = vi.fn();
    const handle = sheet({ onDismiss });
    act(() => handle.current?.present());

    act(() => shown()?.onNativeDismiss());
    const closed = shown()?.isOpen;
    act(() => handle.current?.present());

    expect(closed).toBe(false);
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(shown()?.isOpen).toBe(true);
  });
});
