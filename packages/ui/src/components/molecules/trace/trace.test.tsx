// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onScreen, wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Trace } from './trace.component';

const { clearPressGuard, render: renderRaw } = createInputTestHost();

const render = (ui: ReactElement, options?: { remote: boolean }) =>
  renderRaw(onScreen(ui, options));

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
  clearPressGuard();
}

const line = (name: string) => screen.getByRole('button', { name });
const shown = (text: string) => screen.queryByText(text) !== null;

function Turn() {
  return (
    <Trace.Root>
      <Trace.Item>
        <Trace.Media name="search" />
        <Trace.Title>Searched for minimumReleaseAge</Trace.Title>
      </Trace.Item>
      <Trace.Item>
        <Trace.Media name="terminal" />
        <Trace.Title>Ran node --version</Trace.Title>
        <Trace.Panel>v24.18.0</Trace.Panel>
      </Trace.Item>
      <Trace.Item tone="error">
        <Trace.Media name="terminal" />
        <Trace.Title>Failed to run pnpm --version</Trace.Title>
        <Trace.Panel>command not found: pnpm</Trace.Panel>
      </Trace.Item>
    </Trace.Root>
  );
}

describe('a line with nothing to open', () => {
  it('reads as text rather than as a control', () => {
    render(<Turn />);

    expect(screen.getByText('Searched for minimumReleaseAge')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Searched for minimumReleaseAge' })).toBeNull();
  });
});

describe('a line with a panel', () => {
  it('starts closed, with its detail unmounted', () => {
    render(<Turn />);

    expect(line('Ran node --version').getAttribute('aria-expanded')).toBe('false');
    expect(shown('v24.18.0')).toBe(false);
  });

  it('opens on a press of the whole line', () => {
    render(<Turn />);

    fireEvent.click(line('Ran node --version'));

    expect(shown('v24.18.0')).toBe(true);
    expect(line('Ran node --version').getAttribute('aria-expanded')).toBe('true');
  });

  it('starts open under defaultOpen', () => {
    render(
      <Trace.Root>
        <Trace.Item defaultOpen>
          <Trace.Title>Ran node --version</Trace.Title>
          <Trace.Panel>v24.18.0</Trace.Panel>
        </Trace.Item>
      </Trace.Root>,
    );

    expect(shown('v24.18.0')).toBe(true);
  });

  it('asks a controlled caller rather than opening itself', () => {
    const onOpenChange = vi.fn();
    render(
      <Trace.Root>
        <Trace.Item open={false} onOpenChange={onOpenChange}>
          <Trace.Title>Ran pnpm --version</Trace.Title>
          <Trace.Panel>10.33.4</Trace.Panel>
        </Trace.Item>
      </Trace.Root>,
    );

    fireEvent.click(line('Ran pnpm --version'));

    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything());
    expect(shown('10.33.4')).toBe(false);
  });

  it('keeps a nested step open across a close under keepMounted', () => {
    render(
      <Trace.Root>
        <Trace.Item defaultOpen>
          <Trace.Title>Ran 2 commands</Trace.Title>
          <Trace.Panel keepMounted>
            <Trace.Root>
              <Trace.Item>
                <Trace.Title>Ran node --version</Trace.Title>
                <Trace.Panel>v24.18.0</Trace.Panel>
              </Trace.Item>
            </Trace.Root>
          </Trace.Panel>
        </Trace.Item>
      </Trace.Root>,
    );
    fireEvent.click(line('Ran node --version'));

    fireEvent.click(line('Ran 2 commands'));
    fireEvent.click(line('Ran 2 commands'));

    expect(line('Ran node --version').getAttribute('aria-expanded')).toBe('true');
  });
});

describe('a line that goes somewhere', () => {
  it('is one control named by the whole of its title', () => {
    const onPress = vi.fn();
    const file = 'apps/v4/lib/docs.ts';
    render(
      <Trace.Root>
        <Trace.Item onPress={onPress}>
          <Trace.Media name="file-text" />
          <Trace.Title>Read {file}</Trace.Title>
          <Trace.Trailing name="chevron-right" />
        </Trace.Item>
      </Trace.Root>,
    );

    fireEvent.click(line('Read apps/v4/lib/docs.ts'));

    expect(onPress).toHaveBeenCalledOnce();
  });
});

describe('under a D-pad', () => {
  it('stops on the lines that open and passes over the text', () => {
    render(<Turn />, { remote: true });
    press('ArrowDown');

    press('ArrowDown');

    expect(wearsRing(line('Failed to run pnpm --version'))).toBe(true);
  });

  it('opens the line holding the ring on OK', () => {
    render(<Turn />, { remote: true });
    press('ArrowDown');

    press('Enter');

    expect(shown('v24.18.0')).toBe(true);
  });
});

describe('a part outside its Root', () => {
  it('says so rather than rendering nothing', () => {
    expect(() =>
      render(
        <Trace.Item>
          <Trace.Title>Orphan</Trace.Title>
        </Trace.Item>,
      ),
    ).toThrow('<Trace.Item> must be used inside <Trace.Root>');
  });
});
