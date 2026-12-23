// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { declared } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';

import { Drawer } from './drawer.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function scrollerOver(label: string): HTMLElement | null {
  let node = screen.getByText(label).parentElement;
  while (node) {
    const overflow = getComputedStyle(node).overflowY;
    if (overflow === 'auto' || overflow === 'scroll') {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

describe('the default header', () => {
  it('draws the title, and only the panel scrolls', () => {
    render(
      <Drawer.Root open onClose={() => {}} title="Registres">
        <Text>Officiel</Text>
        <Drawer.Footer>
          <Text>Enregistrer</Text>
        </Drawer.Footer>
      </Drawer.Root>,
    );
    expect(screen.getByText('Registres')).toBeTruthy();
    expect(screen.getByText('Enregistrer')).toBeTruthy();
    // The one band that scrolls, and it scrolls without the caller writing a
    // pane of its own: the whole point of the compound API.
    expect(scrollerOver('Officiel')).not.toBeNull();
    expect(scrollerOver('Registres')).toBeNull();
    expect(scrollerOver('Enregistrer')).toBeNull();
  });

  it('offers a way out that calls onClose', () => {
    const onClose = vi.fn();
    render(
      <Drawer.Root open onClose={onClose} title="Notifications">
        <Text>Rien</Text>
      </Drawer.Root>,
    );
    // Opening the sheet arms the guard that stops the press which opened it
    // from carrying into it; this is the press after.
    clearPressGuard();
    fireEvent.click(within(screen.getByLabelText('Notifications')).getByLabelText('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('draws no way out when the sheet cannot be dismissed', () => {
    render(
      <Drawer.Root open title="Notifications">
        <Text>Rien</Text>
      </Drawer.Root>,
    );
    expect(within(screen.getByLabelText('Notifications')).queryByLabelText('Close')).toBeNull();
  });
});

describe('the parts', () => {
  it('replace the bands the Root would have drawn', () => {
    render(
      <Drawer.Root open onClose={() => {}} title="Signalement">
        <Drawer.Header>
          <Text>Le titre du signalement</Text>
        </Drawer.Header>
        <Drawer.Panel>
          <Text>Le message</Text>
        </Drawer.Panel>
        <Drawer.Footer>
          <Text>Resoudre</Text>
        </Drawer.Footer>
      </Drawer.Root>,
    );
    expect(screen.getByText('Le titre du signalement')).toBeTruthy();
    expect(screen.queryByText('Signalement')).toBeNull();
    expect(scrollerOver('Le message')).not.toBeNull();
    expect(scrollerOver('Le titre du signalement')).toBeNull();
    expect(scrollerOver('Resoudre')).toBeNull();
  });

  it('are placed through a fragment, the way a render prop hands them over', () => {
    const bands = (
      <>
        <Drawer.Header>
          <Text>Le titre du signalement</Text>
        </Drawer.Header>
        <Text>Le message</Text>
        <Drawer.Footer>
          <Text>Resoudre</Text>
        </Drawer.Footer>
      </>
    );

    render(
      <Drawer.Root open onClose={() => {}} title="Signalement">
        {bands}
      </Drawer.Root>,
    );

    expect(screen.queryByText('Signalement')).toBeNull();
    expect(scrollerOver('Le message')).not.toBeNull();
    expect(scrollerOver('Le titre du signalement')).toBeNull();
    expect(scrollerOver('Resoudre')).toBeNull();
  });

  it('keep the way out in a header of their own, without rewiring onClose', () => {
    const onClose = vi.fn();
    render(
      <Drawer.Root open onClose={onClose} title="Signalement">
        <Drawer.Header>
          <Text>Le titre du signalement</Text>
          <Drawer.Close />
        </Drawer.Header>
        <Drawer.Panel>
          <Text>Le message</Text>
        </Drawer.Panel>
      </Drawer.Root>,
    );
    clearPressGuard();
    fireEvent.click(within(screen.getByLabelText('Signalement')).getByLabelText('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('draw no way out in a sheet that cannot be dismissed', () => {
    render(
      <Drawer.Root open title="Signalement">
        <Drawer.Header>
          <Text>Le titre du signalement</Text>
          <Drawer.Close />
        </Drawer.Header>
      </Drawer.Root>,
    );
    expect(screen.queryByLabelText('Close')).toBeNull();
  });

  it("names the sheet from `title` even when the header is the caller's", () => {
    render(
      <Drawer.Root open onClose={() => {}} title="Signalement">
        <Drawer.Header>
          <Text>Le titre du signalement</Text>
        </Drawer.Header>
        <Drawer.Panel>
          <Text>Le message</Text>
        </Drawer.Panel>
      </Drawer.Root>,
    );
    expect(screen.getByLabelText('Signalement').getAttribute('role')).toBe('dialog');
  });
});

function Notifications({ open }: Readonly<{ open: boolean }>) {
  return (
    <Drawer.Root open={open} title="Notifications">
      <Text>Rien</Text>
    </Drawer.Root>
  );
}

function veil(): Element {
  const page = screen.getByLabelText('Notifications').parentElement?.parentElement;
  return page?.firstElementChild ?? document.body;
}

describe('the exit', () => {
  it('clears the page behind while the sheet leaves', async () => {
    const view = render(<Notifications open />);
    await waitFor(() => expect(declared(veil(), 'opacity')).toBe('1'));

    view.rerender(<Notifications open={false} />);

    expect(declared(veil(), 'opacity')).toBe('0');
  });

  it('keeps the sheet mounted while the slide plays, then takes it down', () => {
    vi.useFakeTimers();
    try {
      const view = render(<Notifications open />);
      expect(screen.getByText('Rien')).toBeTruthy();

      view.rerender(<Notifications open={false} />);
      expect(screen.getByText('Rien')).toBeTruthy();

      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.queryByText('Rien')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a floating sheet', () => {
  it('rounds every corner and stands off the edges of the screen', () => {
    render(
      <Drawer.Root open floating onClose={() => {}} title="Planet Earth II">
        <Text>Ajouter à ma liste</Text>
      </Drawer.Root>,
    );
    const sheet = getComputedStyle(screen.getByLabelText('Planet Earth II'));
    const frame = getComputedStyle(
      screen.getByLabelText('Planet Earth II').parentElement as Element,
    );

    expect([sheet.borderTopLeftRadius, sheet.borderBottomRightRadius]).not.toContain('0px');
    expect(frame.paddingRight).not.toBe('0px');
    expect([frame.paddingTop, frame.paddingBottom]).toEqual([
      frame.paddingRight,
      frame.paddingRight,
    ]);
  });

  it('stays flush to its side when it is not asked to float', () => {
    render(
      <Drawer.Root open onClose={() => {}} title="Notifications">
        <Text>Rien</Text>
      </Drawer.Root>,
    );
    const frame = getComputedStyle(screen.getByLabelText('Notifications').parentElement as Element);

    expect(frame.paddingRight).toBe('0px');
  });
});
