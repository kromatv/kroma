// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignScene } from './sign-scene.component';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';

vi.mock('#site/components/sign/live-sign.component', () => ({ LiveSign: () => <p>lit</p> }));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SignScene', () => {
  it('is the name of KROMA, as a picture and then live', async () => {
    const { enter } = watchByHand();
    render(<SignScene />);
    expect(screen.getByRole('img', { name: m.home_hero_logo_alt() })).toBeDefined();
    expect(screen.queryByText('lit')).toBeNull();

    act(() => enter());

    expect(await screen.findByText('lit')).toBeDefined();
  });
});
