// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { setDocumentLanguage, watchSight, webDocument, webWindow } from './dom';

describe('webDocument', () => {
  it('is the document in a browser, and null where there is none', () => {
    expect(webDocument()).toBe(document);
    vi.stubGlobal('document', undefined);
    expect(webDocument()).toBeNull();
  });
});

describe('watchSight', () => {
  it('counts an element in sight from the very share it is asked for', () => {
    const seen: boolean[] = [];
    let look: ((ratio: number) => void) | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        constructor(told: (entries: { intersectionRatio: number }[]) => void) {
          look = (ratio) => told([{ intersectionRatio: ratio }]);
        }
      },
    );

    watchSight(document.createElement('div'), 0.3, (inSight) => seen.push(inSight));
    look?.(0.29);
    look?.(0.3);

    expect(seen).toEqual([false, true]);
  });

  it('never tells on an engine that cannot say, and is stopped all the same', () => {
    const told = vi.fn();

    watchSight(document.createElement('div'), 0.3, told)();

    expect(told).not.toHaveBeenCalled();
  });
});

describe('webWindow', () => {
  it('is the window in a browser', () => {
    expect(webWindow()).toBe(window);
  });

  it('is null where `window` exists but carries no DOM event API', () => {
    vi.stubGlobal('window', { document: {} });
    expect(webWindow()).toBeNull();
  });

  it('is null where there is no window at all', () => {
    vi.stubGlobal('window', undefined);
    expect(webWindow()).toBeNull();
  });
});

describe('setDocumentLanguage', () => {
  it('marks <html> with the language and the way it is written', () => {
    setDocumentLanguage('ar');

    expect([document.documentElement.lang, document.documentElement.dir]).toEqual(['ar', 'rtl']);
  });

  it('turns the page back left to right for a language written that way', () => {
    document.documentElement.dir = 'rtl';

    setDocumentLanguage('fr');

    expect(document.documentElement.dir).toBe('ltr');
  });

  it('does nothing where there is no document', () => {
    vi.stubGlobal('document', undefined);

    expect(() => setDocumentLanguage('ar')).not.toThrow();
  });
});
