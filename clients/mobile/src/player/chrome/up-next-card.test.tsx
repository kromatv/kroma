import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { episodeOf } from '#mobile/lib/downloads/media-item.fixture';

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    media: { artwork: { backdropFor: () => null, posterFor: () => null } },
  }),
}));

const { UpNextCard } = await import('./overlays.component');

describe('the episode offered over the credits', () => {
  it('is a button that says which one it is, and plays it', () => {
    const onPlayNext = vi.fn();
    render(<UpNextCard next={episodeOf('the-office')} onPlayNext={onPlayNext} bottom={20} />);

    fireEvent.click(screen.getByRole('button', { name: /The Dundies/ }));

    expect(onPlayNext).toHaveBeenCalledOnce();
  });
});
