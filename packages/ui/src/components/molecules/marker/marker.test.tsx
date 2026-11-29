// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { onScreen, wearsRing } from '#ui/testing';
import { Marker } from './marker.component';

afterEach(cleanup);

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('a marker', () => {
  it('says its words and is no focus stop', () => {
    render(onScreen(<Marker.Root>Switched to a new branch</Marker.Root>));

    expect(screen.getByText('Switched to a new branch')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is announced as it changes when it is live', () => {
    render(onScreen(<Marker.Root live>Compacting conversation</Marker.Root>));

    expect(screen.getByRole('status').textContent).toBe('Compacting conversation');
  });

  it('keeps its mark out of what assistive tech reads', () => {
    render(
      onScreen(
        <Marker.Root>
          <Marker.Media>
            <Text>mark</Text>
          </Marker.Media>
          Explored 4 files
        </Marker.Root>,
      ),
    );

    expect(screen.getByText('mark').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('sets its mark before its words, wherever it is written', () => {
    render(
      onScreen(
        <Marker.Root>
          Explored 4 files
          <Marker.Media name="search" />
        </Marker.Root>,
      ),
    );
    const words = screen.getByText('Explored 4 files');
    const mark = words.parentElement?.previousElementSibling;

    expect(mark?.getAttribute('aria-hidden')).toBe('true');
  });

  it('rules a line on either side of a separator', () => {
    const { container } = render(
      onScreen(<Marker.Root variant="separator">Conversation compacted</Marker.Root>),
    );
    const row = screen.getByText('Conversation compacted').parentElement?.parentElement;

    expect(row?.children).toHaveLength(3);
    expect(container.textContent).toBe('Conversation compacted');
  });

  it('rules a line under a bordered marker', () => {
    render(onScreen(<Marker.Root variant="border">Opened implementation notes</Marker.Root>));
    const row = screen.getByText('Opened implementation notes').parentElement?.parentElement;

    expect(row?.nextElementSibling).not.toBeNull();
  });
});

describe('a marker that does something', () => {
  it('is a link where it goes outside the app', () => {
    render(onScreen(<Marker.Root href="https://github.com">View the pull request</Marker.Root>));

    expect(screen.getByRole('link', { name: 'View the pull request' }).getAttribute('href')).toBe(
      'https://github.com',
    );
  });

  it('is a button named by its words, run on a press', () => {
    const onPress = vi.fn();
    render(onScreen(<Marker.Root onPress={onPress}>Revert this change</Marker.Root>));

    fireEvent.click(screen.getByRole('button', { name: 'Revert this change' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is one D-pad stop that runs on OK', () => {
    const onPress = vi.fn();
    render(
      onScreen(
        <>
          <Marker.Root onPress={onPress}>Revert this change</Marker.Root>
          <Focusable label="Below" />
        </>,
        { remote: true },
      ),
    );
    press('ArrowDown');

    press('Enter');

    expect(wearsRing(screen.getByRole('button', { name: 'Revert this change' }))).toBe(true);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('a part outside its Root', () => {
  it('says so rather than rendering nothing', () => {
    expect(() => render(<Marker.Media name="search" />)).toThrow(
      '<Marker.Media> must be used inside <Marker.Root>',
    );
  });
});
