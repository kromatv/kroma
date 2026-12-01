import { describe, expect, it } from 'vitest';
import { safeIcon } from './community-icon';

const svg = (markup: string) => `data:image/svg+xml;base64,${btoa(markup)}`;
const png = (bytes: string) => `data:image/png;base64,${btoa(bytes)}`;

describe('safeIcon', () => {
  it('keeps a plain SVG and one that points inside itself', () => {
    const icons = [
      svg('<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'),
      svg(
        '<?xml version="1.0"?>\n<svg><defs><linearGradient id="g"/></defs><use href="#g"/></svg>',
      ),
    ];

    expect(icons.map(safeIcon)).toEqual(icons);
  });

  it('drops an SVG that runs a script, a handler or a link', () => {
    const icons = [
      '<svg><script>alert(1)</script></svg>',
      '<svg onload="alert(1)"></svg>',
      '<svg><a href="javascript:alert(1)"><path/></a></svg>',
      '<svg><foreignObject><iframe/></foreignObject></svg>',
    ].map(svg);

    expect(icons.map(safeIcon)).toEqual([null, null, null, null]);
  });

  it('drops an SVG that loads anything from outside itself', () => {
    const icons = [
      '<svg><image href="https://tracker.test/pixel.png"/></svg>',
      '<svg><use xlink:href="https://evil.test/sprite.svg#a"/></svg>',
    ].map(svg);

    expect(icons.map(safeIcon)).toEqual([null, null]);
  });

  it('keeps a PNG and drops bytes that only claim to be one', () => {
    const real = png('\x89PNG\r\n\x1a\nrest');

    expect([safeIcon(real), safeIcon(png('<svg/>'))]).toEqual([real, null]);
  });

  it('drops an icon larger than 64 KB, a broken payload and anything not inline', () => {
    const icons = [
      svg(`<svg>${' '.repeat(64 * 1024)}</svg>`),
      'data:image/svg+xml;base64,%%%',
      'https://acme.test/icon.svg',
      'data:text/html;base64,PHNjcmlwdD4=',
      undefined,
    ];

    expect(icons.map(safeIcon)).toEqual([null, null, null, null, null]);
  });
});
