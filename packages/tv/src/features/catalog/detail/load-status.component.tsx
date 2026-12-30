import { useT } from '@kromatv/ui';
import { styles, Text } from '@kromatv/ui/kit';
import type { ShowDetailState } from '#tv/features/catalog/detail/use-show-detail.hook';

const s = styles({ status: { mt: 24, fontWeight: '400' } });

/** Where the episodes of a series will be: that they are loading, or why they would not. */
export function LoadStatus({ detail, error }: Readonly<Pick<ShowDetailState, 'detail' | 'error'>>) {
  const t = useT();
  if (detail) {
    return null;
  }
  return (
    <Text variant="headingTv" color="textMuted" style={s.status}>
      {error ? t('content.loadEpisodesFailed', { error }) : t('content.loadingEpisodes')}
    </Text>
  );
}
