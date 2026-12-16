// @vitest-environment jsdom

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useFocusVisible } from '#ui/lib/focus/focus-visible.hook';
import { createInputSource, InputSourceProvider } from '#ui/lib/input/input-source';

afterEach(() => {
  cleanup();
  fireEvent.keyDown(window, { key: 'Escape' });
});

function probe() {
  const seen: boolean[] = [];
  function Probe({ focus }: Readonly<{ focus: unknown }>) {
    seen.push(useFocusVisible(focus));
    return null;
  }
  return { Probe, seen };
}

describe('useFocusVisible', () => {
  it('shows the ring for a focus the keys asked for', () => {
    const { Probe, seen } = probe();
    const view = render(<Probe focus={false} />);

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    view.rerender(<Probe focus />);

    expect(seen.at(-1)).toBe(true);
  });

  it('never shows the ring for a focus the pointer took, not even for one render', () => {
    const { Probe, seen } = probe();
    const view = render(<Probe focus={false} />);

    fireEvent.mouseMove(window);
    view.rerender(<Probe focus />);

    expect(seen).not.toContain(true);
  });

  it('counts a click as the pointer even when the cursor did not move since the last key', () => {
    const { Probe, seen } = probe();
    const view = render(<Probe focus={false} />);

    fireEvent.keyDown(window, { key: 'Enter' });
    fireEvent.pointerDown(window);
    view.rerender(<Probe focus />);

    expect(seen.at(-1)).toBe(false);
  });

  it('lights again when a key brings the focus back to an owner the pointer had taken', () => {
    const { Probe, seen } = probe();
    const view = render(<Probe focus="play" />);

    fireEvent.mouseMove(window);
    view.rerender(<Probe focus={null} />);
    fireEvent.keyDown(window, { key: 'Tab' });
    view.rerender(<Probe focus="play" />);

    expect(seen.at(-1)).toBe(true);
  });

  it('re-reads the modality when the focus moves to another owner', () => {
    const { Probe, seen } = probe();
    const view = render(<Probe focus={false} />);

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    view.rerender(<Probe focus="un" />);
    fireEvent.mouseMove(window);
    view.rerender(<Probe focus="deux" />);

    expect(seen.at(-1)).toBe(false);
  });

  it('shows the ring for a focus the pointer took when the host asks for it', () => {
    const { Probe, seen } = probe();
    const source = createInputSource({ pointerShowsFocus: true });
    const release = source.retain();
    const view = render(
      <InputSourceProvider value={source}>
        <Probe focus={false} />
      </InputSourceProvider>,
    );

    fireEvent.mouseMove(window);
    view.rerender(
      <InputSourceProvider value={source}>
        <Probe focus />
      </InputSourceProvider>,
    );
    release();

    expect(seen.at(-1)).toBe(true);
  });
});
