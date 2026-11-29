import { intlLocale } from '@kromatv/i18n';
import {
  Box,
  type ColorValue,
  classes,
  Row,
  type StyleScope,
  sharedStyle,
  styles,
  Text,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';

// The log viewport shared by the "Journaux" console and the module page's
// recent-output panel: the scrolling pane, the day marks that break it up and
// the per-line grid. The filters and the follow toggle stay with the console.

import type { LogEntry } from '@kromatv/client/admin';
import { TABULAR } from '@kromatv/module-sdk';
import { useLocaleDefault } from '@kromatv/ui';

import { Fragment, useEffect, useRef } from 'react';

// A capped height, a single-axis scroll and a CSS grid have no React Native
// spelling, so the viewport and its rows stay real elements.
const sDefinition = styles({
  lines: {
    display: 'grid',
    gridTemplateColumns: 'max-content max-content minmax(0, 1fr)',
    alignItems: 'baseline',
    columnGap: 10,
    rowGap: 8,
    py: 12,
    px: 16,
  },
  fullRow: { gridColumn: '1 / -1' },
  scroller: { overflowY: 'auto' },
});

const heightOf = (maxHeight: number | string, scope: StyleScope) =>
  sharedStyle(`log:max:${maxHeight}`, { maxHeight }, scope);

/** Draws `entries` newest-last in a pane that scrolls past `maxHeight` (any CSS
 * length). With `follow`, every change re-pins the pane to the newest line. */
export function LogLines({
  entries,
  maxHeight,
  follow = false,
}: Readonly<{ entries: readonly LogEntry[]; maxHeight: number | string; follow?: boolean }>) {
  const scope = useStyleScope();
  useThemeVersion();

  const s = useStyles(sDefinition);

  const scroller = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- scroll on new lines
  useEffect(() => {
    if (follow && scroller.current) {
      scroller.current.scrollTop = scroller.current.scrollHeight;
    }
  }, [entries, follow]);

  return (
    <div ref={scroller} className={classes(s.scroller, heightOf(maxHeight, scope))}>
      <div className={classes(s.lines)}>
        {entries.map((e, i) => (
          <Fragment key={e.seq}>
            {sameDay(entries[i - 1]?.ts, e.ts) ? null : (
              <div className={classes(s.fullRow)}>
                <DayMark ts={e.ts} />
              </div>
            )}
            <LogLine entry={e} />
          </Fragment>
        ))}
      </div>
    </div>
  );
}

const LEVEL_TONE: Record<string, { bg: ColorValue; ink: ColorValue }> = {
  error: { bg: 'danger/15', ink: 'dangerHover' },
  warn: { bg: 'accentWash/15', ink: 'accentText' },
  info: { bg: 'tint/6', ink: 'textMuted' },
  debug: { bg: 'tint/4', ink: 'textDim' },
  trace: { bg: 'tint/4', ink: 'textDim' },
};

const INFO_TONE = { bg: 'tint/6', ink: 'textMuted' } as const;

const MESSAGE_MIN = 160;

function sameDay(a: number | undefined, b: number): boolean {
  if (!a) {
    return false;
  }
  return new Date(a).toDateString() === new Date(b).toDateString();
}

// Every line carries a clock, so the date belongs where it changes rather than
// on all of them: a log read top to bottom is otherwise a column of times that
// silently crosses midnight.
function DayMark({ ts }: Readonly<{ ts: number }>) {
  const locale = useLocaleDefault();
  return (
    <Row align="center" gap={10} pt={10} pb={6}>
      <Text variant="overline" color="textDim" shrink={0}>
        {new Date(ts).toLocaleDateString(intlLocale(locale), {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })}
      </Text>
      <Box flex minH={0} h={1} bg="tint/8" />
    </Row>
  );
}

function LogLine({ entry }: Readonly<{ entry: LogEntry }>) {
  const locale = useLocaleDefault();
  const time = new Date(entry.ts).toLocaleTimeString(intlLocale(locale), { hour12: false });
  const tone = LEVEL_TONE[entry.level] ?? INFO_TONE;
  return (
    <>
      <Text variant="meta" font="mono" color="textDim" style={TABULAR}>
        {time}
      </Text>
      <Box radius="xs" bg={tone.bg} px={6}>
        <Text variant="overline" color={tone.ink} textAlign="center" lines={1}>
          {entry.level}
        </Text>
      </Box>
      <Row wrap align="baseline" gapX={8} gapY={4} minW={0}>
        {entry.source === 'core' ? null : (
          <Box shrink={0} maxW="100%" radius="xs" bg="accentSoft" px={6}>
            <Text variant="overline" color="accentText" lines={1}>
              {entry.source.replace(/^dev\.kroma\./, '')}
            </Text>
          </Box>
        )}
        <Text variant="meta" font="mono" color="textMuted" flex={1} minW={MESSAGE_MIN}>
          {entry.target ? <Text color="textDim">{entry.target}: </Text> : null}
          {entry.message}
        </Text>
      </Row>
    </>
  );
}
