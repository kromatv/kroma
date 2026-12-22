// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LinkRows } from './link-rows.component';

vi.mock('#site/lib/i18n', () => ({
  useLang: () => 'fr',
  localizePath: (path: string, lang: string) => `/${lang}${path}`,
}));

afterEach(cleanup);

describe('LinkRows', () => {
  it('keeps the language of a page and opens another site in its own tab', () => {
    render(
      <LinkRows
        rows={[
          { href: '/docs', title: 'Guides', description: 'How to install it.' },
          { href: 'https://github.com/x', title: 'Issues', description: 'What is broken.' },
          { href: 'mailto:a@kroma.tv', title: 'Email', description: 'Write to us.' },
        ]}
      />,
    );
    const [guides, issues, email] = screen.getAllByRole('link');

    expect(guides?.getAttribute('href')).toBe('/fr/docs');
    expect(guides?.hasAttribute('target')).toBe(false);
    expect(issues?.getAttribute('target')).toBe('_blank');
    expect(issues?.getAttribute('rel')).toBe('noreferrer noopener');
    expect(email?.getAttribute('href')).toBe('mailto:a@kroma.tv');
  });
});
