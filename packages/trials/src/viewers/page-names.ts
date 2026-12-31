import type { Thing } from '../apps/phone';

/** What to look for in a page: the elements a person can press, and a name to match. */
export interface Named {
  readonly selector: string;
  readonly source: string;
}

/** The names of what a person can press, as they show. Runs in the page. */
export function listNames(selector: string): string[] {
  return [...document.querySelectorAll(selector)].flatMap((element) => {
    const shown = element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const name = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
    return shown && name !== '' ? [name] : [];
  });
}

/** The names of what a person can press, with their places in the window. Runs in the page. */
export function listPlaces(selector: string): Thing[] {
  return [...document.querySelectorAll(selector)].flatMap((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const shown = element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const name = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
    return shown && name !== '' ? [{ name, place: { x, y, width, height } }] : [];
  });
}

/** The first element shown whose name matches. Runs in the page. */
export function findByName({ selector, source }: Named): Element | null {
  const wanted = new RegExp(source);
  const all = [...document.querySelectorAll(selector)];
  return (
    all.find((element) => {
      const shown = element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      return (
        shown &&
        wanted.test((element.getAttribute('aria-label') ?? element.textContent ?? '').trim())
      );
    }) ?? null
  );
}
