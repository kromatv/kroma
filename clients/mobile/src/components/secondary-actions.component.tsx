import type { TmdbKind } from '@kromatv/client/discovery';
import type { SubjectId } from '@kromatv/client/media';
import { Reaction } from '@kromatv/client/playback';
import type { MessageKey } from '@kromatv/i18n';
import {
  Box,
  IconButton,
  type IconName,
  ReactionPicker,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useMyList } from '#mobile/lib/my-list.hook';
import { useReaction } from '#mobile/lib/reaction.hook';
import { spacing } from '#mobile/lib/theme';
import { useTrailerLink } from '#mobile/lib/use-trailer-link.hook';

const ROUND = 48;

/** The row of labelled rounds under a title's wide actions, each the same width. */
export function RoundRow({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  return <Box style={s.row}>{children}</Box>;
}

function RoundLabel({ label, on }: Readonly<{ label: string; on: boolean }>) {
  const s = useStyles(sDefinition);
  return (
    <Text
      variant="meta"
      color={on ? 'accentText' : 'textMuted'}
      lines={2}
      style={s.label}
      aria-hidden
    >
      {label}
    </Text>
  );
}

/** One round with its name under it. A toggle passes `on` and the icon it wears once on. */
export function RoundAction({
  icon,
  label,
  onPress,
  on = false,
  onIcon = icon,
}: Readonly<{ icon: IconName; label: string; onPress(): void; on?: boolean; onIcon?: IconName }>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={s.round}>
      <IconButton
        diameter={ROUND}
        icon={on ? onIcon : icon}
        active={on}
        pressed={on}
        label={label}
        onPress={onPress}
      />
      <RoundLabel label={label} on={on} />
    </Box>
  );
}

/** Puts the title on My List or takes it off. */
export function MyListRound({ id }: Readonly<{ id: SubjectId }>) {
  const t = useT();
  const { inList, toggle } = useMyList(id);
  return (
    <RoundAction
      on={inList}
      icon="bookmark"
      onIcon="bookmark-filled"
      label={t('nav.myList')}
      onPress={toggle}
    />
  );
}

/** Opens the title's trailer, and draws nothing while the server has none it can play. */
export function TrailerRound({
  kind,
  tmdbId,
  title,
}: Readonly<{ kind: TmdbKind; tmdbId: number | null | undefined; title: string }>) {
  const trailer = useTrailerLink(kind, tmdbId, title);
  if (!trailer) {
    return null;
  }
  return <RoundAction icon="movie" label={trailer.label} onPress={trailer.open} />;
}

const REACTIONS: readonly Readonly<{
  value: Reaction;
  icon: IconName;
  activeIcon: IconName;
  label: MessageKey;
}>[] = [
  {
    value: 'not-for-me',
    icon: 'thumb-down',
    activeIcon: 'thumb-down-filled',
    label: 'content.notInterested',
  },
  { value: 'like', icon: 'thumb-up', activeIcon: 'thumb-up-filled', label: 'content.like' },
  { value: 'love', icon: 'heart', activeIcon: 'heart-filled', label: 'content.love' },
];

function reactionOf(value: string | null): Reaction | null {
  return Reaction.options.find((reaction) => reaction === value) ?? null;
}

/** Says the title is not for the viewer, liked or loved, or takes that back. */
export function RateRound({ id }: Readonly<{ id: SubjectId }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { reaction, choose } = useReaction(id);
  return (
    <Box style={s.round}>
      <ReactionPicker.Root
        label={t('content.rate')}
        value={reaction}
        onValueChange={(next) => choose(reactionOf(next))}
      >
        <ReactionPicker.Trigger icon="thumb-up" diameter={ROUND} />
        {REACTIONS.map((item) => (
          <ReactionPicker.Item
            key={item.value}
            value={item.value}
            icon={item.icon}
            activeIcon={item.activeIcon}
            label={t(item.label)}
          />
        ))}
      </ReactionPicker.Root>
      <RoundLabel label={t('content.rate')} on={reaction !== null} />
    </Box>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'flex-start', mt: spacing.xs },
  round: { flex: true, minW: 0, align: 'center', gap: spacing.sm },
  label: { textAlign: 'center' },
});
