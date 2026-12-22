import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Row, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ResultsBand } from '#web/features/requests/search/results-band.component';
import { TileGrid } from '#web/shared/ui/posters/tile-grid.component';

const sDefinition = styles({ count: { fontVariant: ['tabular-nums'] } });

interface TitleBandProps<T> {
  title: MessageKey;
  found: readonly T[];
  children: (found: T, width: number) => ReactNode;
}

/** A counted grid of the titles found, `children` drawing each. Nothing at all when none was. */
export function TitleBand<T>({ title, found, children }: Readonly<TitleBandProps<T>>) {
  const s = useStyles(sDefinition);
  const t = useT();
  if (found.length === 0) {
    return null;
  }
  return (
    <ResultsBand
      heading={
        <Row align="baseline" gap={10} mb={16}>
          <Text variant="title">{t(title)}</Text>
          <Text variant="meta" color="textDim" style={s.count}>
            {found.length}
          </Text>
        </Row>
      }
    >
      <TileGrid>{(width) => found.map((one) => children(one, width))}</TileGrid>
    </ResultsBand>
  );
}
