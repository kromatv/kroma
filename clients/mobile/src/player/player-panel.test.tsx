import { closeNewestModal } from '@kromatv/ui/kit';
import { declared, onScreen, windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-blur', () => ({
  BlurView: ({ intensity }: { intensity: number }) => <span data-testid="blur">{intensity}</span>,
}));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 10, right: 20, bottom: 30, left: 40 }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/components/ui', async () => ({
  ...(await import('#mobile/components/ui/sheet-close.component')),
  useSheetMinHeight: () => 240,
}));

const { PlayerPanel } = await import('./player-panel.component');
const { SheetClose } = await import('#mobile/components/ui/sheet-close.component');

const UPRIGHT = { width: 390, height: 844 };
const ON_ITS_SIDE = { width: 844, height: 390 };

function turnTo({ width, height }: typeof UPRIGHT) {
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    value: height,
  });
  act(() => windowWidth(width));
}

beforeEach(() => turnTo(UPRIGHT));
afterEach(() => {
  Object.assign(Platform, { OS: 'web' });
});

function openPanel(props: { visible?: boolean; onRequestClose?: () => void } = {}) {
  const onClose = vi.fn();
  render(
    onScreen(
      <PlayerPanel visible onClose={onClose} {...props}>
        <p>Speed</p>
        <SheetClose />
      </PlayerPanel>,
    ),
  );
  return onClose;
}

const panel = () => {
  const drawn = screen.getByText('Speed').closest('[style]');
  if (!drawn) {
    throw new Error('no panel');
  }
  return drawn;
};

const backdrop = () => {
  const drawn = panel().previousElementSibling;
  if (!drawn) {
    throw new Error('no backdrop');
  }
  return drawn;
};

describe('the panel of the player', () => {
  it('is a drawer at the bottom of an upright phone, clear of its home bar', () => {
    openPanel();

    expect(declared(panel(), 'min-height')).toBe('240px');
    expect(declared(panel(), 'padding-bottom')).toBe('30px');
    expect(declared(panel(), 'width')).toBeNull();
  });

  it('is a column at the side of a phone on its side, clear of its notch', () => {
    turnTo(ON_ITS_SIDE);

    openPanel();

    expect(declared(panel(), 'width')).toBe('388.24px');
    expect(declared(panel(), 'padding-top')).toBe('18px');
    expect(declared(panel(), 'padding-right')).toBe('20px');
    expect(declared(panel(), 'min-height')).toBe('0px');
  });

  it('stays narrow on a wide screen', () => {
    turnTo({ width: 1200, height: 800 });

    openPanel();

    expect(declared(panel(), 'width')).toBe('400px');
  });

  it('draws nothing while it is closed', () => {
    openPanel({ visible: false });

    expect(screen.queryByText('Speed')).toBeNull();
  });
});

describe('leaving the panel', () => {
  it('closes on a press outside of it', () => {
    const onClose = openPanel();

    fireEvent.click(backdrop());

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('has one button that closes it, for a reader who hears the page', () => {
    openPanel();

    expect(backdrop().getAttribute('aria-hidden')).toBe('true');
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('closes on the way back', () => {
    const onClose = openPanel();

    closeNewestModal();

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('goes back a step instead when it holds a view of its own', () => {
    const onRequestClose = vi.fn();
    const onClose = openPanel({ onRequestClose });

    closeNewestModal();

    expect(onRequestClose).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('what the panel is drawn on', () => {
  it.each([
    ['ios', '60'],
    ['android', '0'],
  ] as const)('blurs the film on %s by %s', (os, blur) => {
    Object.assign(Platform, { OS: os });

    openPanel();

    expect(screen.getByTestId('blur').textContent).toBe(blur);
  });
});
