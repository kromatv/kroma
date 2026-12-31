import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { pressBesidePanel } from '#ui/testing';
import { DismissBackdrop } from './dismiss-backdrop.component';

describe('the page around a panel', () => {
  it('closes the panel on a press, and is never named to a screen reader', () => {
    const onClose = vi.fn();
    render(<DismissBackdrop onPress={onClose} />);

    pressBesidePanel();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('Close')).toBeNull();
  });

  it('leaves the focus in the panel when it is pressed', () => {
    const { container } = render(<DismissBackdrop onPress={vi.fn()} />);

    const isLeftToTheBrowser = fireEvent.mouseDown(container.firstElementChild ?? document.body);

    expect(isLeftToTheBrowser).toBe(false);
  });

  it('is not drawn around a panel that cannot be closed', () => {
    const { container } = render(<DismissBackdrop />);

    expect(container.childElementCount).toBe(0);
  });
});
