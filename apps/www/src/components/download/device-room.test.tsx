import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StageId } from '#site/lib/download-stage/plan';
import { DeviceRoom } from './device-room.component';

vi.mock('#site/components/localized-link', () => ({
  L: ({ to, children }: Readonly<{ to: string; children: string }>) => <a href={to}>{children}</a>,
}));
vi.mock('#site/components/download/channel', () => ({
  useDownloadChannel: () => ({ channel: 'stable' }),
  useDownloadRelease: () => null,
  useOffer: () => null,
}));
vi.mock('#site/lib/baked-stores', () => ({ isOnGooglePlay: false }));
vi.mock('#site/components/download/stage/device-scene.component', () => ({
  DeviceScene: ({ stage }: Readonly<{ stage: StageId }>) => <p>{`on stage: ${stage}`}</p>,
}));

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';

const button = (name: string) => screen.getByRole('button', { name });
const title = () => screen.getByRole('heading', { level: 2 }).textContent;
const pressed = () => screen.getAllByRole('button', { pressed: true }).map((b) => b.textContent);

function arriveAt(address: string) {
  act(() => {
    globalThis.history.replaceState(null, '', address);
    globalThis.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

const seen = vi.fn();

beforeEach(() => {
  globalThis.history.replaceState(null, '', '/download');
  Element.prototype.scrollIntoView = seen;
  seen.mockReset();
});

describe('DeviceRoom', () => {
  it('shows a reader the device they are on', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);

    render(<DeviceRoom />);

    expect(pressed()).toEqual(['Mobile', 'iPhone & iPad']);
    expect(title()).toBe('KROMA for iPhone & iPad');
    expect(screen.getByText('on stage: slates')).toBeDefined();
  });

  it('starts with a television when it cannot tell', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('');

    render(<DeviceRoom />);

    expect(title()).toBe('KROMA for Samsung TV');
  });

  it('puts the chosen device in the address, so that it can be shared', () => {
    render(<DeviceRoom />);

    fireEvent.click(button('Televisions'));
    fireEvent.click(button('Steam Deck'));

    expect(globalThis.location.hash).toBe('#steam-deck');
    expect(title()).toBe('KROMA for Steam Deck');
    expect(screen.getByText('on stage: handheld')).toBeDefined();
    expect(seen).not.toHaveBeenCalled();
  });

  it('opens a family on the device of the reader, and any other on its first', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Windows NT 10.0');
    render(<DeviceRoom />);

    fireEvent.click(button('Server'));
    expect(globalThis.location.hash).toBe('#docker');

    fireEvent.click(button('Computers'));
    expect(globalThis.location.hash).toBe('#windows');
  });

  it('goes to the device that an address names', async () => {
    render(<DeviceRoom />);

    arriveAt('/download#lg');

    expect(title()).toBe('KROMA for LG TV');
    await vi.waitFor(() => expect(seen).toHaveBeenCalled());
  });

  it('stays where it is for an address that names none', () => {
    render(<DeviceRoom />);

    arriveAt('/download#toaster');

    expect(seen).not.toHaveBeenCalled();
  });
});
