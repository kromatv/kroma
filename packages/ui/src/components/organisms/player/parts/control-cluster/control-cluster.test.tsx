// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chromeMetrics } from '#ui/components/organisms/player/lib/metrics';
import { controlOrder } from '#ui/components/organisms/player/lib/nav';
import { TV_FLAGS, WEB_FLAGS } from '#ui/components/organisms/player/types';
import { I18nProvider } from '#ui/services/i18n';
import { contentRoot } from '#ui/testing';
import { ControlCluster, type ControlClusterProps } from './control-cluster.component';

afterEach(cleanup);

const speaker = () => screen.getByLabelText('Mute').querySelector('svg')?.innerHTML;

function narrowRow(over: Partial<ControlClusterProps> = {}) {
  const metrics = chromeMetrics(controlOrder(WEB_FLAGS, true), { width: 660 });
  const props: ControlClusterProps = {
    playing: true,
    muted: false,
    volume: 0.5,
    pipActive: false,
    fullscreen: false,
    metrics,
    onActivate: vi.fn(),
    onFocus: vi.fn(),
    onBlur: vi.fn(),
    onVolume: vi.fn(),
    onVolumeNudge: vi.fn(),
    ...over,
  };
  render(
    <I18nProvider locale="en">
      <ControlCluster {...props} />
    </I18nProvider>,
  );
  return props;
}

function row(stage: number, flags = TV_FLAGS, onActivate = vi.fn()) {
  const metrics = chromeMetrics(controlOrder(flags, true), { width: stage });
  const { container } = render(
    <I18nProvider locale="en">
      <ControlCluster
        playing
        muted={false}
        volume={0.5}
        pipActive={false}
        fullscreen={false}
        metrics={metrics}
        onActivate={onActivate}
        onFocus={vi.fn()}
        onBlur={vi.fn()}
        onVolume={vi.fn()}
        onVolumeNudge={vi.fn()}
      />
    </I18nProvider>,
  );
  const [left, , right] = contentRoot(container).children;
  if (!left || !right) {
    throw new Error('expected a row with a side on each hand of the transport');
  }
  return { metrics, left, right };
}

describe('ControlCluster', () => {
  it('leaves the same width on both sides of the transport, at every scale', () => {
    for (const stage of [1920, 1600, 1280, 1024]) {
      for (const flags of [TV_FLAGS, WEB_FLAGS]) {
        const { left, right } = row(stage, flags);

        const width = getComputedStyle(right).width;

        expect(width, `stage ${stage}`).toMatch(/^\d+px$/);
        expect(getComputedStyle(left).width, `stage ${stage}`).toBe(width);
        cleanup();
      }
    }
  });

  it('holds the cluster at the width it was measured for, so its circles never reach the transport', () => {
    const { metrics, right } = row(1920, WEB_FLAGS);

    expect(getComputedStyle(right).width).toBe(`${metrics.clusterWidth}px`);
  });

  it('draws cast as one circle that runs the cast control', () => {
    const onActivate = vi.fn();
    row(1920, { ...WEB_FLAGS, cast: true }, onActivate);

    fireEvent.click(screen.getByLabelText('Move to TV'));

    expect(onActivate).toHaveBeenCalledWith('cast');
    expect(screen.queryByLabelText('AirPlay')).toBeNull();
  });

  it('offers to pause a film that plays, and to play one that does not', () => {
    const props = narrowRow({ playing: true });
    fireEvent.click(screen.getByLabelText('Pause'));
    cleanup();

    narrowRow({ playing: false });

    expect(props.onActivate).toHaveBeenCalledWith('play');
    expect(screen.getByLabelText('Play')).toBeTruthy();
  });

  it('mutes from the speaker beside the volume rail', () => {
    const onActivate = vi.fn();
    row(1920, WEB_FLAGS, onActivate);

    fireEvent.click(screen.getByRole('button', { name: 'Mute' }));

    expect(onActivate).toHaveBeenCalledWith('volume');
  });

  it('keeps a mute key where the row is too narrow for the volume rail', () => {
    const props = narrowRow();
    expect(screen.queryByRole('slider')).toBeNull();

    fireEvent.click(screen.getByLabelText('Mute'));

    expect(props.onActivate).toHaveBeenCalledWith('volume');
  });

  it('shows on that key whether any sound comes out', () => {
    narrowRow({ muted: true, volume: 0.8 });
    const muted = speaker();
    cleanup();
    narrowRow({ volume: 0 });
    const silent = speaker();
    cleanup();
    narrowRow({ volume: 0.8 });
    const loud = speaker();

    expect(muted).toBe(silent);
    expect(loud).not.toBe(silent);
  });
});
