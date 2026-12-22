import { ReportCategory } from '@kromatv/client/reports';
import { Box, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';

interface KindCardProps {
  kind: ReportCategory;
  active: boolean;
  onPress: () => void;
}

function KindCard({ kind, active, onPress }: Readonly<KindCardProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.card, pressed && s.pressed, active && s.active]}
    >
      <Box style={s.text}>
        <Text style={[s.label, active && s.labelActive]}>{t(`report.category.${kind}`)}</Text>
        <Text style={s.hint}>{t(`report.category.${kind}Hint`)}</Text>
      </Box>
      {active ? <Icon name="check" size={18} thickness={2.4} color="accentText" /> : null}
    </Pressable>
  );
}

/** Every kind of problem a title can have, one of them picked. */
export function ProblemKinds({
  value,
  onValueChange,
}: Readonly<{ value: ReportCategory | null; onValueChange: (kind: ReportCategory) => void }>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={s.cards}>
      {ReportCategory.options.map((kind) => (
        <KindCard
          key={kind}
          kind={kind}
          active={kind === value}
          onPress={() => onValueChange(kind)}
        />
      ))}
    </Box>
  );
}

const sDefinition = styles({
  cards: { gap: 8 },
  card: {
    row: true,
    between: true,
    align: 'center',
    gap: spacing.md,
    p: spacing.md,
    bg: 'surface1',
    radius: radius.md,
    border: 'transparent',
    borderWidth: 1.5,
  },
  pressed: { bg: 'surface2' },
  active: { bg: 'accentSoft', borderColor: 'accent' },
  text: { flex: true, gap: 2 },
  label: { ...type.body, fontWeight: '700' },
  labelActive: { color: 'accentText' },
  hint: { ...type.small },
});
