// @vitest-environment jsdom

import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { createInputTestHost } from '#ui/testing-input';

import { Dialog } from './dialog.component';

const { clearPressGuard, render } = createInputTestHost();

// Opening it arms the press guard.
function settled() {
  clearPressGuard();
}

describe('outside a focus scope', () => {
  it('renders a dialog whose actions are a focus group', () => {
    const onConfirm = vi.fn();
    render(
      <Dialog.Root open title="Supprimer le compte">
        <Dialog.Actions
          cancelLabel="Annuler"
          onCancel={() => {}}
          confirmLabel="Supprimer"
          onConfirm={onConfirm}
        />
      </Dialog.Root>,
    );
    expect(screen.getByText('Supprimer le compte')).toBeTruthy();
    settled();
    fireEvent.click(screen.getByLabelText('Supprimer'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders a row of its own controls, and they still press', () => {
    const onPress = vi.fn();
    render(
      <Dialog.Root open title="Titre">
        <Dialog.Actions>
          <Focusable label="Annuler" onPress={onPress} />
        </Dialog.Actions>
      </Dialog.Root>,
    );
    settled();
    fireEvent.click(screen.getByLabelText('Annuler'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders the focus groups on their own, so any kit component holding one works', () => {
    render(
      <>
        <FocusRegion>
          <Focusable label="Rangee" />
        </FocusRegion>
        <FocusColumn>
          <Focusable label="Colonne" />
        </FocusColumn>
      </>,
    );
    expect(screen.getByLabelText('Rangee')).toBeTruthy();
    expect(screen.getByLabelText('Colonne')).toBeTruthy();
  });
});
