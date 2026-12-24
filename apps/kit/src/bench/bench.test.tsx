// @vitest-environment jsdom

import { render, waitFor } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { KitBench } from './bench.component';
import type { BenchReport } from './report';

function Card({ onAppear }: Readonly<{ onAppear: () => void }>) {
  useLayoutEffect(onAppear, [onAppear]);
  return <p>card</p>;
}

function Broken(): never {
  throw new Error('no player');
}

const layOut = vi.fn();

describe('KitBench', () => {
  it('mounts every scene afresh each time, and reports once', async () => {
    const onAppear = vi.fn();
    const onReport = vi.fn<(report: BenchReport) => void>();
    const scenes = [{ id: 'card', render: () => <Card onAppear={onAppear} /> }];

    render(<KitBench scenes={scenes} layOut={layOut} onReport={onReport} />);
    await waitFor(() => expect(onReport).toHaveBeenCalled());

    expect(onReport).toHaveBeenCalledOnce();
    expect(onReport.mock.calls[0]?.[0].scenes.map(({ id }) => id)).toEqual(['card']);
    expect(onAppear.mock.calls.length).toBeGreaterThanOrEqual(7);
  });

  it('goes on after a scene that throws', async () => {
    vi.spyOn(console, 'error').mockReturnValue();
    const onReport = vi.fn<(report: BenchReport) => void>();
    const scenes = [
      { id: 'player', render: () => <Broken /> },
      { id: 'text', render: () => 'text' },
    ];

    render(<KitBench scenes={scenes} layOut={layOut} onReport={onReport} />);
    await waitFor(() => expect(onReport).toHaveBeenCalled());

    const [report] = onReport.mock.calls[0] ?? [];
    expect(report?.failed).toEqual({ player: 'no player' });
    expect(report?.scenes.map(({ id }) => id)).toEqual(['text']);
  });
});
