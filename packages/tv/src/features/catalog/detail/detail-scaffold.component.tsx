import type { PreviewedTitle } from '@kromatv/ui';
import { FocusSlot, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { TvDetailFrame } from '#tv/features/catalog/detail/detail-frame.component';
import {
  DetailHeader,
  type DetailHeaderProps,
} from '#tv/features/catalog/detail/detail-header.component';

interface TvDetailScaffoldProps extends DetailHeaderProps {
  id: string;
  clip?: PreviewedTitle | null;
  backdrop: string | null;
  actions: ReactNode;
  children: ReactNode;
}

/**
 * Shared chrome for the Film / Série detail screens: full-bleed backdrop,
 * veil, the overline + title + meta row + synopsis header, and the
 * persistent top nav.
 *
 * `actions` is a prop rather than the first of `children` because the header
 * and its buttons must scroll as one row: a row of their own would let the
 * scroller align on the buttons and push the title off screen.
 *
 * `clip` plays over the backdrop until the page is scrolled.
 */
export function TvDetailScaffold({
  id,
  clip,
  backdrop,
  actions,
  children,
  ...header
}: Readonly<TvDetailScaffoldProps>) {
  return (
    <TvDetailFrame id={id} src={backdrop} clip={clip} contentStyle={s.content}>
      <FocusSlot at={0}>
        <DetailHeader {...header} />
        {actions}
      </FocusSlot>
      {children}
    </TvDetailFrame>
  );
}

const s = styles({
  content: { px: 64, pt: 244, pb: 64 },
});
