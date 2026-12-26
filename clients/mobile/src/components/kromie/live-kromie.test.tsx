import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { LiveKromie } from './live-kromie.component';
import type { KromieScene } from './scenes';

interface RootProps {
  who: string;
  mood: string;
  move: string;
  fallback: ReactNode;
  children: ReactNode;
}

const part = vi.hoisted(() => (name: string) => () => <i>{name}</i>);

vi.mock('@kromatv/kromies', () => ({
  Kromie: {
    Root: ({ who, mood, move, fallback, children }: RootProps) => (
      <p data-testid="kromie">
        {[who, mood, move].join(' ')}
        {children}
        {fallback}
      </p>
    ),
    Popcorn: part(', popcorn'),
    Shades: part(', shades'),
    Coconut: part(', coconut'),
    Snooze: part(', zzz'),
  },
}));

function seen(): string | null {
  return screen.getByTestId('kromie').textContent;
}

function open(scene: KromieScene): void {
  render(<LiveKromie scene={scene} picture=", its picture" paused={false} />);
}

describe('LiveKromie', () => {
  it.each([
    { scene: 'popcorn', does: 'coco joy munch, popcorn, its picture' },
    { scene: 'holiday', does: 'azu laugh bask, shades, coconut, its picture' },
    { scene: 'asleep', does: 'vio sleepy doze, zzz, its picture' },
  ] as const)('plays the scene $scene', ({ scene, does }) => {
    open(scene);

    expect(seen()).toBe(does);
  });

  it('keeps what it holds as it greets', () => {
    open('holiday');

    fireEvent.click(screen.getByTestId('kromie'));

    expect(seen()).toBe('azu laugh wave, shades, coconut, its picture');
  });

  it('wakes up when it is tapped, and dreams no more', () => {
    open('asleep');

    fireEvent.click(screen.getByTestId('kromie'));

    expect(seen()).toBe('vio laugh wave, its picture');
  });
});
