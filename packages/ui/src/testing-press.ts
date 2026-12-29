import { act, fireEvent, screen } from '@testing-library/react';
import { webDocument } from './lib/dom/dom';

type Control = Element | string | RegExp | undefined;

function controlOf(target: Control, role: string): Element {
  const named = typeof target === 'string' || target instanceof RegExp;
  const control = named ? screen.getAllByRole(role, { name: target }).at(-1) : target;
  if (control === undefined) {
    throw new Error('there is nothing to press');
  }
  return control;
}

/** Presses an element, or the control of that name: the last one, which is the one on top when a
 *  dialog says the same word as the page under it. */
export function press(target: Control, role = 'button'): void {
  fireEvent.click(controlOf(target, role));
}

/** Presses the page around the panel on top, which a screen reader is never told of. */
export function pressBesidePanel(): void {
  const around = webDocument()?.querySelectorAll('[aria-hidden="true"][tabindex="-1"]') ?? [];
  press(Array.from(around).at(-1));
}

/** Opens the select named `field` and takes `option`. */
export function choose(field: string | RegExp, option: string | RegExp): void {
  press(field, 'combobox');
  press(option, 'option');
}

/** Presses a key of the keyboard, or of a remote, on no control in particular. Answers whether
 *  the page may still act on it: `false` once a control kept it for itself. */
export function pressKey(key: string, times = 1): boolean {
  const page = webDocument();
  const left = Array.from({ length: times }, () => page && fireEvent.keyDown(page, { key }));
  return !left.includes(false);
}

/** Presses a key of a remote, and waits for what that sets going. */
export async function steer(key: string): Promise<void> {
  await act(() => Promise.resolve(pressKey(key)));
}
