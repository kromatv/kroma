import { useT } from '@kromatv/ui';
import { CONTROL, ReactionPicker, Tooltip, useEntryDefaults } from '@kromatv/ui/kit';
import { useReactions } from '#web/shared/lib/providers/reactions';
import { savedTitleId } from '#web/shared/lib/catalog/saved-title-id';
import { RatePicker } from '#web/shared/ui/posters/rate-picker.component';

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
    <RatePicker value={reactionOf(id)} onChange={(next) => react(id, next)}>
      <Tooltip label={t('content.rate')}>
        <ReactionPicker.Trigger
          icon="thumb-up"
          diameter={CONTROL[entryDefaults.size].height}
          glyph={19}
        />
      </Tooltip>
    </RatePicker>
  );
}
