import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { filmsByHand } from '#site/components/cinema/films.fixture';
import { deviceByHand } from '#site/lib/device.fixture';
import { picture } from '#site/lib/pictures';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';
import { DeviceScene } from './device-scene.component';
import type { LiveStageProps } from './live-stage.component';

function FakeStage({ stage, begin, onArrive }: Readonly<LiveStageProps>) {
  useEffect(() => begin(), [begin]);
  useEffect(() => onArrive(stage), [stage, onArrive]);
  return <p>{`live: ${stage}`}</p>;
}

vi.mock('#site/components/download/stage/live-stage.component', () => ({ LiveStage: FakeStage }));

const still = () => document.querySelector('img')?.getAttribute('src');

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  deviceByHand();
  filmsByHand();
});

describe('DeviceScene', () => {
  it('shows a picture until the reader is near, then the live scene', async () => {
    const watcher = watchByHand();
    render(<DeviceScene stage="laptop" />);
    expect(still()).toBe(picture('stage-laptop'));
    expect(screen.queryByText('live: laptop')).toBeNull();

    act(() => watcher.enter());

    expect(await screen.findByText('live: laptop')).toBeDefined();
  });

  it('changes the picture with the device', async () => {
    watchByHand();
    const { rerender } = render(<DeviceScene stage="laptop" />);

    rerender(<DeviceScene stage="disks" />);

    await vi.waitFor(() => expect(still()).toBe(picture('stage-disks')));
  });

  it('lets the reader stop the film, and names it', async () => {
    const watcher = watchByHand();
    render(<DeviceScene stage="television" />);
    expect(screen.getByText('Spring')).toBeDefined();
    act(() => watcher.enter());

    fireEvent.click(await screen.findByRole('button', { name: m.home_hero_pause() }));

    expect(await screen.findByRole('button', { name: m.home_hero_play() })).toBeDefined();
  });

  it.each([
    ['handheld', 1],
    ['server', 0],
  ] as const)('says whose films are on it when it only shows some: %s', (stage, credits) => {
    watchByHand();

    render(<DeviceScene stage={stage} />);

    expect(screen.queryAllByText(m.home_hero_credit())).toHaveLength(credits);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
