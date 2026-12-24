// @vitest-environment jsdom
import { Badge } from '@kromatv/ui/kit/atoms/badge';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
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

const versions = () => screen.getAllByText(/^v0\.1\.\d+$/).map((badge) => badge.textContent);

const color = (badge: HTMLElement) => getComputedStyle(badge).color;

afterEach(cleanup);

describe('ModuleHistory', () => {
  it('shows the latest ten versions, and every one of them on request', () => {
    render(<ModuleHistory rows={rows(12)} />);
    const latest = versions();

    fireEvent.click(screen.getByRole('button', { name: 'Show all 12 versions' }));

    expect(latest).toHaveLength(10);
    expect(latest[0]).toBe('v0.1.12');
    expect(versions()).toHaveLength(12);
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });

  it('offers nothing more when every version is already shown', () => {
    render(<ModuleHistory rows={rows(10)} />);

    expect(versions()).toHaveLength(10);
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });

  it('says when a version came out and how big it is', () => {
    render(<ModuleHistory rows={[row('0.1.0')]} />);

    expect(screen.getByText('2026-03-01 · 1.5 MB')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Download' }).getAttribute('href')).toBe(
      'https://dl.test/0.1.0.kmod',
    );
  });

  it('marks the newest version alone', () => {
    render(
      <>
        <Badge tone="success">newest</Badge>
        <Badge tone="neutral">older</Badge>
        <ModuleHistory rows={rows(3)} />
      </>,
    );

    const colors = screen.getAllByText(/^v0\.1\.\d+$/).map(color);

    const older = color(screen.getByText('older'));
    expect(colors).toEqual([color(screen.getByText('newest')), older, older]);
  });

  it('gives the date the room left between the version and the download, on one line', () => {
    render(<ModuleHistory rows={[row('0.1.0')]} />);
    const line = screen.getByText('v0.1.0').parentElement?.parentElement?.parentElement;

    const cells = Array.from(line?.children ?? [], (cell) => getComputedStyle(cell));

    expect(cells.map((cell) => cell.flexShrink)).toEqual(['0', '1', '0']);
    expect(cells.map((cell) => cell.flexGrow)).toEqual(['0', '1', '0']);
    expect(cells[1]?.minWidth).toBe('0px');
    expect(getComputedStyle(screen.getByText(/^2026/)).whiteSpace).toBe('nowrap');
  });

  it('names the release when its date is unknown, without a download it cannot offer', () => {
    const bare = { publishedAt: undefined, url: undefined, size: undefined };
    render(<ModuleHistory rows={[row('0.1.0', bare)]} />);

    expect(screen.getByText('tv.kroma.vpn@0.1.0')).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('draws nothing for a module without a history', () => {
    const { container } = render(<ModuleHistory rows={[]} />);

    expect(container.textContent).toBe('');
  });
});
