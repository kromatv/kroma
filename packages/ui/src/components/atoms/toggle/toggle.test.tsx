// @vitest-environment jsdom

import { act, cleanup, fireEvent, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onScreen } from '#ui/testing';
import { Toggle } from './toggle.component';

const render = (ui: ReactElement, options?: { remote?: boolean }) =>
  renderRaw(onScreen(ui, options));

afterEach(cleanup);

const pressedOf = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-pressed');

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('Toggle', () => {
  it('says it is out before anything presses it', () => {
    render(<Toggle icon="bookmark">Bookmark</Toggle>);

    expect(pressedOf('Bookmark')).toBe('false');
  });

  it('runs itself from defaultPressed and presses in on a press', () => {
    render(<Toggle icon="bookmark">Bookmark</Toggle>);

    fireEvent.click(screen.getByRole('button', { name: 'Bookmark' }));

    expect(pressedOf('Bookmark')).toBe('true');
  });

  it('asks through onPressedChange and waits for the prop when it is owned', () => {
    const onPressedChange = vi.fn();
    render(
      <Toggle pressed={false} onPressedChange={onPressedChange}>
        Italic
      </Toggle>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Italic' }));

    expect(onPressedChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: 'toggle' }),
    );
    expect(pressedOf('Italic')).toBe('false');
  });

  it('names a glyph-only toggle by its label and draws no word', () => {
    render(<Toggle icon="bold" label="Bold" defaultPressed />);

    expect(pressedOf('Bold')).toBe('true');
    expect(screen.queryByText('Bold')).toBeNull();
  });

  it('stays out when it is disabled', () => {
    render(<Toggle disabled>Disabled</Toggle>);

    fireEvent.click(screen.getByRole('button', { name: 'Disabled' }));

    expect(pressedOf('Disabled')).toBe('false');
  });

  it('presses in on OK under a remote', () => {
    render(
      <Toggle autoFocus variant="outline">
        Italic
      </Toggle>,
      { remote: true },
    );

    press('Enter');

    expect(pressedOf('Italic')).toBe('true');
  });
});
