// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { activeTheme } from '#ui/core';
import type { ChangeDetails } from '#ui/lib/control';
import { act as call, snapshot } from '#ui/lib/inspect';
import { declared, onScreen } from '#ui/testing';
import { TextArea } from './text-area.component';

const entry = () => screen.getByLabelText<HTMLTextAreaElement>('Message');

const type = (text: string) => fireEvent.change(entry(), { target: { value: text } });

const refuse = (_next: string, details: ChangeDetails) => details.cancel();

describe('the value of a text area', () => {
  it('is written in the typeface of the interface', () => {
    render(<TextArea label="Message" defaultValue="Bonjour" physicalKeyboard />);

    expect(declared(entry(), 'fontFamily')).toContain(activeTheme().fonts.ui);
  });

  it('takes what is typed when nobody owns it', () => {
    render(<TextArea label="Message" defaultValue="Bonjour" physicalKeyboard />);

    type('Bonsoir');

    expect(entry().value).toBe('Bonsoir');
  });

  it('asks the owner and waits for the prop when it is controlled', () => {
    const onValueChange = vi.fn();
    render(
      <TextArea label="Message" value="Bonjour" onValueChange={onValueChange} physicalKeyboard />,
    );

    type('Bonsoir');

    expect(onValueChange).toHaveBeenCalledWith(
      'Bonsoir',
      expect.objectContaining({ reason: 'set', source: 'user' }),
    );
    expect(entry().value).toBe('Bonjour');
  });

  it('keeps what it held when the app cancels the change', () => {
    render(
      <TextArea label="Message" defaultValue="Bonjour" onValueChange={refuse} physicalKeyboard />,
    );

    type('Bonsoir');

    expect(entry().value).toBe('Bonjour');
  });
});

const heights = ({ minHeight, maxHeight, height }: CSSStyleDeclaration) => [
  minHeight,
  maxHeight,
  height,
];

describe('the height of a text area', () => {
  it('holds between three and ten lines unless told otherwise', () => {
    render(<TextArea label="Message" physicalKeyboard />);

    expect(heights(getComputedStyle(entry())).slice(0, 2)).toEqual(['72px', '240px']);
  });

  it('stays at the rows it was given when it does not grow', () => {
    render(<TextArea label="Message" rows={2} maxRows={4} autoSize={false} physicalKeyboard />);

    expect(heights(getComputedStyle(entry()))).toEqual(['48px', '96px', '48px']);
  });
});

const well = () => entry().parentElement ?? entry();

const filled = () => getComputedStyle(well()).backgroundColor;

const edge = () => declared(well(), 'borderTopColor');

describe('the well of a text area', () => {
  it('has a fill of its own, unless something around it draws one', () => {
    const { rerender } = render(<TextArea label="Message" physicalKeyboard />);
    const own = filled();

    rerender(<TextArea label="Message" flat physicalKeyboard />);

    expect(own).toBe('var(--kroma-surface-2-72)');
    expect(filled()).toBe('rgba(0, 0, 0, 0)');
  });

  it('has the edge of a refused value only when it was refused', () => {
    const { rerender } = render(<TextArea label="Message" physicalKeyboard />);
    const untold = edge();
    rerender(<TextArea label="Message" invalid={false} physicalKeyboard />);
    const accepted = edge();

    rerender(<TextArea label="Message" invalid physicalKeyboard />);

    expect(untold).toBe(accepted);
    expect(edge()).not.toBe(accepted);
  });

  it('leaves what is typed as it is typed', () => {
    render(<TextArea label="Message" physicalKeyboard />);

    expect(entry().getAttribute('autocorrect')).toBe('off');
  });
});

describe('a text area on a television', () => {
  it('shows what is written, with nothing to type in', () => {
    const { container } = render(<TextArea defaultValue="Bonjour" placeholder="Message" />);

    expect(container.textContent).toBe('Bonjour');
    expect(container.querySelector('textarea')).toBeNull();
  });

  it('shows its placeholder until something is written', () => {
    const { container } = render(<TextArea placeholder="Message" />);

    expect(container.textContent).toBe('Message');
  });
});

describe('a text area under a developer tool', () => {
  it('is read with its value and its setter', () => {
    render(onScreen(<TextArea label="Message" defaultValue="Bonjour" />));

    const read = snapshot().map(({ kind, state, actions }) => ({ kind, state, actions }));

    expect(read).toEqual([
      { kind: 'text-area', state: { value: 'Bonjour' }, actions: ['setValue'] },
    ]);
  });

  it('takes the value a call sets', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    render(onScreen(<TextArea label="Message" physicalKeyboard />));

    const report = await call({ steps: [{ ref: 'c1', action: 'setValue', args: ['Bonsoir'] }] });

    expect(report.ok).toBe(true);
    expect(entry().value).toBe('Bonsoir');
  });
});
