// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FocusPresenceProvider, useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import type { FocusHold } from './held-focus.component';
import { HeldFocus } from './held-focus.component';
import { useModalSurface } from './modal-surface.hook';
import { OverlayHost } from './overlay-host.component';

afterEach(cleanup);

interface Asked {
  open?: boolean;
  mounted?: boolean;
  onClose?: () => void;
  draw?: (hold: FocusHold) => ReactNode;
}

const panel = () => <p>panel</p>;

function Screen({ open = true, draw = panel, ...asked }: Readonly<Asked>) {
  return <main>{useModalSurface({ open, animationType: 'none', ...asked }, draw)}</main>;
}

function Where() {
  return <p role="note">{useInsideFocusScope() ? 'held' : 'free'}</p>;
}

const pageIsHeld = () => document.documentElement.classList.length > 0;

const heldIn = (wrap: (node: ReactNode) => ReactNode) => {
  const draw = vi.fn(panel);
  render(wrap(<Screen draw={draw} />));
  return draw.mock.lastCall?.at(0);
};

describe('a surface over the whole app', () => {
  it('is drawn over a page it holds still, and lets go of it', () => {
    const { rerender } = render(<Screen />);
    const drawn = [screen.queryByText('panel') !== null, pageIsHeld()];

    rerender(<Screen open={false} />);

    expect(drawn).toEqual([true, true]);
    expect([screen.queryByText('panel'), pageIsHeld()]).toEqual([null, false]);
  });

  it('draws nothing while it is closed', () => {
    const draw = vi.fn(panel);

    render(<Screen open={false} draw={draw} />);

    expect(draw).not.toHaveBeenCalled();
  });

  it('stays while its exit plays', () => {
    render(<Screen open={false} mounted />);

    expect(screen.queryByText('panel')).not.toBeNull();
    expect(pageIsHeld()).toBe(true);
  });

  it('asks to close on Escape', () => {
    const onClose = vi.fn();
    render(<Screen onClose={onClose} />);

    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.keyUp(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('is drawn in the host where the app has one, outside the screen that asked', () => {
    const { rerender } = render(<Screen />, { wrapper: OverlayHost });
    const shown = screen.getByText('panel');

    expect(screen.getByRole('main').contains(shown)).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(<Screen open={false} />);

    expect(screen.queryByText('panel')).toBeNull();
  });
});

describe('the remote in a surface', () => {
  it('is only held when the screen that opened it is driven by one', () => {
    const page = heldIn((node) => node);
    const driven = heldIn((node) => <FocusPresenceProvider value>{node}</FocusPresenceProvider>);

    expect([page, driven]).toEqual([
      { trapped: false, bridge: true },
      { trapped: true, bridge: true },
    ]);
  });

  it('is the screen’s own in the host, so the surface mounts none', () => {
    const hosted = heldIn((node) => <OverlayHost>{node}</OverlayHost>);

    expect(hosted).toEqual({ trapped: false, bridge: false });
  });

  it('has a navigator of its own only when it is held', () => {
    render(
      <>
        <HeldFocus trapped={false} bridge={false}>
          <Where />
        </HeldFocus>
        <HeldFocus trapped bridge={false}>
          <Where />
        </HeldFocus>
      </>,
    );

    expect(screen.getAllByRole('note').map((note) => note.textContent)).toEqual(['free', 'held']);
  });
});
