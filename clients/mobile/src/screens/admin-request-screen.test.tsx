// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type ConsoleLayout, ConsoleLayoutContext } from '#mobile/lib/console-layout';

const asked = vi.hoisted(() => ({ id: 'req-1' }));

vi.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => <p>{`sent to ${href}`}</p>,
  useLocalSearchParams: () => asked,
}));
vi.mock('@kromatv/admin', () => ({
  RequestDetailScreen: ({ id }: { id: string }) => <p>{id}</p>,
}));
vi.mock('#mobile/components/console-screen.component', () => ({
  ConsoleScreen: ({ children, title }: { children: React.ReactNode; title: string }) => (
    <main aria-label={title}>{children}</main>
  ),
}));

const { default: AdminRequest } = await import('./admin-request-screen.component');

const open = (layout: ConsoleLayout) =>
  render(
    <ConsoleLayoutContext value={layout}>
      <AdminRequest />
    </ConsoleLayoutContext>,
  );

afterEach(() => {
  cleanup();
  asked.id = 'req-1';
});

describe('one request of the console', () => {
  it.each([
    ['stack', 'page'],
    ['split', 'bar'],
  ] as const)('laid out as a %s, says its name in the %s', (layout, place) => {
    open(layout);

    expect(screen.getByRole('main').getAttribute('aria-label')).toBe(place);
    expect(screen.getByText('req-1')).toBeTruthy();
  });

  it('goes back to the library for an address that names none', () => {
    asked.id = '';

    open('split');

    expect(screen.getByText('sent to /admin/monitoring')).toBeTruthy();
  });
});
