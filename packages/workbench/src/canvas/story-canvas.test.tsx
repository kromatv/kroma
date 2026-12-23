// @vitest-environment jsdom

import { sv, Text } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { layoutFor } from '../layout';
import type { PlayRunner } from '../play/play';
import type { View } from '../router/view';
import { type Story, story } from '../story/story';
import { useStageView } from './stage-view.hook';
import { StoryCanvas } from './story-canvas.component';

const DESK = layoutFor(1440, 900);
const PHONE = layoutFor(390, 844);

const IDLE: PlayRunner = {
  status: 'pending',
  steps: [],
  stage: () => undefined,
  replay: () => undefined,
  playable: false,
};

const tones = sv({ base: {}, variants: { tone: { neutral: {}, danger: {} } } });

const CHIP: Story = {
  ...story({
    name: 'Chip',
    group: 'Actions',
    variants: tones,
    args: { label: 'HDR' },
    render: ({ label }) => <Text>{`the ${label} chip`}</Text>,
    scenes: [
      {
        name: 'A row',
        docs: 'Three of them.',
        render: ({ label }) => <Text>{`a row of ${label}`}</Text>,
      },
    ],
  }),
  docs: () => <Text>How to use a chip.</Text>,
  demos: [{ name: 'Filters', code: '<Filters />', render: () => <Text>a filter bar</Text> }],
};

interface HostProps {
  view: View;
  layout?: typeof DESK;
  onView?: (next: View) => void;
}

function Host({ view, layout = DESK, onView = vi.fn() }: Readonly<HostProps>) {
  const stage = useStageView(CHIP);
  return (
    <StoryCanvas
      story={CHIP}
      view={view}
      onView={onView}
      args={{ label: '4K', tone: 'danger' }}
      run={IDLE}
      stage={stage}
      layout={layout}
    />
  );
}

const show = (props: HostProps) => render(onScreen(<Host {...props} />));
const shown = (name: string) => screen.queryByRole('button', { name }) !== null;

afterEach(cleanup);

describe('StoryCanvas', () => {
  it('draws the story with the args it is given, under its name', () => {
    show({ view: 'preview' });

    expect(screen.getByText('the 4K chip')).toBeTruthy();
    expect(screen.getByText('Chip')).toBeTruthy();
    expect(screen.getByText('Actions')).toBeTruthy();
  });

  it('draws a scene under what it says of itself', () => {
    show({ view: 'scene:0' });

    expect(screen.getByText('a row of 4K')).toBeTruthy();
    expect(screen.getByText('Three of them.')).toBeTruthy();
  });

  it('draws every variant on the matrix, which has no code', () => {
    show({ view: 'matrix' });

    expect(screen.getAllByText('the 4K chip')).toHaveLength(2);
    expect(shown('Show code')).toBe(false);
  });

  it('gives the document the canvas, with no stage and no second title', () => {
    show({ view: 'docs' });

    expect(screen.getByText('How to use a chip.')).toBeTruthy();
    expect(screen.queryByText('the 4K chip')).toBeNull();
    expect(screen.getAllByText('Chip')).toHaveLength(1);
  });

  it('asks for the view whose tab is pressed', () => {
    const onView = vi.fn();
    show({ view: 'preview', onView });

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));

    expect(onView).toHaveBeenCalledWith('demo:0');
  });
});

describe('the code under the stage', () => {
  it('stays shut under a preview until it is asked for', () => {
    const { container } = show({ view: 'preview' });
    expect(container.textContent).not.toContain('tone="danger"');

    fireEvent.click(screen.getByRole('button', { name: 'Show code' }));

    expect(container.textContent).toContain('tone="danger"');
    expect(shown('Hide code')).toBe(true);
  });

  it('is open under a worked example, except on a phone', () => {
    show({ view: 'demo:0' });
    expect(screen.getByText('a filter bar')).toBeTruthy();
    expect(shown('Hide code')).toBe(true);
    cleanup();

    show({ view: 'demo:0', layout: PHONE });
    expect(shown('Show code')).toBe(true);
  });
});
