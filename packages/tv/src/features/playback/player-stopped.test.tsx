// @vitest-environment jsdom

import { onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlayerStopped } from '#tv/features/playback/player-stopped.component';

afterEach(cleanup);

describe('PlayerStopped', () => {
  it('gives the reason the server gave', () => {
    render(onScreen(<PlayerStopped message="Too many streams" onBack={vi.fn()} />));

    expect(screen.getByText('Too many streams')).toBeTruthy();
  });

  it('gives a reason of its own without one, and goes back', () => {
    const onBack = vi.fn();
    render(onScreen(<PlayerStopped message="" onBack={onBack} />));

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByText(/stopped by an administrator|administrator/i)).toBeTruthy();
    expect(onBack).toHaveBeenCalledOnce();
  });
});
