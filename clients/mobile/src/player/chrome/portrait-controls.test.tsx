// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { PortraitControls } = await import('./portrait-controls.component');

const ENGINE = { playing: false, waiting: false, togglePlay: vi.fn(), skip: vi.fn() };

describe('the controls over a picture under its own timeline', () => {
  it('put play over the picture on a flat screen', () => {
    render(<PortraitControls engine={ENGINE} poke={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'player.play' })).toBeTruthy();
  });

  it('leave the picture clean on a folded screen, whose transport is on the other half', () => {
    render(<PortraitControls engine={ENGINE} poke={vi.fn()} folded />);

    expect(screen.queryByRole('button', { name: 'player.play' })).toBeNull();
  });
});
