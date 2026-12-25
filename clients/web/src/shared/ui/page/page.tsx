import { Box, type BoxProps, PageMain, style, styles } from '@kromatv/ui/kit';

export const PAGE_GUTTER = { base: 16, md: 24, lg: 40, tv: 56 } as const;

export const PAGE_TOP = 36;

export function PageFrame({ children, ...box }: Readonly<BoxProps>) {
  return (
    <PageMain>
      <Box pt={PAGE_TOP} pb={80} style={page.inset} {...box}>
        {children}
      </Box>
    </PageMain>
  );
}

/** Where the scrim sits, and so the floor a modal's own panel has to float
 *  above (see `features/catalog/rematch/modal-shell`). */
export const SCRIM_Z = 60;

/** Above the player, which shares the scrim's floor: the cast picker opens from
 *  inside the player and has to land in front of it. */
export const CAST_PICKER_Z = SCRIM_Z + 10;

export const PAGE_RADIAL =
  'radial-gradient(120% 90% at 50% 0%, var(--kroma-surface-1), var(--kroma-bg) 70%)';

/** The page-level shapes a route states on its own elements. */
export const page = styles({
  inset: {
    px: PAGE_GUTTER.base,
    '@md': { px: PAGE_GUTTER.md },
    '@lg': { px: PAGE_GUTTER.lg },
    '@tv': { px: PAGE_GUTTER.tv },
  },
  gutter: { paddingStart: 'var(--gutter-web)', paddingEnd: 'var(--gutter-web)' },
  screen: { minHeight: '100vh', display: 'flex' },
  radial: { backgroundImage: PAGE_RADIAL },
});

export const MODAL_SCRIM = style({
  position: 'fixed',
  inset: 0,
  zIndex: SCRIM_Z,
  bg: 'black/66',
  backdropFilter: 'blur(3px)',
  WebkitBackdropFilter: 'blur(3px)',
});
