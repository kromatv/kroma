const NATIVE = 'a[href],button,input,select,textarea';
const CONTROL = `${NATIVE},[tabindex]`;

/** Whether an element of the page can be given the focus back. */
export function canFocus(node: Element | null): node is HTMLElement {
  return node !== null && 'focus' in node;
}

/** Whether `node` is a stop of its own, rather than a box a browser lets take
 *  the focus because it scrolls. */
export function claimsFocus(node: Element): boolean {
  return node.hasAttribute('tabindex') || node.matches(NATIVE);
}

function isOff(node: HTMLElement): boolean {
  return node.hasAttribute('disabled') || node.getAttribute('aria-disabled') === 'true';
}

const comesLast = (node: HTMLElement) => node.closest('[data-last-to-focus]') !== null;

/** The first control in `panel` that Tab would stop at, and the close button
 *  its header was given only where there is no other. */
export function firstControl(panel: HTMLElement): HTMLElement | null {
  const nodes = [...panel.querySelectorAll<HTMLElement>(CONTROL)];
  const stops = nodes.filter((node) => !isOff(node) && node.tabIndex >= 0);
  return stops.find((node) => !comesLast(node)) ?? stops[0] ?? null;
}
