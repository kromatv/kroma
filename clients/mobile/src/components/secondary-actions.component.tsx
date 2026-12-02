import type { SubjectId } from '@kromatv/client/media';
import { Icon, type IconName, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { useMyList } from '#mobile/lib/my-list.hook';
import { useNotInterested } from '#mobile/lib/not-interested.hook';
import { radius, spacing, type } from '#mobile/lib/theme';

/** One small labelled action. A toggle passes `on` and the icon it wears once on. */
export function SecondaryAction({
  icon,
  label,
  onPress,
  on = false,
  onIcon = icon,
}: Readonly<{ icon: IconName; label: string; onPress(): void; on?: boolean; onIcon?: IconName }>) {
  const s = useStyles(sDefinition);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => [s.action, pressed && s.pressed]}
    >
      <Icon
        name={on ? onIcon : icon}
        size={24}
        thickness={1.8}
        color={on ? 'accentText' : undefined}
      />
      <Text lines={1} style={[s.label, on && s.active]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Puts the title on My List or takes it off. */
export function MyListToggle({ id }: Readonly<{ id: SubjectId }>) {
  const t = useT();
  const { inList, toggle } = useMyList(id);
  return (
    <SecondaryAction
      on={inList}
      icon="bookmark"
      onIcon="bookmark-filled"
      label={t('nav.myList')}
      onPress={toggle}
    />
  );
}

/** Turns the title down, or takes that back. */
export function NotInterestedToggle({ id }: Readonly<{ id: SubjectId }>) {
  const t = useT();
  const { refused, toggle } = useNotInterested(id);
  return (
    <SecondaryAction
      on={refused}
      icon="thumb-down"
      onIcon="thumb-down-filled"
      label={t('content.notInterested')}
      onPress={toggle}
    />
  );
}

const sDefinition = styles({
  action: {
    flex: true,
    minW: 0,
    align: 'center',
    gap: spacing.sm,
    py: spacing.sm,
    radius: radius.md,
  },
  pressed: { bg: 'surface2' },
  label: { ...type.small, color: 'textMuted' },
  active: { color: 'accentText' },
});
