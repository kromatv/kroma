import { useRef, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { useStyles } from '#ui/core';
import { REPORT_CATEGORIES } from '#ui/lib/player/report-categories';
import { useT } from '#ui/services/i18n';
import type { PlayerReportCategory } from '../../../media-types';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { panel } from './panel-style';
import { SelectRow } from './select-row.component';

// A category and nothing else: no free-text field mid-film. Details belong to
// the detail page's report screen.
interface ReportPanelProps {
  onReport: (category: PlayerReportCategory) => Promise<void>;
}

export function ReportPanel({ onReport }: Readonly<ReportPanelProps>) {
  const panelScoped = useStyles(panel);

  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');

  // In-flight is a ref, not `state`: a press reads it at press time, whereas
  // `state` is whatever the last committed render closed over. After a failure
  // that difference drops the viewer's retry if they press before React has
  // re-rendered.
  const sending = useRef(false);
  const pick = (i: number) => {
    const category = REPORT_CATEGORIES[i]?.key;
    if (!category || sending.current || state === 'done') {
      return;
    }
    sending.current = true;
    setState('busy');
    onReport(category)
      .then(() => setState('done'))
      .catch(() => setState('failed'))
      .finally(() => {
        sending.current = false;
      });
  };

  // The panel becomes its own receipt rather than closing itself: closing
  // playback chrome from under the viewer loses their place in the film.
  if (state === 'done') {
    return (
      <Box style={panelScoped.panelList}>
        <Text variant="subheadingTv">{t('report.sent')}</Text>
      </Box>
    );
  }

  return (
    <FocusColumn style={panelScoped.panelList}>
      {REPORT_CATEGORIES.map((c, i) => (
        <SelectRow
          key={c.key}
          index={i}
          label={t(c.labelKey)}
          sub={t(c.hintKey)}
          autoFocus={i === 0}
          onActivate={pick}
        />
      ))}
      {state === 'failed' ? (
        <Text variant="labelTv" color="danger">
          {t('report.failed')}
        </Text>
      ) : null}
    </FocusColumn>
  );
}
