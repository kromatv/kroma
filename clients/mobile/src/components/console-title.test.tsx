// @vitest-environment jsdom

import { AdminContext } from '@kromatv/admin';
import { ServerInfo } from '@kromatv/client/media';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleTitle } from './console-title.component';

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const ATTIC = ServerInfo.parse({
  name: 'Attic',
  hostname: 'attic.local',
  version: '1.4.0',
  uptimeSec: 3600,
  online: true,
  sessions: 2,
});

const NAMED = { serverInfo: ATTIC };

afterEach(cleanup);

describe('<ConsoleTitle>', () => {
  it('names the server the console runs under its title', () => {
    render(
      <AdminContext value={NAMED}>
        <ConsoleTitle />
      </AdminContext>,
    );

    expect(screen.getByText('nav.server')).toBeTruthy();
    expect(screen.getByText('Attic')).toBeTruthy();
  });

  it('stands alone until the server answers', () => {
    const view = render(<ConsoleTitle />);

    expect(view.container.textContent).toBe('nav.server');
  });
});
