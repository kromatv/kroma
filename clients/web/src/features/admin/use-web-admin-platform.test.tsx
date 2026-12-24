// @vitest-environment jsdom
import type { CurrentLink } from '@kromatv/admin';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NOWHERE, showPages } from '#web/shared/lib/navigation/memory-router.fixture';
import { useWebAdminPlatform } from '#web/features/admin/use-web-admin-platform.hook';

afterEach(cleanup);

function Probe({ link }: Readonly<{ link: CurrentLink }>) {
  const { Current } = useWebAdminPlatform();
  return (
    <Current link={link}>
      {(current) => <output>{current ? 'current' : 'elsewhere'}</output>}
    </Current>
  );
}

async function at(path: string, link: CurrentLink) {
  await showPages(NOWHERE, { at: path, frame: () => <Probe link={link} /> });
  return (await screen.findByRole('status')).textContent;
}

describe('the page the web console is showing', () => {
  it('is the route the browser is on', async () => {
    expect(await at('/admin/users', { to: '/admin/users' })).toBe('current');
  });

  it('takes in a page under it', async () => {
    expect(await at('/admin/modules/tv.kroma.vpn', { to: '/admin/modules' })).toBe('current');
  });

  it('keeps an exact link to its own page', async () => {
    expect(await at('/admin/logs', { to: '/admin', exact: true })).toBe('elsewhere');
  });

  it("names a module's page by its path", async () => {
    const link: CurrentLink = { to: '/admin/$', params: { _splat: 'downloads' } };

    expect(await at('/admin/downloads', link)).toBe('current');
  });

  it('is not another page', async () => {
    expect(await at('/admin/jobs', { to: '/admin/users' })).toBe('elsewhere');
  });
});
