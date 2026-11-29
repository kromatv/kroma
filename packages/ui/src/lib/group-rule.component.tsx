import { Box } from '#ui/components/atoms/box';
import { Divider } from '#ui/components/atoms/divider';

/** The rule a popup list draws between two groups of its rows. */
function GroupRule() {
  return (
    <Box role="separator">
      <Divider spacing={6} />
    </Box>
  );
}

export { GroupRule };
