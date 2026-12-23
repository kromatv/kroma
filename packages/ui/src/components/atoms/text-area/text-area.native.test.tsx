// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TextArea, type TextAreaProps } from './text-area.component';

afterEach(cleanup);

const LINE = 24;

function writes(lines: number, props: TextAreaProps = {}) {
  render(<TextArea label="Message" physicalKeyboard {...props} />);
  const entry = screen.getByLabelText('Message');
  Object.defineProperty(entry, 'scrollHeight', { value: lines * LINE });
  fireEvent.change(entry, { target: { value: 'Bonjour' } });
  return getComputedStyle(entry).height;
}

describe('the height of a text area where the browser cannot size it', () => {
  it.each([
    ['its smallest', 1, 3],
    ['what is written', 5, 5],
    ['its tallest', 40, 10],
  ])('is %s', (_height, written, shown) => {
    expect(writes(written)).toBe(`${shown * LINE}px`);
  });

  it('stays put when it is told not to grow', () => {
    expect(writes(5, { autoSize: false })).toBe(`${3 * LINE}px`);
  });
});

describe('a text area', () => {
  it('lands the caret from a press beside its entry', () => {
    render(<TextArea label="Message" physicalKeyboard />);
    const entry = screen.getByLabelText('Message');

    fireEvent.mouseDown(entry.parentElement ?? entry);
    fireEvent.mouseUp(entry.parentElement ?? entry);

    expect(document.activeElement).toBe(entry);
  });

  it('is a display on a television, its placeholder shown until something is written', () => {
    const { container, rerender } = render(<TextArea placeholder="Message" />);
    const empty = container.textContent;

    rerender(<TextArea key="written" value="Bonjour" placeholder="Message" />);

    expect(empty).toBe('Message');
    expect(container.textContent).toBe('Bonjour');
  });
});
