// @vitest-environment jsdom

import { cleanup, fireEvent, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { onScreen } from '#ui/testing';
import { Tabs, type TabsRootProps } from './tabs.component';

const render = (ui: ReactElement) => renderRaw(onScreen(ui));

afterEach(cleanup);

function Account(props: Readonly<Omit<TabsRootProps, 'children'>>) {
  return (
    <Tabs.Root label="Account" {...props}>
      <Tabs.List variant="line">
        <Tabs.Item value="profile">
          <Tabs.Label>Profile</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="password">
          <Tabs.Label>Password</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="code" icon="code" label="Code" />
      </Tabs.List>
      <Tabs.Panel value="profile">
        <Text>Make changes to your profile here.</Text>
      </Tabs.Panel>
      <Tabs.Panel value="password">
        <Text>Change your password here.</Text>
      </Tabs.Panel>
    </Tabs.Root>
  );
}

const tab = (name: string) => screen.getByRole('tab', { name });

describe('Tabs', () => {
  it('is a named tablist whose tabs say which one is selected', () => {
    render(<Account defaultValue="password" />);

    expect(screen.getByRole('tablist', { name: 'Account' })).toBeTruthy();
    expect(tab('Profile').getAttribute('aria-selected')).toBe('false');
    expect(tab('Password').getAttribute('aria-selected')).toBe('true');
  });

  it('draws only the selected panel, named after its tab', () => {
    render(<Account defaultValue="password" />);

    expect(screen.getByRole('tabpanel', { name: 'Password' })).toBeTruthy();
    expect(screen.queryByText('Make changes to your profile here.')).toBeNull();
  });

  it('shows the first tab when no value names one', () => {
    render(<Account />);

    expect(tab('Profile').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Make changes to your profile here.')).toBeTruthy();
  });

  it('selects a tab on a press', () => {
    render(<Account />);

    fireEvent.click(tab('Password'));

    expect(screen.getByText('Change your password here.')).toBeTruthy();
  });

  it('asks through onValueChange and waits for the prop when the value is owned', () => {
    const onValueChange = vi.fn();
    render(<Account value="profile" onValueChange={onValueChange} />);

    fireEvent.click(tab('Password'));

    expect(onValueChange).toHaveBeenCalledWith(
      'password',
      expect.objectContaining({ reason: 'select' }),
    );
    expect(tab('Profile').getAttribute('aria-selected')).toBe('true');
  });

  it('names a glyph-only tab by its label', () => {
    render(<Account defaultValue="code" />);

    expect(tab('Code').getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('Code')).toBeNull();
  });

  it('is one Tab stop, which is the tab that is selected', () => {
    render(<Account defaultValue="password" />);

    const stops = screen.getAllByRole('tab').map((each) => each.getAttribute('tabindex'));

    expect(stops).toEqual(['-1', '0', '-1']);
  });

  it('tells a developer about a tab the Root cannot see, and still selects it on a press', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <Tabs.Root label="Account">
        <Box>
          <Tabs.List>
            <Tabs.Item value="profile" label="Profile" />
            <Tabs.Item value="password" label="Password" />
          </Tabs.List>
        </Box>
      </Tabs.Root>,
    );

    fireEvent.click(tab('Password'));

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('<Tabs.Item value="profile"> is not a direct child'),
    );
    expect(tab('Password').getAttribute('aria-selected')).toBe('true');
  });

  it('names the part that was rendered outside its Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Tabs.Panel value="profile" />)).toThrow(
      '<Tabs.Panel> must be used inside <Tabs.Root>',
    );
  });

  it('names the tab that was rendered outside its List', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() =>
      render(
        <Tabs.Root>
          <Tabs.Item value="profile" label="Profile" />
        </Tabs.Root>,
      ),
    ).toThrow('<Tabs.Item> must be used inside <Tabs.List>');
  });
});
