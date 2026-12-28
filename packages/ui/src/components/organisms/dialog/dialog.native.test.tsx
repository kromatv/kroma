import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createInputTestHost } from '#ui/testing-input';
import { onScreen } from '#ui/testing';
import { Dialog } from './dialog.component';

const { render } = createInputTestHost();

describe('<Dialog> under Metro resolution', () => {
  it('closes on a press beside the panel on a phone, which has no Back', () => {
    const onClose = vi.fn();
    render(<Dialog.Root open onClose={onClose} title="Rate" titleHidden />);

    fireEvent.click(screen.getByLabelText('Close', { selector: ':not(button)' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves the way out to Back where a remote drives', () => {
    render(
      onScreen(<Dialog.Root open onClose={() => {}} title="Rate" titleHidden />, { remote: true }),
    );

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByLabelText('Close')).toBeNull();
  });
});
