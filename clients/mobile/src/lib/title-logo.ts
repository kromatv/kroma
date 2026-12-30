import type { LogoGround, Metadata } from '@kromatv/client/media';

const LOGO_WIDTH = 720;

type Titled = Readonly<{ kind?: string; metadata?: Pick<Metadata, 'logoUrl'> | null }>;

interface LogoSource {
  logoFor: (title: Titled, width?: number, ground?: LogoGround) => string | null;
}

/** The provider's logo for a title page's hero, sized for it and readable on
 *  the page's `ground`, or null where there is none. An episode has none: its
 *  page is named by its text title. */
export function titleLogo(artwork: LogoSource, title: Titled, ground: LogoGround): string | null {
  return title.kind === 'episode' ? null : artwork.logoFor(title, LOGO_WIDTH, ground);
}
