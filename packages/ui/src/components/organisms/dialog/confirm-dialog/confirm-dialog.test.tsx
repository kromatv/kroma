// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { Dialog } from '#ui/components/organisms/dialog/dialog.component';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';

import { ConfirmDialog } from './confirm-dialog.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

const precedes = (first: Node, second: Node) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

function Question({
  onClose,
  onConfirm,
}: Readonly<{ onClose: () => void; onConfirm: () => void }>) {
  return (
    <FocusScope>
      <Focusable label="Behind" autoFocus />
      <ConfirmDialog
        open
        width="xs"
        title="Allow accessory to connect?"
        description="Do you want to allow the USB accessory to connect to this device?"
        confirmLabel="Allow"
        cancelLabel="Don't allow"
        onClose={onClose}
        onConfirm={onConfirm}
      >
        <Dialog.Media>
          <Text>USB</Text>
        </Dialog.Media>
      </ConfirmDialog>
    </FocusScope>
  );
}

describe('<ConfirmDialog>', () => {
  it('asks the question and answers through the pair it draws itself', () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Supprimer le compte"
        description="Cette action est definitive."
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        destructive
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );
    expect(screen.getByText('Cette action est definitive.')).toBeTruthy();
    clearPressGuard();
    fireEvent.click(screen.getByLabelText('Supprimer'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByLabelText('Annuler'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('heads its header with the media mark, above the title', () => {
    render(<Question onClose={vi.fn()} onConfirm={vi.fn()} />);

    const mark = screen.getByText('USB');
    const title = screen.getByText('Allow accessory to connect?');

    expect(precedes(mark, title)).toBe(true);
    expect(screen.getByRole('dialog').contains(mark)).toBe(true);
  });

  it('opens with the ring on the answer, which OK takes', () => {
    const onConfirm = vi.fn();
    render(<Question onClose={vi.fn()} onConfirm={onConfirm} />);
    clearPressGuard();

    press('Enter');

    expect(wearsRing(screen.getByLabelText('Allow'))).toBe(true);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('answers no on Back', () => {
    const onClose = vi.fn();
    render(<Question onClose={onClose} onConfirm={vi.fn()} />);

    press('Escape');

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('<Dialog.Media>', () => {
  it('sits where it is written inside a header of the caller', () => {
    render(
      <Dialog.Root open title="Delete chat?" titleHidden>
        <Dialog.Header>
          <Text>Delete chat?</Text>
          <Dialog.Media tone="danger">
            <Text>Bin</Text>
          </Dialog.Media>
          <Text>Under the mark</Text>
        </Dialog.Header>
      </Dialog.Root>,
    );

    const mark = screen.getByText('Bin');

    expect(precedes(screen.getByText('Delete chat?'), mark)).toBe(true);
    expect(precedes(mark, screen.getByText('Under the mark'))).toBe(true);
  });
});
