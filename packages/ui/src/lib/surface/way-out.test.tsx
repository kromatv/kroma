import { fireEvent, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { ConfirmDialog, Dialog } from '#ui/components/organisms/dialog';
import { Drawer } from '#ui/components/organisms/drawer';
import { onScreen } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';

const { render } = createInputTestHost();

const panel = () => screen.getAllByRole('dialog').at(-1) ?? document.body;

const closers = () => within(panel()).queryAllByRole('button', { name: 'Close' });

const nothing = () => undefined;

function dialog(children: ReactNode, onClose: (() => void) | undefined = nothing) {
  return (
    <Dialog.Root open title="Pictures" onClose={onClose}>
      {children}
    </Dialog.Root>
  );
}

function drawer(children: ReactNode) {
  return (
    <Drawer.Root open title="Reports" onClose={nothing}>
      {children}
    </Drawer.Root>
  );
}

describe('the close button a surface draws for itself', () => {
  it('closes it', () => {
    const onClose = vi.fn();
    render(dialog(<Text>One picture</Text>, onClose));

    fireEvent.click(within(panel()).getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it.each([
    ['only confirms', dialog(<Dialog.Actions onConfirm={nothing} confirmLabel="Start" />)],
    [
      'has a header of its own',
      dialog(
        <Dialog.Header>
          <Text>My pictures</Text>
        </Dialog.Header>,
      ),
    ],
    ['clears a field', dialog(<IconButton icon="x" label="Clear" />)],
    [
      'is a drawer with a header of its own',
      drawer(
        <Drawer.Header>
          <Text>All reports</Text>
        </Drawer.Header>,
      ),
    ],
  ])('stands in one that %s', (_what, surface) => {
    render(surface);

    expect(closers()).toHaveLength(1);
  });

  it.each([
    ['the one it draws', <Text key="body">One picture</Text>],
    [
      'the one a header places',
      <Dialog.Header key="header">
        <Text>My pictures</Text>
        <Dialog.Close />
      </Dialog.Header>,
    ],
  ])('stands as near the top of a dialog as its end: %s', (_which, body) => {
    render(dialog(body));

    const corner = getComputedStyle(closers()[0]?.parentElement ?? document.body);

    expect(corner.marginTop).toBe('-14px');
    expect(corner.marginRight).toBe('-14px');
  });

  it('brings a hidden title into view beside it', () => {
    render(
      <Dialog.Root open title="Rate" titleHidden onClose={nothing}>
        <Text>Five stars</Text>
      </Dialog.Root>,
    );

    expect(screen.getByText('Rate')).toBeTruthy();
    expect(closers()).toHaveLength(1);
  });
});

describe('a surface that shows its way out already', () => {
  it.each([
    ['a cancel', dialog(<Dialog.Actions onCancel={nothing} cancelLabel="Cancel" />)],
    [
      'a cancel in its footer',
      dialog(
        <Dialog.Footer>
          <Dialog.Actions onCancel={nothing} cancelLabel="Cancel" />
        </Dialog.Footer>,
      ),
    ],
    [
      'the answers of a question',
      <ConfirmDialog
        key="question"
        open
        title="Delete?"
        cancelLabel="Keep"
        confirmLabel="Delete"
        onClose={nothing}
        onConfirm={nothing}
      />,
    ],
  ])('gets no close button beside %s', (_what, surface) => {
    render(surface);

    expect(closers()).toHaveLength(0);
  });

  it.each([
    [
      'a header that places it',
      dialog(
        <Dialog.Header>
          <Dialog.Close />
        </Dialog.Header>,
      ),
    ],
    ['an X of its own', dialog(<IconButton icon="x" label="Close" onPress={nothing} />)],
    ['a drawer that draws its title', drawer(<Text>None</Text>)],
  ])('gets no second one beside %s', (_what, surface) => {
    render(surface);

    expect(closers()).toHaveLength(1);
  });

  it('gets one once its cancel is gone', () => {
    const view = render(dialog(<Dialog.Actions onCancel={nothing} cancelLabel="Cancel" />));

    view.rerender(dialog(<Text>Done</Text>));

    expect(closers()).toHaveLength(1);
  });
});

describe('a surface with nothing to press to leave it', () => {
  it('cannot be closed', () => {
    render(
      <Dialog.Root open title="Restarting">
        <Dialog.Header>
          <Dialog.Close />
        </Dialog.Header>
      </Dialog.Root>,
    );

    expect(closers()).toHaveLength(0);
  });

  it.each([
    ['dialog', dialog(<Button label="Play" />)],
    [
      'drawer',
      drawer(
        <Drawer.Header>
          <Text>All reports</Text>
        </Drawer.Header>,
      ),
    ],
  ])('is a %s under a remote, whose Back closes it', (_what, surface) => {
    render(onScreen(surface, { remote: true }));

    expect(closers()).toHaveLength(0);
  });
});

function opener() {
  const button = document.createElement('button');
  document.body.append(button);
  button.focus();
  return button;
}

describe('where the keyboard lands', () => {
  it('is on what the dialog is for, not on its close button', () => {
    const button = opener();

    render(dialog(<Button label="Upload" />));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Upload' }));
    button.remove();
  });

  it('is on the dialog itself where there is nothing else, so its title is read', () => {
    const button = opener();

    render(dialog(<Text>One picture</Text>));

    expect(document.activeElement).toBe(panel());
    button.remove();
  });
});
