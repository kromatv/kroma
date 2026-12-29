import { Box } from '#ui/components/atoms/box';
import { Progress } from '#ui/components/atoms/progress';
import { useTDefault } from '#ui/services/i18n';

/** Shared resume indicator at the lower edge of landscape and portrait artwork. */
export function CardProgress({ value }: Readonly<{ value: number | null }>) {
  const t = useTDefault();
  if (value == null) {
    return null;
  }
  return (
    <Box absolute start={0} end={0} bottom={0} dir="ltr">
      <Progress
        value={value}
        rounded={false}
        label={t('content.progressWatched', { percent: Math.round(value * 100) })}
      />
    </Box>
  );
}
