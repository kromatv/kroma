import type { SubjectId } from '@kromatv/client/media';
import { Reaction } from '@kromatv/client/playback';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { type IconName, ReactionPicker } from '@kromatv/ui/kit';
import { NamedRound, ROUND } from '#tv/features/catalog/detail/named-round.component';
import type { FocusWatch } from '#tv/features/catalog/detail/use-focus-holder.hook';
import { useReactions } from '#tv/shared/providers/reactions';

interface ReactionChoice {
  value: Reaction;
  icon: IconName;
  activeIcon: IconName;
  label: MessageKey;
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

const HeldReaction = Reaction.nullable().catch(null);

interface RateRoundProps extends FocusWatch {
  id: SubjectId;
  named: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The round that opens the reactions to a title. Choosing the one held clears
 * it. */
export function RateRound({ id, named, onOpenChange, ...focus }: Readonly<RateRoundProps>) {
  const t = useT();
  const reactions = useReactions();
  return (
    <NamedRound name={t('content.rate')} shown={named}>
      <ReactionPicker.Root
        label={t('content.rate')}
        value={reactions.of(id)}
        onValueChange={(next) => reactions.set(id, HeldReaction.parse(next))}
        onOpenChange={(open) => onOpenChange(open)}
      >
        <ReactionPicker.Trigger {...focus} {...ROUND} icon="thumb-up" />
        {REACTIONS.map((choice) => (
          <ReactionPicker.Item key={choice.value} {...choice} label={t(choice.label)} />
        ))}
      </ReactionPicker.Root>
    </NamedRound>
  );
}
