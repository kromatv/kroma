// @vitest-environment jsdom

import { Resizable, sv, Text } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { layoutFor } from '../layout';
import type { PlayRunner } from '../play/play';
import { type Story, story } from '../story/story';
import { Panel } from './panel.component';

const DESK = layoutFor(1440, 900);
const LAPTOP = layoutFor(1000, 700);
const PHONE = layoutFor(390, 844);

const IDLE: PlayRunner = {
  status: 'pending',
  steps: [],
  stage: () => undefined,
  replay: () => undefined,
  playable: false,
};

const PLAYED: PlayRunner = {
  ...IDLE,
  status: 'passed',
  playable: true,
  steps: [{ id: 0, label: 'opens the menu', depth: 0, status: 'passed' }],
};

const tones = sv({ base: {}, variants: { tone: { neutral: {}, danger: {} } } });

const BUTTON: Story = {
  ...story({
    name: 'Button',
    group: 'Actions',
    variants: tones,
    args: { label: 'Play' },
    render: () => null,
  }),
  props: [{ props: [{ name: 'busy', type: 'boolean', optional: true }] }],
};

const LOGO = story({ name: 'Logo', group: 'Foundations', render: () => null });

afterEach(cleanup);

type PanelProps = Parameters<typeof Panel>[0];

function inspector(props: Partial<PanelProps>) {
  return onScreen(
    <Resizable.Root orientation="vertical">
      <Resizable.Panel>
        <Text>the canvas</Text>
      </Resizable.Panel>
      <Resizable.Handle label="Resize" />
      <Resizable.Panel defaultSize={50} minSize={30} collapsible collapsedSize={10}>
        <Panel
          story={BUTTON}
          args={{ label: 'Play', tone: 'neutral' }}
          onChange={vi.fn()}
          onReset={vi.fn()}
          showControls
          showReset
          run={IDLE}
          layout={DESK}
          {...props}
        />
      </Resizable.Panel>
    </Resizable.Root>,
  );
}

function press(name: string): void {
  fireEvent.click(screen.getByRole('button', { name }));
}

const shown = (name: string) => screen.queryByRole('button', { name }) !== null;

describe('the tabs of the inspector', () => {
  it('opens on the controls, and counts what each tab holds', () => {
    render(inspector({ run: PLAYED }));

    expect(screen.getByRole('button', { name: 'Controls' }).textContent).toBe('Controls2');
    expect(screen.getByRole('button', { name: 'Interactions' }).textContent).toBe('Interactions1');
    expect(screen.getByRole('button', { name: 'Props' }).textContent).toBe('Props1');
    expect(shown('Reset')).toBe(true);
  });

  it('shows what the pressed tab holds', () => {
    render(inspector({ run: PLAYED }));

    press('Interactions');
    expect(screen.getByText('opens the menu')).toBeTruthy();
    expect(shown('Reset')).toBe(false);

    press('Props');
    expect(screen.getByText('busy')).toBeTruthy();
    expect(screen.queryByText('opens the menu')).toBeNull();
  });

  it('leaves out a tab with nothing in it', () => {
    render(inspector({ showControls: false }));

    expect(shown('Controls')).toBe(false);
    expect(shown('Interactions')).toBe(false);
    expect(screen.getByText('busy')).toBeTruthy();
  });

  it('says so when a story has no tab at all', () => {
    render(inspector({ story: LOGO, args: {} }));

    expect(screen.getByText('This story has nothing to adjust.')).toBeTruthy();
  });

  it('comes back to the tab the reader picked, once a story has it again', () => {
    const { rerender } = render(inspector({}));
    press('Props');

    rerender(inspector({ story: LOGO, args: {} }));
    expect(screen.queryByText('busy')).toBeNull();
    rerender(inspector({}));

    expect(screen.getByText('busy')).toBeTruthy();
  });

  it('replays the interactions on request', () => {
    const replay = vi.fn();
    render(inspector({ run: { ...PLAYED, replay } }));

    press('Interactions');
    press('Replay');

    expect(replay).toHaveBeenCalledTimes(1);
  });
});

describe('the controls of the inspector', () => {
  it('hands over what was changed, and the reset', () => {
    const onChange = vi.fn();
    const onReset = vi.fn();
    render(inspector({ onChange, onReset }));

    press('danger');
    press('Reset');

    expect(onChange).toHaveBeenCalledWith('tone', 'danger');
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('offers no reset where there is nothing to put back', () => {
    render(inspector({ showReset: false }));

    expect(shown('danger')).toBe(true);
    expect(shown('Reset')).toBe(false);
  });
});

describe('the inspector docked under the canvas', () => {
  it('shuts to its tabs on a phone, and opens again', () => {
    render(inspector({ layout: PHONE }));
    expect(shown('danger')).toBe(true);

    press('Hide the inspector');
    expect(shown('danger')).toBe(false);
    expect(shown('Controls')).toBe(true);

    press('Show the inspector');
    expect(shown('danger')).toBe(true);
  });

  it('opens on the tab pressed while it was shut', () => {
    render(inspector({ layout: PHONE }));
    press('Hide the inspector');

    press('Props');

    expect(screen.getByText('busy')).toBeTruthy();
    expect(shown('Hide the inspector')).toBe(true);
  });

  it('never shuts where the window has room for it', () => {
    render(inspector({ layout: LAPTOP }));

    expect(shown('Hide the inspector')).toBe(false);
    expect(shown('danger')).toBe(true);
  });
});
