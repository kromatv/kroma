import { expect, it } from 'vitest';
import { isStillSvg } from './icon-rules.ts';

it.each([
  '<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>',
  '  <?xml version="1.0"?>\n<svg><use href="#glyph"/></svg>',
])('accepts %s', (svg) => {
  expect(isStillSvg(svg)).toBe(true);
});

it.each([
  'words',
  '<html><svg/></html>',
  '<svg><script>go()</script></svg>',
  '<svg><foreignObject/></svg>',
  '<svg onload="go()"/>',
  '<svg><a href="javascript:go()"/></svg>',
  '<svg><image href="https://a.example/a.png"/></svg>',
  '<svg><image xlink:href=data:image/png;base64,AA/></svg>',
])('refuses %s', (svg) => {
  expect(isStillSvg(svg)).toBe(false);
});
