import { describe, expect, it } from 'vitest';
import { titleLogo } from './title-logo';

const artwork = {
  resolve: (url?: string | null, width?: number) => (url ? `${url}?w=${width}` : null),
};

describe('the logo of a title page', () => {
  it('is the provider logo of a film or a series, sized for the hero', () => {
    expect(titleLogo(artwork, { kind: 'movie', metadata: { logoUrl: '/logo.webp' } })).toBe(
      '/logo.webp?w=720',
    );
    expect(titleLogo(artwork, { metadata: { logoUrl: '/show.webp' } })).toBe('/show.webp?w=720');
  });

  it('is none for an episode, named by its text title instead', () => {
    expect(titleLogo(artwork, { kind: 'episode', metadata: { logoUrl: '/logo.webp' } })).toBeNull();
  });

  it('is none where the provider has no logo', () => {
    expect(titleLogo(artwork, { kind: 'movie', metadata: null })).toBeNull();
    expect(titleLogo(artwork, { kind: 'movie' })).toBeNull();
  });
});
