import { Reaction } from '@kromatv/client/playback';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { CONTROL, ReactionPicker, Tooltip, useEntryDefaults } from '@kromatv/ui/kit';
import { useReactions } from '#web/shared/lib/reactions';
import { savedTitleId } from '#web/shared/lib/saved-title-id';

function reactionItems(t: Translate) {
  return (
    <>
      <ReactionPicker.Item
        value="not-for-me"
        icon="thumb-down"
        activeIcon="thumb-down-filled"
        label={t('content.notInterested')}
      />
      <ReactionPicker.Item
        value="like"
        icon="thumb-up"
        activeIcon="thumb-up-filled"
        label={t('content.like')}
      />
      <ReactionPicker.Item
        value="love"
        icon="heart"
        activeIcon="heart-filled"
        label={t('content.love')}
      />
    </>
  );
}

/** The hero's Rate button: one round that holds what the viewer says of a title
 * of the library (not for me, like, love) and opens the three to change it.
 * Nothing for a title the library does not hold. */
export function RateButton({
  kind,
  localId,
}: Readonly<{ kind: 'movie' | 'show'; localId: string | null | undefined }>) {
  const t = useT();
  const entryDefaults = useEntryDefaults();
  const { reactionOf, react } = useReactions();
  const id = savedTitleId(kind, localId, null);
  if (!id) {
    return null;
  }
  return (
    <ReactionPicker.Root
      label={t('content.rate')}
      value={reactionOf(id)}
      onValueChange={(next) => react(id, next === null ? null : Reaction.parse(next))}
    >
      <Tooltip label={t('content.rate')}>
        <ReactionPicker.Trigger
          icon="thumb-up"
          diameter={CONTROL[entryDefaults.size].height}
          glyph={19}
        />
      </Tooltip>
      {reactionItems(t)}
    </ReactionPicker.Root>
  );
}
