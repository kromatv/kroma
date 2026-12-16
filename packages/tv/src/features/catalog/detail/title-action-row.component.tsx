import type { SubjectId } from '@kromatv/client/media';
import { Reaction } from '@kromatv/client/playback';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  FocusRegion,
  IconButton,
  type IconName,
  ReactionPicker,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { useMyList } from '#tv/shared/providers/mylist.component';
import { useReactions } from '#tv/shared/providers/reactions';
import { type MoreTitle, TitleMore } from '#tv/features/catalog/detail/title-more.component';

type RoundId = 'list' | 'rate' | 'more';

interface ReactionChoice {
  value: Reaction;
  icon: IconName;
  activeIcon: IconName;
  label: MessageKey;
}

interface RoundFocus {
  named: boolean;
  onFocus: () => void;
  onBlur: () => void;
}

interface RoundProps extends RoundFocus {
  id: SubjectId;
}

const ROUND = 60;
const GLYPH = 24;
const NAME_W = 220;
const NAME_ROOM = 30;
const NOTHING = () => undefined;

const sDefinition = styles({
  row: { row: true, align: 'center', gap: 16, mb: NAME_ROOM },
  name: { absolute: true, top: ROUND + 14, start: (ROUND - NAME_W) / 2, w: NAME_W },
});

function Named({
  name,
  shown,
  children,
}: Readonly<{ name: string; shown: boolean; children: ReactNode }>) {
  const s = useStyles(sDefinition);
  return (
    <Box>
      {children}
      {shown ? (
        <Box style={s.name}>
          <Text variant="labelTv" textAlign="center" lines={1}>
            {name}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}

function ListRound({ id, named, ...focus }: Readonly<RoundProps>) {
  const t = useT();
  const myList = useMyList();
  const inList = myList.has(id);
  const name = t(inList ? 'content.inList' : 'content.addToList');
  return (
    <Named name={name} shown={named}>
      <IconButton
        {...focus}
        icon={inList ? 'bookmark-filled' : 'bookmark'}
        diameter={ROUND}
        glyph={GLYPH}
        active={inList}
        pressed={inList}
        label={name}
        onPress={() => myList.toggle(id)}
      />
    </Named>
  );
}

function reactionOf(value: string | null): Reaction | null {
  const parsed = Reaction.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const REACTIONS: readonly ReactionChoice[] = [
  {
    value: 'not-for-me',
    icon: 'thumb-down',
    activeIcon: 'thumb-down-filled',
    label: 'content.notInterested',
  },
  { value: 'like', icon: 'thumb-up', activeIcon: 'thumb-up-filled', label: 'content.like' },
  { value: 'love', icon: 'heart', activeIcon: 'heart-filled', label: 'content.love' },
];

function RateRound({
  id,
  named,
  onOpenChange,
  ...focus
}: Readonly<RoundProps & { onOpenChange: (open: boolean) => void }>) {
  const t = useT();
  const reactions = useReactions();
  return (
    <Named name={t('content.rate')} shown={named}>
      <ReactionPicker.Root
        label={t('content.rate')}
        value={reactions.of(id)}
        onValueChange={(next) => reactions.set(id, reactionOf(next))}
        onOpenChange={(open) => onOpenChange(open)}
      >
        <ReactionPicker.Trigger {...focus} icon="thumb-up" diameter={ROUND} glyph={GLYPH} />
        {REACTIONS.map((choice) => (
          <ReactionPicker.Item
            key={choice.value}
            value={choice.value}
            icon={choice.icon}
            activeIcon={choice.activeIcon}
            label={t(choice.label)}
          />
        ))}
      </ReactionPicker.Root>
    </Named>
  );
}

function MoreRound({
  named,
  ...more
}: Readonly<RoundFocus & MoreTitle & { onOpenChange: (open: boolean) => void }>) {
  const t = useT();
  return (
    <Named name={t('content.more')} shown={named}>
      <TitleMore {...more} diameter={ROUND} glyph={GLYPH} />
    </Named>
  );
}

interface TitleActionRowProps extends MoreTitle {
  onPopupChange?: (open: boolean) => void;
  children: ReactNode;
}

/** A title page's action row: its one wide action (`children`), then the
 * rounds My list, Rate and More. The name of the round that has the focus
 * shows under it, and `onPopupChange` hears Rate's or More's popup open and
 * close. */
export function TitleActionRow({
  children,
  onPopupChange = NOTHING,
  ...title
}: Readonly<TitleActionRowProps>) {
  const s = useStyles(sDefinition);
  const [focused, setFocused] = useState<RoundId | null>(null);
  const watch = (round: RoundId): RoundFocus => ({
    named: focused === round,
    onFocus: () => setFocused(round),
    onBlur: () => setFocused((current) => (current === round ? null : current)),
  });
  return (
    <FocusRegion style={s.row}>
      {children}
      <ListRound id={title.id} {...watch('list')} />
      <RateRound id={title.id} onOpenChange={onPopupChange} {...watch('rate')} />
      <MoreRound {...title} onOpenChange={onPopupChange} {...watch('more')} />
    </FocusRegion>
  );
}
