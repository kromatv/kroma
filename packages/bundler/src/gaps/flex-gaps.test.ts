// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flexGaps } from './flex-gaps';

const settled = () => new Promise((resolve) => setTimeout(resolve, 50));
const styleOfEngine = () => Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'style');
const undo: Array<() => void> = [];

afterEach(() => {
  undo.splice(0).forEach((step) => step());
});

describe('flexGaps', () => {
  it('spaces an inline gap on an engine whose flexbox has none', async () => {
    undo.push(flexGaps(document));
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.flexDirection = 'row';
    row.append(document.createElement('div'), document.createElement('div'));
    document.body.appendChild(row);

    row.style.gap = '12px';
    await settled();

    expect(row.hasAttribute('data-kroma-gap')).toBe(true);
  });

  it('puts the engine back once disposed', () => {
    const before = styleOfEngine();

    flexGaps(document)();

    expect(styleOfEngine()).toEqual(before);
  });

  it('leaves an engine alone whose flexbox reads the gap', () => {
    const before = styleOfEngine();
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(1);

    const stop = flexGaps(document);

    expect(styleOfEngine()).toEqual(before);
    stop();
  });
});
