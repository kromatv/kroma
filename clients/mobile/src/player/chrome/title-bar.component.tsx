import {
  BackButton,
  Box,
  fonts,
  styles,
  Text,
  typeSpec as textRoles,
  fontSizes as textSizes,
  useStyles,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { useT } from '#mobile/lib/i18n';
import { spacing } from '#mobile/lib/theme';

interface Named {
  title: string;
  subtitle?: string;
}

function Titles({ title, subtitle }: Readonly<Named>) {
  const s = useStyles(definition);
  return (
    <Box style={s.titles}>
      <Text lines={1} style={s.title}>
        {title}
      </Text>
      {subtitle ? (
        <Text lines={1} style={s.subtitle}>
          {subtitle}
        </Text>
      ) : null}
    </Box>
  );
}

/** The top of a phone player in fullscreen: the way back, what plays, and
 * `children` at its end. */
export function TitleBar({
  insets,
  onBack,
  children,
  ...named
}: Readonly<Named & { insets: EdgeInsets; onBack: () => void; children?: ReactNode }>) {
  const s = useStyles(definition);
  const t = useT();
  const clear = {
    paddingTop: insets.top + 6,
    paddingLeft: Math.max(insets.left, spacing.md),
    paddingRight: Math.max(insets.right, spacing.md),
  };
  return (
    <Box style={[s.bar, clear]} pointerEvents="box-none">
      <BackButton variant="glass" onPress={onBack} label={t('common.back')} />
      <Titles {...named} />
      {children}
    </Box>
  );
}

const definition = styles({
  bar: { row: true, align: 'center', gap: 12 },
  titles: { flex: true, minW: 0 },
  title: {
    fontFamily: fonts.display,
    color: 'white',
    fontSize: textRoles.cardTitle.size,
    fontWeight: '700',
  },
  subtitle: { mt: 1, color: 'text/60', fontSize: textSizes.caption, fontWeight: '500' },
});
