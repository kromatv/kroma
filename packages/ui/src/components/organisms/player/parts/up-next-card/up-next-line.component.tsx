import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { NO_OUTLINE } from '#ui/lib/field/field-shell';
import type { UpNextCardProps, UpNextItem } from './up-next-card.component';
import { placeholderGradient } from './up-next-face.component';

const STILL_W = 128;

const sDefinition = styles({
  line: { row: true, align: 'center', gap: 14, radius: 'lg' },
  still: { w: STILL_W, aspect: 16 / 9, radius: 'lg', overflow: 'hidden', shrink: 0 },
});

const factsOf = ({ subtitle, categoryLabel }: UpNextItem): string =>
  [subtitle, categoryLabel].filter(Boolean).join(' · ');

function LineFace({ item }: Readonly<{ item: UpNextItem }>) {
  const s = useStyles(sDefinition);
  const { posterUrl = null } = item;
  const facts = factsOf(item);
  return (
    <>
      <Box style={s.still}>
        <Img src={posterUrl} background={placeholderGradient(item.id)} fill priority />
      </Box>
      <Box flex minW={0} gap={4}>
        <Text variant="label" lines={2}>
          {item.title}
        </Text>
        {facts ? (
          <Text variant="meta" color="textMuted" lines={1}>
            {facts}
          </Text>
        ) : null}
      </Box>
    </>
  );
}

/** One title of the up-next sheet on a phone: its still, and its name beside it
 *  where there is room to read it. */
export function UpNextLine({
  item,
  onActivate,
  autoFocus,
  interactive = true,
}: Readonly<Omit<UpNextCardProps, 'width'>>) {
  const s = useStyles(sDefinition);
  const face = <LineFace item={item} />;
  if (!interactive) {
    return <Box style={s.line}>{face}</Box>;
  }
  return (
    <Focusable
      label={item.title}
      onPress={() => onActivate(item)}
      autoFocus={autoFocus}
      style={[s.line, NO_OUTLINE]}
    >
      {face}
    </Focusable>
  );
}
