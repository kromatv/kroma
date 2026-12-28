import { ICON_MAX_BYTES } from '@kromatv/registry';
import { expect, it } from 'vitest';
import { drawingOf } from './drawing';

it('takes a drawing out of its file, with the paint its root carried', () => {
  const file = `<?xml version="1.0"?><!-- made elsewhere -->
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 -2 24 28" fill="none" stroke="currentColor">
  <title>Bell</title><desc/><metadata><a/></metadata><!-- a line --><path d="M4 6h16"/>
</svg>`;

  expect(drawingOf(file, 'bell.svg')).toEqual({
    kind: 'drawing',
    name: 'bell.svg',
    body: '<g fill="none" stroke="currentColor"><path d="M4 6h16"/></g>',
    box: [0, -2, 24, 28],
  });
});

it.each([
  ['width="40px" height="20"', [0, 0, 40, 20]],
  ['viewBox="0,0,10,12"', [0, 0, 10, 12]],
  ['viewBox="0 0 0 0"', [0, 0, 24, 24]],
  ['', [0, 0, 24, 24]],
])('finds the plane of a file with %j', (attributes, box) => {
  const drawing = drawingOf(`<svg ${attributes}><path d="M0 0"/></svg>`, 'a.svg');

  expect(drawing.box).toEqual(box);
  expect(drawing.body).toBe('<path d="M0 0"/>');
});

it.each([
  ['words', 'a.svg is not an SVG drawing'],
  ['<svg><title>Empty</title></svg>', 'a.svg is not an SVG drawing'],
  ['<svg><script>go()</script></svg>', 'a.svg runs a script or loads a picture'],
  ['<svg><image href="https://a.example/b.png"/></svg>', 'a.svg runs a script or loads a picture'],
  [`<svg><path d="${'M0 0'.repeat(20_000)}"/></svg>`, 'a.svg is over 64 KB'],
])('refuses %.40s and says why', (file, reason) => {
  expect(() => drawingOf(file, 'a.svg')).toThrow(reason);
});

it.each(['<!<!-- a -->-- b -->', '<!-- never closed'])('leaves nothing of %s behind', (unseen) => {
  const drawing = drawingOf(`<svg><path d="M0 0"/>${unseen}</svg>`, 'a.svg');

  expect(drawing.body).toBe('<path d="M0 0"/>');
});

it('takes a file as large as an icon may be', () => {
  const file = '<svg fill="none"><path d="M0 0"/></svg>'.padEnd(ICON_MAX_BYTES, ' ');

  expect(drawingOf(file, 'a.svg').body).toBe('<g fill="none"><path d="M0 0"/></g>');
});

it('keeps references inside the drawing', () => {
  const drawing = drawingOf('<svg><use href="#a"/></svg>', 'a.svg');

  expect(drawing.body).toBe('<use href="#a"/>');
});
