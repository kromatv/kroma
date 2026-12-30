import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FocusPresenceProvider } from '#ui/lib/focus/focus-presence';
import { pressBesidePanel } from '#ui/testing';
import { DismissBackdrop } from './dismiss-backdrop.component';

const television = vi.hoisted(() => ({ pointer: false }));

vi.mock('#ui/lib/press/control-platform', async (load) => ({
  ...(await load<typeof import('#ui/lib/press/control-platform')>()),
  get TV_HAS_POINTER() {
    return television.pointer;
  },
}));

function underRemote() {
  const onClose = vi.fn();
  const { container } = render(
    <FocusPresenceProvider value>
      <DismissBackdrop onPress={onClose} />
    </FocusPresenceProvider>,
  );
  return { onClose, container };
}

describe('the page around a panel on a television', () => {
  it('is not there with no pointer, where Back is the way out', () => {
    television.pointer = false;

    const { container } = underRemote();

    expect(container.childElementCount).toBe(0);
  });

  it('closes the panel on a press of a pointer', () => {
    television.pointer = true;
    const { onClose } = underRemote();

    pressBesidePanel();

    expect(onClose).toHaveBeenCalledOnce();
  });
});
