import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { ReactionFace, type ReactionFaceKind } from './reaction-face.component';

const KINDS: readonly ReactionFaceKind[] = ['heart', 'laugh', 'wow', 'sad', 'fire', 'star'];

export function Every({ size }: Readonly<{ size?: number }>) {
  return (
    <Box row wrap gap={20}>
      {KINDS.map((kind) => (
        <Box key={kind} align="center" gap={8}>
          <ReactionFace kind={kind} size={size} />
          <Text variant="meta" color="textDim" font="mono">
            {kind}
          </Text>
        </Box>
      ))}
    </Box>
  );
}
