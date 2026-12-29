import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { expoImageBackend } from './expo-image-backend';

vi.mock('expo-image', () => ({
  Image: ({ source }: { source: { uri: string } }) => <i data-testid="expo">{source.uri}</i>,
}));

const draw = (uri: string) =>
  render(expoImageBackend.render({ uri, fit: 'contain', style: null, fadeMs: 0 }));

describe('what draws a picture on the Expo targets', () => {
  it('leaves a picture with an address to expo-image, which keeps it', () => {
    draw('https://kroma.test/poster.webp');

    expect(screen.getByTestId('expo').textContent).toBe('https://kroma.test/poster.webp');
  });

  it('draws a picture written in its own address without it', () => {
    const { container } = draw('data:image/png;base64,iVBORw0KGgo=');

    expect(screen.queryByTestId('expo')).toBeNull();
    expect(container.innerHTML).toContain('data:image/png;base64,iVBORw0KGgo=');
  });
});
