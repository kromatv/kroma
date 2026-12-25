import { fireEvent, screen } from '@testing-library/react';

export const entry = () => screen.getByRole('combobox');

export const tags = () =>
  screen
    .queryAllByLabelText(/^Remove /)
    .map((remove) => remove.getAttribute('aria-label')?.slice(7));

export function type(text: string): void {
  fireEvent.change(entry(), { target: { value: text } });
}

export function key(name: string): void {
  fireEvent.keyDown(entry(), { key: name });
}
