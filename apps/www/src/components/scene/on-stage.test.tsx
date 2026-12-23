// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Framings } from '#site/lib/scene/stage-view';
import { onStage } from './on-stage';

vi.mock('#site/components/scene/stage-canvas.component', () => ({
  StageCanvas: ({ framings, children }: { framings: Framings; children: ReactNode }) => (
    <section aria-label={`${framings.wide.across} metres wide`}>{children}</section>
  ),
}));

const FRAMINGS: Framings = {
  wide: { across: 6, tall: 3, middle: 1 },
  tall: { across: 3, tall: 4, middle: 1 },
};

afterEach(() => cleanup());

describe('onStage', () => {
  it('puts the things of a scene on a stage, with what the scene was given', () => {
    const Scene = onStage(FRAMINGS, ({ title }: { title: string }) => <p>{title}</p>);

    render(<Scene title="Spring" />);

    expect(screen.getByRole('region', { name: '6 metres wide' }).textContent).toBe('Spring');
  });
});
