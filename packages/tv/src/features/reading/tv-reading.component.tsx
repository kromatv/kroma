import { Box, type FocusHandle, ScrollArea, Text, useFocusNav } from '@kromatv/ui/kit';
import { useNav, useParams } from '#tv/shared/navigation/router';
import { BrandBar, RADIAL_GROUND } from '#tv/shared/ui';

const MEASURE = 1160;
const ROOM = 40;

const readOn = (area: FocusHandle | null) => area?.focus();

/** The whole of a text another screen had to cut. The focus is on it when it is
 * longer than the page, and on Back when it is not. */
export function TvReading() {
  const { kicker, title, text } = useParams('reading');
  const nav = useNav();
  useFocusNav({ onBack: nav.back });
  return (
    <Box fill overflow="hidden" style={RADIAL_GROUND}>
      <BrandBar />
      <Box flex minH={0} w={MEASURE} self="center" pt={72} pb={64}>
        <Text variant="overlineTv" color="accentText">
          {kicker}
        </Text>
        <Text variant="titleTv" mt={8} mb={24}>
          {title}
        </Text>
        <ScrollArea focusable focusHandle={readOn} label={title} shrink={1} mx={-ROOM} radius="2xl">
          <Box px={ROOM} py={20}>
            <Text variant="bodyTv" color="text/82">
              {text}
            </Text>
          </Box>
        </ScrollArea>
      </Box>
    </Box>
  );
}
