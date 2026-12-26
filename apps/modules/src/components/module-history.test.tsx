import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { VersionRow } from '#site/lib/history';
import { ModuleHistory } from './module-history.component.tsx';

const row = (version: string, over: Partial<VersionRow> = {}): VersionRow => ({
  version,
  tag: `tv.kroma.vpn@${version}`,
  publishedAt: '2026-03-01T09:30:00Z',
  url: `https://dl.test/${version}.kmod`,
  size: 1_572_864,
  ...over,
});

const rows = (count: number) => Array.from({ length: count }, (_, i) => row(`0.1.${count - i}`));

const versions = () => screen.getAllByText(/^0\.1\.\d+$/).map((label) => label.textContent);

describe('ModuleHistory', () => {
  it('shows the latest five versions, and every one of them on request', () => {
    render(<ModuleHistory rows={rows(12)} />);
    const latest = versions();

    fireEvent.click(screen.getByRole('button', { name: 'See all 12' }));

    expect(latest).toEqual(['0.1.12', '0.1.11', '0.1.10', '0.1.9', '0.1.8']);
    expect(versions()).toHaveLength(12);
    expect(screen.queryByRole('button', { name: /See all/ })).toBeNull();
  });

  it('offers nothing more when every version is already shown', () => {
    render(<ModuleHistory rows={rows(5)} />);

    expect(versions()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: /See all/ })).toBeNull();
  });

  it('says when a version came out and how big it is, and hands it over', () => {
    render(<ModuleHistory rows={[row('0.1.0')]} />);

    expect(screen.getByText('March 1, 2026 · 1.5 MB')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Download 0.1.0' }).getAttribute('href')).toBe(
      'https://dl.test/0.1.0.kmod',
    );
  });

  it('keeps a version nothing is known of, without a download it cannot offer', () => {
    const bare = { publishedAt: undefined, url: undefined, size: undefined };
    render(<ModuleHistory rows={[row('0.1.0', bare)]} />);

    expect(versions()).toEqual(['0.1.0']);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('draws nothing for a module without a history', () => {
    const { container } = render(<ModuleHistory rows={[]} />);

    expect(container.textContent).toBe('');
  });
});
