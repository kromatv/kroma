// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FocusPresenceProvider } from '#ui/lib/focus/focus-presence';
import { PopupLayer } from './popup-layer.component';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, Modal: HostModal };
});

function HostModal({
  onRequestClose,
  children,
}: Readonly<{ onRequestClose?: () => void; children?: ReactNode }>) {
  return (
    <section>
      {children}
      <button type="button" onClick={onRequestClose}>
        Back
      </button>
    </section>
  );
}

const inModal = () => screen.getByText('Popup').closest('section') !== null;

afterEach(cleanup);

describe('the layer of an anchored popup under Metro resolution', () => {
  it('is a native modal when a press outside closes the popup', () => {
    render(
      <PopupLayer onClose={() => undefined}>
        <Text>Popup</Text>
      </PopupLayer>,
    );

    expect(inModal()).toBe(true);
  });

  it("closes the popup on the system's Back", () => {
    const onClose = vi.fn();
    render(
      <PopupLayer onClose={onClose}>
        <Text>Popup</Text>
      </PopupLayer>,
    );

    fireEvent.click(screen.getByText('Back'));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('draws in place a popup that leaves every press to the page', () => {
    render(
      <PopupLayer>
        <Text>Popup</Text>
      </PopupLayer>,
    );

    expect(inModal()).toBe(false);
  });

  it('draws in place under a remote, whose presses a modal never hears', () => {
    render(
      <FocusPresenceProvider value={true}>
        <PopupLayer onClose={() => undefined}>
          <Text>Popup</Text>
        </PopupLayer>
      </FocusPresenceProvider>,
    );

    expect(inModal()).toBe(false);
  });
});
