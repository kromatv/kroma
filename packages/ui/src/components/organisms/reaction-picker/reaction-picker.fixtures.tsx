import { Box } from '#ui/components/atoms/box';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';
import { ReactionPicker } from './reaction-picker.component';

interface RateProps {
  defaultValue?: string | null;
  presentation?: SurfacePresentation;
}

export function Rate({ defaultValue = null, presentation }: Readonly<RateProps>) {
  return (
    <ReactionPicker.Root label="Rate" defaultValue={defaultValue} presentation={presentation}>
      <ReactionPicker.Trigger icon="thumb-up" />
      <ReactionPicker.Item
        value="not-for-me"
        icon="thumb-down"
        activeIcon="thumb-down-filled"
        label="Not for me"
      />
      <ReactionPicker.Item value="like" icon="thumb-up" activeIcon="thumb-up-filled" label="Like" />
      <ReactionPicker.Item value="love" icon="heart" activeIcon="heart-filled" label="Love" />
    </ReactionPicker.Root>
  );
}

export function Chosen() {
  return (
    <Box row gap={16}>
      <Rate presentation="panel" />
      <Rate presentation="panel" defaultValue="not-for-me" />
      <Rate presentation="panel" defaultValue="like" />
      <Rate presentation="panel" defaultValue="love" />
    </Box>
  );
}

export function Opened() {
  return (
    <ReactionPicker.Root label="Rate" defaultValue="love" defaultOpen presentation="panel">
      <ReactionPicker.Trigger icon="thumb-up" />
      <ReactionPicker.Item value="not-for-me" icon="thumb-down" label="Not for me" />
      <ReactionPicker.Item value="like" icon="thumb-up" label="Like" />
      <ReactionPicker.Item value="love" icon="heart" activeIcon="heart-filled" label="Love" />
    </ReactionPicker.Root>
  );
}
