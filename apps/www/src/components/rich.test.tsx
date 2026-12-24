// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Rich } from './rich.component';

vi.mock('#site/components/localized-link', () => ({
  L: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

afterEach(cleanup);

describe('Rich', () => {
  it('links the words in brackets to where the caller says', () => {
    const { container } = render(<Rich to="/docs">Read [the guide], then `docker run`.</Rich>);

    expect(screen.getByRole('link', { name: 'the guide' }).getAttribute('href')).toBe('/docs');
    expect(container.textContent).toBe('Read the guide, then docker run.');
    expect(screen.getByText('docker run').className).toContain('font-mono');
  });

  it('opens an address outside the site in a page of its own', () => {
    render(<Rich to="https://github.com/kromatv">See [the source] of `kroma`.</Rich>);

    const link = screen.getByRole('link', { name: 'the source' });
    expect(link.getAttribute('href')).toBe('https://github.com/kromatv');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('leaves them as words when there is nowhere to go', () => {
    const { container } = render(<Rich>Read [the guide] on *Linux*.</Rich>);

    expect(screen.queryByRole('link')).toBeNull();
    expect(container.textContent).toBe('Read the guide on Linux.');
    expect(screen.getByText('Linux').className).toBe('text-text');
    expect(screen.queryByText('the guide', { selector: 'span' })).toBeNull();
  });
});
