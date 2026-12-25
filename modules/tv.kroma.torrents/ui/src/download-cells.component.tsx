// The cells of one download row.
//
// Everything that can overflow is `shrink minW={0}`, which is what makes a
// react-native-web `<Text lines={1}>` actually ellipsize (a View there does not
// shrink by default, so `max-width: 100%` never bites).

import { type MessageKey, useFormat, useT } from '@kromatv/module-sdk';
import {
  Badge,
  Box,
  type ColorValue,
  Focusable,
  Icon,
  Img,
  Progress,
  Row,
  styles,
  Text,
  Tooltip,
} from '@kromatv/ui/kit';
import { Linking } from 'react-native';
import { type LiveStat, percentOf, targetPill } from './download-state';
import { joinsSwarm } from './protocol';
import type { DownloadView } from './schemas';

const POSTER_WIDTH = 34;
const POSTER_HEIGHT = 50;

const WASH: Record<string, ColorValue> = {
  accent: 'accent/12',
  success: 'success/12',
  danger: 'danger/12',
};

const chip = styles({
  breathe: {
    animationKeyframes: 'kroma-breathe',
    animationDuration: '2s',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
});

const s = styles({
  tabular: { fontVariant: ['tabular-nums'] },
  trackerLink: { shrink: 0, radius: 'xs' },
});

/** The download's title as a thumbnail, or a film glyph where it has none. */
export function DownloadPoster({ dl }: Readonly<{ dl: DownloadView }>) {
  return (
    <Box
      w={POSTER_WIDTH}
      h={POSTER_HEIGHT}
      shrink={0}
      center
      radius={4}
      overflow="hidden"
      bg="tint/5"
    >
      {dl.posterUrl ? (
        <Img src={dl.posterUrl} fill />
      ) : (
        <Icon name="movie" size={14} color="glyphDim" />
      )}
    </Box>
  );
}

export function RowTitleCell({ dl }: Readonly<{ dl: DownloadView }>) {
  const t = useT();
  const target = targetPill(dl);
  return (
    <Row gap={12} minW={0}>
      <DownloadPoster dl={dl} />
      <Box shrink={1} minW={0} gap={3}>
        <Row gap={8} minW={0}>
          <Text variant="label" lines={1} shrink={1} minW={0}>
            {dl.title}
          </Text>
          {target ? <Badge tone="info">{target}</Badge> : null}
          {dl.tmdbId === null ? <Badge tone="warning">{t('downloads.unlinked')}</Badge> : null}
        </Row>
        <Row gap={6} minW={0}>
          <Text variant="meta" color="text/40" lines={1} shrink={1} minW={0}>
            {dl.releaseTitle}
          </Text>
          {dl.indexerName ? (
            <Text variant="meta" color="text/30" shrink={0}>
              · {dl.indexerName}
            </Text>
          ) : null}
          {dl.detailsUrl ? <TrackerLink url={dl.detailsUrl} /> : null}
        </Row>
        {dl.error ? (
          <Text variant="meta" color="dangerHover" lines={1}>
            {dl.error}
          </Text>
        ) : null}
      </Box>
    </Row>
  );
}

function TrackerLink({ url }: Readonly<{ url: string }>) {
  const label = useT()('downloads.viewOnTracker');
  return (
    <Tooltip label={label}>
      <Focusable
        role="link"
        label={label}
        onPress={() => void Linking.openURL(url)}
        style={s.trackerLink}
      >
        <Icon name="external-link" size={12} thickness={2} color="glyph" />
      </Focusable>
    </Tooltip>
  );
}

export function RowProgressCell({
  dl,
  progress,
  tone,
}: Readonly<{ dl: DownloadView; progress: number; tone: ColorValue }>) {
  const fmt = useFormat();
  const size = dl.sizeBytes;
  return (
    <Box gap={5}>
      <Progress value={progress} color={tone} thickness={5} rounded />
      <Row between gap={8} minW={0}>
        <Text variant="meta" color="text/55" style={s.tabular}>
          {percentOf(progress)}
        </Text>
        {size === null ? null : (
          <Text variant="meta" color="text/35" lines={1} style={s.tabular}>
            {`${fmt.bytes(size * progress)} / ${fmt.bytes(size)}`}
          </Text>
        )}
      </Row>
    </Box>
  );
}

/** What a download moves a second while it runs, or what it gave back so far. */
export function RowSpeedCell({
  dl,
  active,
  stat,
}: Readonly<{ dl: DownloadView; active: boolean; stat: LiveStat }>) {
  const fmt = useFormat();
  const inSwarm = joinsSwarm(dl);
  if (active) {
    return (
      <Box gap={3}>
        <Rate icon="arrow-down" tone="success" value={`${fmt.bytes(stat.downBps)}/s`} />
        {inSwarm ? <SwarmLine stat={stat} /> : null}
      </Box>
    );
  }
  if (inSwarm && dl.lifetimeUploadedBytes > 0) {
    return (
      <GivenBack uploaded={dl.lifetimeUploadedBytes} downloaded={dl.lifetimeDownloadedBytes} />
    );
  }
  return (
    <Text variant="meta" color="text/25">
      -
    </Text>
  );
}

function GivenBack({ uploaded, downloaded }: Readonly<{ uploaded: number; downloaded: number }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Box gap={3}>
      <Rate icon="arrow-up" tone="text/45" value={fmt.bytes(uploaded)} />
      {downloaded > 0 ? (
        <Text variant="meta" color="text/30" style={s.tabular}>
          {t('downloads.ratioShort', { ratio: (uploaded / downloaded).toFixed(2) })}
        </Text>
      ) : null}
    </Box>
  );
}

