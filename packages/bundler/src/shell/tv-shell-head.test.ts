import { expect, it } from 'vitest';
import { tvShellHead } from './tv-shell-head';

it('paints the ground of a shell from the end of its head, before any script loads', () => {
  const html = tvShellHead().transformIndexHtml('<head><title>K</title></head><body></body>');

  expect(html).toMatch(
    /^<head><title>K<\/title>[^]*background: #0a0a0c[^]*<\/head><body><\/body>$/,
  );
});
