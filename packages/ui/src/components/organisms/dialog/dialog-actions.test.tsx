// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import { windowWidth } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';

import { Dialog } from './dialog.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
  windowWidth(0);
});

const control = (label: string) => screen.getByLabelText(label);
const fill = (label: string) => getComputedStyle(control(label)).backgroundColor;

describe('Dialog.Actions', () => {
  it('is a part of the dialog, and the one name for a row of its controls', () => {
    expect(Object.keys(Dialog).sort()).toEqual([
      'Actions',
      'Footer',
      'Header',
      'Media',
      'Panel',
      'Root',
    ]);
  });

  it('writes cancel and confirm from the sugar', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <Dialog.Actions
        cancelLabel="Annuler"
        onCancel={onCancel}
        confirmLabel="Enregistrer"
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(control('Annuler'));
    fireEvent.click(control('Enregistrer'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('turns the confirm red without demoting it to a third action', () => {
    const { unmount } = render(
      <Dialog.Actions
        cancelLabel="Annuler"
        onCancel={vi.fn()}
        confirmLabel="Supprimer"
        onConfirm={vi.fn()}
      />,
    );
    const accent = fill('Supprimer');
    unmount();

    render(
      <Dialog.Actions
        cancelLabel="Annuler"
        onCancel={vi.fn()}
        confirmLabel="Supprimer"
        onConfirm={vi.fn()}
        destructive
      />,
    );
    expect(fill('Supprimer')).not.toBe(accent);
    expect(control('Annuler')).toBeTruthy();
  });

  it('draws the way out on its own, so a panel with nothing to confirm grows no confirm', () => {
    const onCancel = vi.fn();
    const { container } = render(<Dialog.Actions cancelLabel="Fermer" onCancel={onCancel} />);
    expect((container.firstElementChild as HTMLElement).children).toHaveLength(1);
    fireEvent.click(control('Fermer'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('draws nothing at all when it was handed nothing to draw', () => {
    const { container } = render(<Dialog.Actions />);
    expect(container.firstElementChild).toBeNull();
  });

  it('draws no control that lacks its name or what it does', () => {
    const { container } = render(<Dialog.Actions onCancel={vi.fn()} confirmLabel="Enregistrer" />);

    expect(container.firstElementChild).toBeNull();
  });

  it('is the row itself when it is given nothing but controls', () => {
    const onPress = vi.fn();
    render(
      <Dialog.Actions>
        <Button label="Fermer" onPress={onPress} />
      </Dialog.Actions>,
    );
    fireEvent.click(control('Fermer'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('keeps an extra action at the edge opposite the pair', () => {
    windowWidth(1024);

    const { container } = render(
      <Dialog.Actions
        cancelLabel="Annuler"
        onCancel={vi.fn()}
        confirmLabel="Enregistrer"
        onConfirm={vi.fn()}
      >
        <Button label="Exporter" onPress={vi.fn()} />
      </Dialog.Actions>,
    );

    const line = container.firstElementChild ?? document.body;
    expect(getComputedStyle(line).flexDirection).toBe('row');
    expect(getComputedStyle(line).justifyContent).toBe('space-between');
    expect([...line.children].map((end) => end.textContent)).toEqual([
      'Exporter',
      'AnnulerEnregistrer',
    ]);
  });

  it('puts an extra action on a line of its own over the pair on a phone', () => {
    windowWidth(390);

    const { container } = render(
      <Dialog.Actions cancelLabel="Fermer" onCancel={vi.fn()}>
        <Button label="Exporter" onPress={vi.fn()} />
      </Dialog.Actions>,
    );

    const column = container.firstElementChild ?? document.body;
    expect(getComputedStyle(column).flexDirection).toBe('column');
    expect([...column.children].map((line) => line.textContent)).toEqual(['Exporter', 'Fermer']);
  });

  it('locks the confirm while the work runs, and leaves the way out open when it cannot be taken', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const view = render(
      <Dialog.Actions
        cancelLabel="Annuler"
        onCancel={onCancel}
        confirmLabel="Enregistrer"
        onConfirm={onConfirm}
        busy
      />,
    );
    fireEvent.click(control('Enregistrer'));
    expect(onConfirm).not.toHaveBeenCalled();

    view.rerender(
      <Dialog.Actions
        cancelLabel="Annuler"
        onCancel={onCancel}
        confirmLabel="Enregistrer"
        onConfirm={onConfirm}
        disabled
      />,
    );
    fireEvent.click(control('Enregistrer'));
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(control('Annuler'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('ends the panel under what scrolls, without a footer written around it', () => {
    render(
      <Dialog.Root open title="Renommer">
        <Dialog.Actions cancelLabel="Annuler" onCancel={vi.fn()} />
        <Text>Le nom de la liste</Text>
      </Dialog.Root>,
    );

    const body = screen.getByText('Le nom de la liste');

    expect(body.compareDocumentPosition(control('Annuler'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('gives way to the footer the caller wrote, and says so', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(
      <Dialog.Root open title="Renommer">
        <Text>Le nom de la liste</Text>
        <Dialog.Actions cancelLabel="Annuler" onCancel={vi.fn()} />
        <Dialog.Footer>
          <Button label="Fermer" onPress={vi.fn()} />
        </Dialog.Footer>
      </Dialog.Root>,
    );

    expect(control('Fermer')).toBeTruthy();
    expect(screen.queryByLabelText('Annuler')).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
