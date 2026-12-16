// @vitest-environment jsdom

import { Button, Focusable, Text } from '@kromatv/ui/kit';
import { cleanup, render, screen } from '@testing-library/react';
import { isValidElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminLink, type AdminTarget } from '#admin/shared/platform/admin-platform';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';

afterEach(cleanup);

interface Handed {
  asChild?: boolean;
  onPress?: () => void;
  children?: ReactNode;
}

function recorder(): { handed: Handed; Control: (props: Readonly<Handed>) => null } {
  const handed: Handed = {};
  const Control = (props: Readonly<Handed>) => {
    Object.assign(handed, props);
    return null;
  };
  return { handed, Control };
}

function handedTo(target: AdminTarget, opened: AdminTarget[] = []): Handed {
  const { handed, Control } = recorder();
  render(
    <ConsoleStage opened={opened}>
      <AdminLink {...target}>
        <Control />
      </AdminLink>
    </ConsoleStage>,
  );
  return handed;
}

describe('a console link on the web', () => {
  it('makes its control an anchor the browser follows', () => {
    render(
      <ConsoleStage>
        <AdminLink to="/admin/history" search={{ user: 'u-7' }}>
          <Button label="History" />
        </AdminLink>
      </ConsoleStage>,
    );

    expect(screen.getByRole('link').getAttribute('href')).toBe('/admin/history?user=u-7');
  });

  it('keeps a control drawn from its state inside the anchor', () => {
    render(
      <ConsoleStage>
        <AdminLink to="/admin/backup">
          <Focusable label="Backup">
            {({ focused }) => <Text>{focused ? 'lit' : 'rest'}</Text>}
          </Focusable>
        </AdminLink>
      </ConsoleStage>,
    );

    expect(screen.getByRole('link').textContent).toBe('rest');
  });
});

describe('what a console link hands its control', () => {
  it('asks the control to render onto the shell link', () => {
    const handed = handedTo({ to: '/admin/updates' });

    expect(handed.asChild).toBe(true);
    expect(isValidElement(handed.children)).toBe(true);
  });

  it('opens the target from a press, where the control draws its own pressable', () => {
    const opened: AdminTarget[] = [];
    const handed = handedTo({ to: '/admin/updates', search: { from: 'dashboard' } }, opened);

    handed.onPress?.();

    expect(opened).toEqual([{ to: '/admin/updates', search: { from: 'dashboard' } }]);
  });

  it('lets the dialog holding it close before a press opens the target', () => {
    const opened: AdminTarget[] = [];
    const seen: number[] = [];
    const { handed, Control } = recorder();
    render(
      <ConsoleStage opened={opened}>
        <AdminLink
          to="/movies/$id"
          params={{ id: 'm-1' }}
          onFollow={() => seen.push(opened.length)}
        >
          <Control />
        </AdminLink>
      </ConsoleStage>,
    );

    handed.onPress?.();

    expect(seen).toEqual([0]);
    expect(opened).toEqual([{ to: '/movies/$id', params: { id: 'm-1' } }]);
  });
  it('shows the target in place, on a page that draws it itself', () => {
    const opened: AdminTarget[] = [];
    const shown: string[] = [];
    const { handed, Control } = recorder();
    render(
      <ConsoleStage opened={opened}>
        <AdminLink to="/admin/performance" onOpen={() => shown.push('drawer')}>
          <Control />
        </AdminLink>
      </ConsoleStage>,
    );

    handed.onPress?.();

    expect(shown).toEqual(['drawer']);
    expect(opened).toEqual([]);
  });
});

describe('a console link outside the console', () => {
  it('throws when it is followed, rather than going nowhere', () => {
    const { handed, Control } = recorder();
    render(
      <AdminLink to="/admin/updates">
        <Control />
      </AdminLink>,
    );

    expect(() => handed.onPress?.()).toThrow(/ConsoleProvider/);
  });
});
