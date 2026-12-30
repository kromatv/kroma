import { metadata } from '@kromatv/client/test';
import { KitProvider } from '@kromatv/ui/kit';
import { screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { drawInShell } from './home-shell.fixture';
import { HomeOpening } from './opening/home-opening.component';
import { movieEntry, rowsOf } from './row-entry.fixture';
import { TitleName } from './title-name.component';

const heat = movieEntry('itm_1', 'Heat', { metadata: metadata({ logoUrl: '/api/images/h.png' }) });

const drawOnPaper = (ui: ReactElement) =>
  drawInShell(<KitProvider config={{ ground: 'light' }}>{ui}</KitProvider>);

const logo = () => screen.getByRole('img', { name: 'Heat' }).getAttribute('src');

describe('TitleName', () => {
  it('asks for a logo that reads on a light page, where the picture melts into it', () => {
    drawOnPaper(<TitleName entry={heat} variant="h1" width={200} height={60} tone="page" />);

    expect(logo()).toContain('on=light');
  });

  it('asks for a logo that reads on a darkened picture, whatever the page', () => {
    drawOnPaper(<TitleName entry={heat} variant="h1" width={200} height={60} />);

    expect(logo()).toContain('on=dark');
  });

  it('follows the page in the opening of the home', () => {
    drawOnPaper(<HomeOpening entries={rowsOf(heat)} resumable={[]} />);

    expect(logo()).toContain('on=light');
  });
});
