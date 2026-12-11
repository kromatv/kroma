import { useT } from '@kromatv/ui';
import { Box, Button, Portal, Row, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useCallback, useEffect, useState } from 'react';

const STAY_MS = 6000;

interface Notice {
  text: string;
  undo: (() => void) | null;
  said: number;
}

const QUIET: Notice = { text: '', undo: null, said: 0 };

export interface MonitoringNoticeState {
  notice: Notice;
  on: boolean;
  say: (text: string, undo?: () => void) => void;
}

export function useMonitoringNotice(): MonitoringNoticeState {
  const [notice, setNotice] = useState<Notice>(QUIET);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (notice.said === 0) {
      return undefined;
    }
    const timer = setTimeout(() => setOn(false), STAY_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  const say = useCallback((text: string, undo?: () => void) => {
    setNotice((last) => ({ text, undo: undo ?? null, said: last.said + 1 }));
    setOn(true);
  }, []);
  return { notice, on, say };
}

function NoticePill({ notice }: Readonly<{ notice: Notice }>) {
  const t = useT();
  return (
    <Row gap={14} align="center" px={18} py={10} radius="pill" bg="surface2" border="borderStrong">
      <Box w={8} h={8} shrink={0} radius="circle" bg="accent" />
      <Text variant="label">{notice.text}</Text>
      {notice.undo ? (
        <Button variant="ghost" size="sm" label={t('monitoring.undo')} onPress={notice.undo} />
      ) : null}
    </Row>
  );
}

export function MonitoringNotice({
  notice,
  on,
  lifted = false,
}: Readonly<Pick<MonitoringNoticeState, 'notice' | 'on'> & { lifted?: boolean }>) {
  const s = useStyles(sDefinition);
  return (
    <Portal>
      <Box
        style={[s.bar, lifted ? s.lifted : null, on ? s.shown : s.hidden]}
        role="status"
        aria-live="polite"
        aria-hidden={!on}
      >
        <NoticePill notice={notice} />
      </Box>
    </Portal>
  );
}

const sDefinition = styles({
  bar: {
    position: 'absolute',
    bottom: 24,
    left: '50%',
    zIndex: 80,
    transition:
      'opacity var(--dur-base) var(--ease-out), transform var(--dur-base) var(--ease-out), bottom var(--dur-base) var(--ease-out)',
  },
  lifted: { bottom: 88 },
  shown: { opacity: 1, transform: [{ translateX: '-50%' }, { translateY: 0 }] },
  hidden: {
    opacity: 0,
    pointerEvents: 'none',
    transform: [{ translateX: '-50%' }, { translateY: 12 }],
  },
});
