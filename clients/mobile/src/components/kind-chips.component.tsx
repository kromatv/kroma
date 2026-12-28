import type { MessageKey } from '@kromatv/i18n';
import { Chip, type ChipProps } from '@kromatv/ui/kit';
import type { TitleFilter } from '#mobile/lib/home-filter';
import { useT } from '#mobile/lib/i18n';

type Kind = NonNullable<TitleFilter>;

const LABEL: Record<Kind, MessageKey> = { movie: 'nav.films', show: 'nav.series' };

export interface KindChipsProps extends Pick<ChipProps, 'variant'> {
  kinds?: readonly Kind[];
  kind: TitleFilter;
  onKind: (next: TitleFilter) => void;
}

/** Films or series: a press on the lit one shows both again. */
export function KindChips(props: Readonly<KindChipsProps>) {
  const { kinds = ['movie', 'show'], kind, onKind, variant } = props;
  const t = useT();
  return kinds.map((each) => (
    <Chip
      key={each}
      variant={variant}
      label={t(LABEL[each])}
      active={kind === each}
      pressed={kind === each}
      onPress={() => onKind(kind === each ? null : each)}
    />
  ));
}
