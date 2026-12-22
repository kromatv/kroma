import { Box, color, styles, Text, useStyles, useTheme } from '@kromatv/ui/kit';
import { ActivityIndicator, Pressable } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';
import { usePhonePush } from './phone-push.hook';

/** Push on this phone: what it does and the button that turns it on or off, or
 *  why this phone cannot have it. */
export function PhonePushCard() {
  const s = useStyles(sDefinition);
  const t = useT();
  const push = usePhonePush();

  return (
    <Box style={s.card}>
      <Box style={s.head}>
        <Box style={s.text}>
          <Text style={s.title}>{t('push.title')}</Text>
          <Text style={s.hint}>{t('push.description')}</Text>
        </Box>
        {push.blocked ? null : <ToggleButton push={push} />}
      </Box>
      {push.blocked ? <Text style={s.notice}>{push.blocked}</Text> : null}
      {push.failure ? <Text style={s.failure}>{push.failure}</Text> : null}
    </Box>
  );
}

function ToggleButton({ push }: Readonly<{ push: ReturnType<typeof usePhonePush> }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const theme = useTheme();

  return (
    <Pressable
      onPress={push.toggle}
      disabled={push.pending}
      style={({ pressed }) => [s.button, pressed && s.buttonPressed]}
    >
      {push.pending ? (
        <ActivityIndicator color={color('text', theme)} size="small" />
      ) : (
        <Text style={s.buttonLabel}>{t(push.on ? 'push.disable' : 'push.enable')}</Text>
      )}
    </Pressable>
  );
}

const sDefinition = styles({
  card: { px: 12, py: 8, bg: 'surface1', radius: radius.lg },
  head: { row: true, align: 'flex-start', gap: spacing.sm },
  text: { flex: true, gap: 2 },
  title: { ...type.body, color: 'text' },
  hint: { ...type.small, color: 'textDim' },
  notice: { ...type.small, mt: spacing.sm, color: 'textDim', lineHeight: 18 },
  failure: { ...type.small, mt: spacing.sm, color: 'dangerHover' },
  button: { align: 'center', minW: 88, px: 14, py: 8, bg: 'accentSoft', radius: radius.md },
  buttonPressed: { opacity: 0.7 },
  buttonLabel: { ...type.small, color: 'accentText', fontWeight: '600' },
});