function SwarmLine({ stat: { upBps, peers, peersSeen } }: Readonly<{ stat: LiveStat }>) {
  const t = useT();
  const fmt = useFormat();
  const tone = peers > 0 ? 'info' : 'accent';
  return (
    <Row gap={8} minW={0}>
      <Rate icon="arrow-up" tone="text/40" value={`${fmt.bytes(upBps)}/s`} />
      <Tooltip label={t('downloads.peersDetail', { live: String(peers), seen: String(peersSeen) })}>
        <Row gap={2}>
          <Icon name="users" size={11} thickness={2} color={tone} />
          <Text variant="meta" color={tone} style={s.tabular}>
            {peersSeen > peers ? `${peers}/${peersSeen}` : peers}
          </Text>
        </Row>
      </Tooltip>
    </Row>
  );
}

function Rate({
  icon,
  tone,
  value,
}: Readonly<{ icon: 'arrow-up' | 'arrow-down'; tone: ColorValue; value: string }>) {
  return (
    <Row gap={3} minW={0}>
      <Icon name={icon} size={11} thickness={2.4} color={tone} />
      <Text variant="meta" color={tone} lines={1} style={s.tabular}>
        {value}
      </Text>
    </Row>
  );
}

export function RowAddedCell({ dl }: Readonly<{ dl: DownloadView }>) {
  const fmt = useFormat();
  return (
    <Text variant="meta" color="text/45" lines={1} style={s.tabular}>
      {fmt.elapsed(dl.grabbedAt)}
    </Text>
  );
}

export function RowStatusCell({
  status,
  tone,
  active,
}: Readonly<{ status: string; tone: ColorValue; active: boolean }>) {
  const t = useT();
  return (
    <Row self="flex-start" gap={6} px={10} py={4} radius="pill" bg={WASH[tone] ?? 'tint/7'}>
      <Box
        w={6}
        h={6}
        shrink={0}
        radius="circle"
        bg={tone}
        style={active ? chip.breathe : undefined}
      />
      <Text variant="meta" color={tone}>
        {t(`downloads.st.${status}` as MessageKey)}
      </Text>
    </Row>
  );
}
