import { type TitleLength, titleLengthMs } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Icon, styles, Text, typeSpec as textRoles } from '@kromatv/ui/kit';
import { useEndsAt } from '#tv/shared/ui';

/** "Se termine à 21h32 si vous lancez maintenant", only when the title's length is known. */
export function EndsAtHint({ title }: Readonly<{ title?: TitleLength | null }>) {
  const t = useT();
  const at = useEndsAt(title ? titleLengthMs(title) : 0);
  if (!at) {
    return null;
  }
  return (
    <Box row align="center" gap={9} mt={12}>
      <Icon name="clock" size={24} thickness={1.8} color="accentText" />
      <Text style={s.label} color="text/55">
        {t('content.endsAt', { time: at })}
      </Text>
    </Box>
  );
}

const s = styles({
  label: { fontSize: textRoles.metaTv.size, fontWeight: '600' },
});
