import { classes } from '@kromatv/ui/kit';
import { MODAL_SCRIM } from '#web/shared/ui/page/page';

/** The page behind a panel, dimmed: pressed, it closes the panel. */
export function ModalScrim({ onPress }: Readonly<{ onPress: () => void }>) {
  return (
    <button
      type="button"
      aria-hidden
      tabIndex={-1}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPress}
      className={classes(MODAL_SCRIM)}
    />
  );
}
