import { describe, expect, it } from 'vitest';
import { titleLogo } from './title-logo';

type Titled = Readonly<{ metadata?: Readonly<{ logoUrl?: string | null }> | null }>;

const artwork = {
  logoFor: ({ metadata }: Titled, width?: number, ground?: string) =>
    metadata?.logoUrl ? `${metadata.logoUrl}?on=${ground}&w=${width}` : null,
};

describe('the logo of a title page', () => {
  it('is the provider logo of a film or a series, sized for the hero', () => {
    expect(titleLogo(artwork, { kind: 'movie', metadata: { logoUrl: '/logo.webp' } }, 'dark')).toBe(
      '/logo.webp?on=dark&w=720',
    );
    expect(titleLogo(artwork, { metadata: { logoUrl: '/show.webp' } }, 'dark')).toBe(
      '/show.webp?on=dark&w=720',
    );
  });

  it('is asked for on the ground the page fades into', () => {
    expect(titleLogo(artwork, { metadata: { logoUrl: '/show.webp' } }, 'light')).toBe(
      '/show.webp?on=light&w=720',
    );
  });

  it('is none for an episode, named by its text title instead', () => {
    expect(
      titleLogo(artwork, { kind: 'episode', metadata: { logoUrl: '/logo.webp' } }, 'dark'),
    ).toBeNull();
  });

  it('is none where the provider has no logo', () => {
    expect(titleLogo(artwork, { kind: 'movie', metadata: null }, 'dark')).toBeNull();
    expect(titleLogo(artwork, { kind: 'movie' }, 'dark')).toBeNull();
  });
});
