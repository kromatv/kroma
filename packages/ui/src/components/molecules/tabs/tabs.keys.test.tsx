import { act, fireEvent, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { DirectionRoot } from '#ui/lib/language/direction-root.component';
import { onScreen, wearsRing } from '#ui/testing';
import { Tabs, type TabsRootProps } from './tabs.component';

const render = (ui: ReactElement, options?: { remote?: boolean }) =>
  renderRaw(onScreen(ui, options));

function Settings(props: Readonly<Omit<TabsRootProps, 'children'>>) {
  return (
    <Tabs.Root label="Settings" {...props}>
      <Tabs.List>
        <Tabs.Item value="account">
          <Tabs.Label>Account</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="password" disabled>
          <Tabs.Label>Password</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="notifications">
          <Tabs.Label>Notifications</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="security">
          <Tabs.Label>Security</Tabs.Label>
        </Tabs.Item>
      </Tabs.List>
    </Tabs.Root>
  );
}

const tab = (name: string) => screen.getByRole('tab', { name });

const selected = () =>
  screen.getAllByRole('tab').find((each) => each.getAttribute('aria-selected') === 'true')
    ?.textContent;

const key = (name: string) =>
  fireEvent.keyDown(screen.getByRole('tablist', { name: 'Settings' }), { key: name });

function press(name: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
  });
}

describe('the arrow keys on a tablist', () => {
  it('select the next tab, stepping over a disabled one', () => {
    render(<Settings />);

    key('ArrowRight');

    expect(selected()).toBe('Notifications');
  });

  it('take the focus with the selection', () => {
    render(<Settings />);

    key('ArrowRight');

    expect(document.activeElement).toBe(tab('Notifications'));
  });

  it.each([
    ['security', 'ArrowRight', 'Security'],
    ['account', 'ArrowLeft', 'Account'],
  ])('stay on %s under %s rather than wrapping round', (value, arrow, kept) => {
    render(<Settings defaultValue={value} />);

    key(arrow);

    expect(selected()).toBe(kept);
  });

  it('step forward on the left arrow in a language written right to left', () => {
    render(
      <DirectionRoot locale="ar">
        <Settings />
      </DirectionRoot>,
    );

    key('ArrowLeft');

    expect(selected()).toBe('Notifications');
  });

  it('jump to the last tab on End and back to the first on Home', () => {
    render(<Settings defaultValue="notifications" />);

    key('End');
    const atEnd = selected();
    key('Home');

    expect([atEnd, selected()]).toEqual(['Security', 'Account']);
  });

  it('walk a vertical list with up and down, and leave left and right alone', () => {
    render(<Settings orientation="vertical" />);

    key('ArrowRight');
    const across = selected();
    key('ArrowDown');

    expect([across, selected()]).toEqual(['Account', 'Notifications']);
  });
});

describe('a tablist under a remote', () => {
  it('selects the tab the focus moves onto', () => {
    render(<Settings />, { remote: true });
    press('ArrowRight');

    press('ArrowRight');

    expect(selected()).toBe('Notifications');
  });

  it('keeps the tab the focus rests on when OK is pressed', () => {
    render(<Settings />, { remote: true });
    press('ArrowRight');
    press('ArrowRight');

    press('Enter');

    expect(selected()).toBe('Notifications');
  });

  it('enters the list on the selected tab, so moving into it never turns the page', () => {
    render(
      <>
        <Button label="Above" autoFocus onPress={() => {}} />
        <Settings defaultValue="security" />
      </>,
      { remote: true },
    );

    press('ArrowDown');

    expect(selected()).toBe('Security');
    expect(wearsRing(tab('Security'))).toBe(true);
  });

  it('walks a vertical list with down', () => {
    render(<Settings orientation="vertical" />, { remote: true });
    press('ArrowDown');

    press('ArrowDown');

    expect(selected()).toBe('Notifications');
  });
});
