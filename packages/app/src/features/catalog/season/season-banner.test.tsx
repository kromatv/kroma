import { expect, it } from 'vitest';
import { drawInShell } from '../home/home-shell.fixture';
import { SeasonBanner } from './season-banner.component';

it('asks the signed-in server for the banner, near the width it is drawn at', () => {
  const { container } = drawInShell(<SeasonBanner url="/api/images/banner.webp" />);

  const src = container.querySelector('img')?.getAttribute('src');
  expect(src).toBe('https://nas.test/api/images/banner.webp?w=780');
});
