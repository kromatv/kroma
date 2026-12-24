import { Box } from '#ui/components/atoms/box';
import { Frost } from '#ui/components/atoms/frost';
import { useNavPill } from './nav-pill-context';

/** The frost the capsule floats on: whatever `KitProvider` gave this shell, its
 *  glass first. It carries the fill and the edge the capsule then drops, thin
 *  enough for what is behind to read through; absent, the capsule keeps its own
 *  solid ones. */
export function Backdrop({ amount = 16 }: Readonly<{ amount?: number }>) {
  useNavPill('Backdrop');
  // The clip belongs to the backdrop, which is the only thing that has to stop
  // at the capsule's corner. On the capsule it also cropped the rings of the
  // items inside it.
  return (
    <Frost amount={amount} kind="bar">
      <Box
        absolute
        top={-1}
        end={-1}
        bottom={-1}
        start={-1}
        radius="pill"
        bg="surface1/55"
        border="borderStrong"
      />
    </Frost>
  );
}
