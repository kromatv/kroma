const LOGO_WIDTH = 720;

interface LogoSource {
  resolve: (url?: string | null, width?: number) => string | null;
}

/** The provider's logo for a title page's hero, sized for it, or null where
 *  there is none. An episode has none: its page is named by its text title. */
export function titleLogo(
  artwork: LogoSource,
  title: Readonly<{ kind?: string; metadata?: Readonly<{ logoUrl?: string | null }> | null }>,
): string | null {
  return title.kind === 'episode' ? null : artwork.resolve(title.metadata?.logoUrl, LOGO_WIDTH);
}
