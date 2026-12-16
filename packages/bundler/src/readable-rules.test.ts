// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { readableRules } from './readable-rules';

const added: HTMLStyleElement[] = [];

afterEach(() => {
  added.splice(0).forEach((style) => style.remove());
});

function styleSheet(css: string): CSSStyleSheet {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  added.push(style);
  if (!style.sheet) {
    throw new Error('jsdom parsed no sheet');
  }
  return style.sheet;
}

describe('readableRules', () => {
  it('lists the rules of a sheet the page can read', () => {
    const sheet = styleSheet('.a{color:red}.b{color:blue}');

    const rules = readableRules(sheet);

    expect(rules.map((rule) => rule.cssText.split(' ')[0])).toEqual(['.a', '.b']);
  });

  it('answers no rule for a sheet that refuses to be read', () => {
    const sheet = styleSheet('.a{color:red}');
    Object.defineProperty(sheet, 'cssRules', {
      get() {
        throw new DOMException('cross-origin', 'SecurityError');
      },
    });

    expect(readableRules(sheet)).toEqual([]);
  });
});
