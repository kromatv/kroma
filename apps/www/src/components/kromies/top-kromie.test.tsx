// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TopKromie } from './top-kromie.component';

vi.mock('#site/components/kromies/live-kromie.component', () => ({
  LiveKromie: ({ plays }: { plays: string }) => <p>live {plays}</p>,
}));

const asksFor = (what: 'stillness' | 'motion') =>
  vi.stubGlobal('matchMedia', () => ({ matches: what === 'stillness' }));

afterEach(() => vi.unstubAllGlobals());

describe('TopKromie', () => {
  it('is a picture on the page the server sends', () => {
    const page = renderToString(<TopKromie plays="lost" />);

    expect(page).toContain('live/lost.webp');
  });

  it('comes alive once the page has hydrated', async () => {
    asksFor('motion');

    render(<TopKromie plays="think" />);

    expect(await screen.findByText('live think')).toBeTruthy();
  });

  it('stays a picture for a reader who asked for less motion', () => {
    asksFor('stillness');

    const { container } = render(<TopKromie plays="think" />);

    expect(container.querySelector('img')?.src).toContain('live/think.webp');
    expect(screen.queryByText('live think')).toBeNull();
  });
});
