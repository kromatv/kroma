import { TITLE_LETTERS } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, type LetterRange, AlphabetRail as Rail, useBreakpoint } from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';

/** What a grid gives up at its end so no poster runs under the rail. */
export const RAIL_RESERVE = 40;

interface AlphabetRailProps {
  available: ReadonlySet<string>;
  range?: LetterRange | undefined;
  onJump: (letter: string) => void;
}

/** The catalogue's A to Z down the screen's end edge: a thumb's pitch when compact, scaled with the window when wider. */
export function AlphabetRail({ available, range, onJump }: Readonly<AlphabetRailProps>) {
  const t = useT();
  const { EdgeDock, feedback } = useAppPlatform();
  const size = useBreakpoint() === 'base' ? 'sm' : 'md';
  const label = t('browse.letterNav');
  const jump = (letter: string) => {
    feedback?.('selection');
    onJump(letter);
  };

  return (
    <EdgeDock>
      <Box role="navigation" accessibilityLabel={label}>
        <Rail.Root size={size} range={range} onJump={jump} label={label}>
          {TITLE_LETTERS.map((letter) => (
            <Rail.Item
              key={letter}
              value={letter}
              disabled={!available.has(letter)}
              label={t('browse.jumpToLetter', { letter })}
            />
          ))}
        </Rail.Root>
      </Box>
    </EdgeDock>
  );
}
