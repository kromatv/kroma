// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TextField } from './text-field.component';

afterEach(cleanup);

describe('a field on a television', () => {
  it('shows its value as text, with nothing to type in', () => {
    const { container } = render(<TextField value="Salon" placeholder="Nom" />);

    expect(container.textContent).toBe('Salon');
    expect(container.querySelector('input')).toBeNull();
  });

  it('shows its placeholder until it holds something', () => {
    const { container } = render(<TextField placeholder="Nom" />);

    expect(container.textContent).toBe('Nom');
  });

  it('keeps a long value on the one line it has', () => {
    render(<TextField value="Une adresse bien trop longue pour ce champ" />);

    expect(getComputedStyle(screen.getByText(/^Une adresse/)).whiteSpace).toBe('nowrap');
  });

  it('shows a password as dots until it is asked for', () => {
    const { container } = render(<TextField type="password" value="hunter2" />);
    const hidden = container.textContent;

    fireEvent.click(screen.getByLabelText('Show password'));

    expect(hidden).toBe('•••••••');
    expect(container.textContent).toBe('hunter2');
  });
});

describe('a field with a keyboard', () => {
  it('lands the caret from a press beside its entry', () => {
    render(<TextField label="Nom" icon="search" physicalKeyboard />);
    const entry = screen.getByLabelText('Nom');

    fireEvent.mouseDown(entry.parentElement ?? entry);
    fireEvent.mouseUp(entry.parentElement ?? entry);

    expect(document.activeElement).toBe(entry);
  });

  it('is given the keyboard its type asks for, unless the caller names another', () => {
    render(
      <>
        <TextField label="Port" type="number" physicalKeyboard />
        <TextField label="Mail" type="email" autoComplete="off" physicalKeyboard />
      </>,
    );

    expect(screen.getByLabelText<HTMLInputElement>('Port').inputMode).toBe('numeric');
    expect(screen.getByLabelText('Mail').getAttribute('autocomplete')).toBe('off');
  });
});
