import { act, render, screen } from '@testing-library/react';
import { Dimensions, useWindowDimensions } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { Dialog } from '#ui/components/organisms/dialog';
import { KitProvider } from '#ui/configure';
import { useWindowZoom, zoomWindow } from './window-zoom';
import { WindowZoom } from './window-zoom.component';

interface Listened {
  addEventListener(type: 'change', handler: () => void): object;
  removeEventListener?(type: 'change', handler: () => void): void;
}

let restore = () => {};

function windowOf(width: number, height: number) {
  const root = document.documentElement;
  Object.defineProperty(root, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(root, 'clientHeight', { configurable: true, value: height });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

function canvasAround(node: HTMLElement): HTMLElement | null {
  for (let at: HTMLElement | null = node; at; at = at.parentElement) {
    if (getComputedStyle(at).transform === 'scale(2)') {
      return at;
    }
  }
  return null;
}

function Probe({ id }: Readonly<{ id: string }>) {
  const { width } = useWindowDimensions();
  return <Text testID={id}>{`${width}@${useWindowZoom()}`}</Text>;
}

beforeEach(() => windowOf(1600, 1000));

afterEach(() => {
  restore();
  restore = () => {};
});

describe('zoomWindow', () => {
  it('reports the window shrunk by the zoom', () => {
    restore = zoomWindow(2);

    const { width, height } = Dimensions.get('window');

    expect([width, height]).toEqual([800, 500]);
    expect(Dimensions.get('window')).toBe(Dimensions.get('window'));
  });

  it('reports a resized window shrunk too', () => {
    restore = zoomWindow(2);
    render(<Probe id="probe" />);

    windowOf(1200, 1000);

    expect(screen.getByTestId('probe').textContent).toBe('600@1');
  });

  it('stops reporting to a listener that was removed', () => {
    restore = zoomWindow(2);
    const heard = vi.fn();
    const source: Listened = Dimensions;
    source.addEventListener('change', heard);

    source.removeEventListener?.('change', heard);
    windowOf(1200, 1000);

    expect(heard).not.toHaveBeenCalled();
  });

  it("puts the window's own size back", () => {
    zoomWindow(2)();

    expect(Dimensions.get('window').width).toBe(1600);
  });
});

describe('WindowZoom', () => {
  it('scales a tree laid out at the shrunk window back up', () => {
    restore = zoomWindow(2);
    render(
      <KitProvider>
        <WindowZoom by={2}>
          <Probe id="probe" />
        </WindowZoom>
      </KitProvider>,
    );

    const probe = screen.getByTestId('probe');

    expect(probe.textContent).toBe('800@2');
    expect(canvasAround(probe)).not.toBeNull();
  });

  it('draws nothing of its own when nothing is zoomed', () => {
    const { container } = render(
      <WindowZoom>
        <span data-testid="plain">plain</span>
      </WindowZoom>,
    );

    expect(screen.getByTestId('plain').parentElement).toBe(container);
  });

  it('carries the zoom into a dialog drawn in its own modal', () => {
    restore = zoomWindow(2);
    const { container } = render(
      <KitProvider>
        <WindowZoom by={2}>
          <Dialog.Root open title="Genres" onClose={() => {}}>
            <Dialog.Panel>
              <Probe id="inside" />
            </Dialog.Panel>
          </Dialog.Root>
        </WindowZoom>
      </KitProvider>,
    );

    const inside = screen.getByTestId('inside');
    const canvas = canvasAround(inside);

    expect(inside.textContent).toBe('800@2');
    expect(canvas).not.toBeNull();
    expect(container.contains(canvas)).toBe(false);
  });
});
