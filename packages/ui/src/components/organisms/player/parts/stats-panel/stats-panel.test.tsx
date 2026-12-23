// @vitest-environment jsdom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerStats } from '#ui/components/organisms/player/types';
import { onScreen } from '#ui/testing';
import { StatsPanel } from './stats-panel.component';

const buffer = (seconds: number) => ({
  key: 'buffer',
  label: 'Buffer',
  value: seconds,
  display: `${seconds} s ahead`,
  reference: { value: 10, label: 'low under 10 s' },
});
const throughput = (key: string) => ({
  key,
  label: key,
  value: 40,
  display: `${key} 40`,
  chart: 'throughput',
  chartLabel: 'Throughput',
  band: true,
});

function panel(getStats: () => PlayerStats, width?: number) {
  const onClose = vi.fn();
  const view = render(
    onScreen(<StatsPanel controller={{ getStats }} onClose={onClose} width={width} />),
  );
  const charts = () =>
    [...view.container.querySelectorAll('svg')].filter((svg) => !svg.closest('[role="button"]'));
  const drawn = (attribute: string) =>
    charts().flatMap((chart) =>
      [...chart.querySelectorAll('path')].map((path) => path.getAttribute(attribute)),
    );
  return { ...view, onClose, charts, drawn };
}

function chartWidths(panelWidth: number) {
  const { charts, unmount } = panel(
    () => ({ meters: [throughput('bandwidth'), buffer(12)] }),
    panelWidth,
  );
  const drawn = charts().map((svg) => svg.getAttribute('width'));
  unmount();
  return drawn;
}

function pass(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the stats panel', () => {
  it('says how the film plays, then lists its rows under the title of their block', () => {
    panel(() => ({
      mode: 'Direct play',
      resolution: '3840×2160',
      extra: [{ group: 'Transport', label: 'Stalls', value: '3' }],
    }));

    expect(screen.getByText('Direct play')).toBeTruthy();
    expect(screen.getByText(/3840×2160$/)).toBeTruthy();
    expect(screen.getByText('Transport')).toBeTruthy();
    expect(screen.getByText('Stalls').nextElementSibling?.textContent).toBe('3');
  });

  it('asks the player again twice a second, and stops once it is closed', () => {
    let asked = 0;
    const { unmount } = panel(() => ({ mode: `ask ${(asked += 1)}` }));
    const atFirst = asked;

    pass(1000);

    expect(asked).toBe(atFirst + 2);
    expect(screen.getByText(`ask ${asked}`)).toBeTruthy();

    unmount();
    pass(1000);

    expect(asked).toBe(atFirst + 2);
  });

  it('draws a meter as a chart that grows, and not as a row too', () => {
    let left = 12;
    const { drawn } = panel(() => ({
      buffer: 'as a row',
      meters: [buffer((left -= 1))],
    }));
    expect(drawn('d')).toEqual(['']);

    pass(500);

    const [area, line] = drawn('d');
    expect(line).toMatch(/^M\S+ \S+L717 \S+$/);
    expect(area).toMatch(/^M\S+ \S+L717 \S+L717 44L\S+ 44Z$/);
    expect(screen.getByText(`${left} s ahead`)).toBeTruthy();
    expect(screen.getByText('low under 10 s')).toBeTruthy();
    expect(screen.queryByText(/as a row/)).toBeNull();
  });

  it('draws two meters of one chart in two colours, under one title', () => {
    const { container, drawn } = panel(() => ({
      meters: [throughput('bandwidth'), throughput('bitrate')],
    }));

    pass(500);

    expect(screen.getAllByText('Throughput')).toHaveLength(1);
    expect(screen.getByText('bandwidth 40')).toBeTruthy();
    expect(screen.getByText('bitrate 40')).toBeTruthy();
    expect(drawn('stroke')).toEqual(['none', '#3B7FD4', '#C08420']);
    expect(container.querySelectorAll('circle')).toHaveLength(2);
  });

  it('names a chart after its meters when none names it', () => {
    panel(() => ({ meters: [{ ...throughput('Down'), chartLabel: undefined }] }));

    expect(screen.getByText('Down')).toBeTruthy();
  });

  it('gives each chart the whole width of a panel too narrow for two', () => {
    expect(chartWidths(400)).toEqual(['356', '356']);
    expect(chartWidths(768)).toEqual(['349', '349']);
  });

  it('is only its title and its close button when the player reports nothing', () => {
    const { container, onClose } = panel(() => ({}));

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe('Stats for nerds');
  });
});
