// What the box is re-encoding right now. The rest of the dashboard shows what a
// viewer asked for; this shows what the server had to spend to answer, which
// until now was invisible: a remux is a child ffmpeg, so the CPU chart read as
// idle while the machine sat at 100%.
// Below this the encoder is producing less than a second of film per second and
// the player will run dry; `-readrate` caps a healthy session at 2.0x, so the
// warning band is the stretch where it has stopped keeping its lead.

import type { LiveTranscode, Transcodes } from '@kromatv/client/admin';
import { TABULAR } from '@kromatv/module-sdk';
import { type Format, useFormat, useT } from '@kromatv/ui';
import {
  Box,
  type ColorValue,
  Divider,
  EmptyState,
  Icon,
  Row,
  Section,
  Surface,
  Text,
} from '@kromatv/ui/kit';
import { effortName, encoderName } from '#admin/features/dashboard/dashboard-encoder-name';
import { firstRead, Polled, type PolledState } from '#admin/shared/page/poll-status.component';
import { Pill, PillDot } from '#admin/shared/pills/pill.component';
import { StatField } from '#admin/features/dashboard/stat-field.component';

const FALLING_BEHIND = 1;
const NO_LEAD = 1.3;

type Tone = { ink: ColorValue; bg: ColorValue };

const OK: Tone = { ink: 'success', bg: 'success/14' };
const WARN: Tone = { ink: 'accent', bg: 'accentWash/16' };
const BAD: Tone = { ink: 'danger', bg: 'danger/14' };

function speedTone(speed: number): Tone {
  if (speed <= 0) {
    return { ink: 'textMuted', bg: 'tint/6' };
  }
  if (speed < FALLING_BEHIND) {
    return BAD;
  }
  return speed < NO_LEAD ? WARN : OK;
}

function frame(w?: number | null, h?: number | null) {
  return w && h ? `${w}×${h}` : null;
}

// `h264-1080` is the wire token; what an operator wants to read is the box the
// picture is being fitted into.
function pictureLabel(s: LiveTranscode, t: ReturnType<typeof useT>) {
  if (!s.transcodesVideo) {
    return t('admin.tcVideoCopy');
  }
  const from = frame(s.sourceWidth, s.sourceHeight);
  const to = frame(s.targetWidth, s.targetHeight);
  if (from && to) {
    return `${from} → ${to}`;
  }
  return to ?? t('admin.tcVideoReencode');
}

function soundLabel(s: LiveTranscode, t: ReturnType<typeof useT>) {
  if (!s.transcodesAudio) {
    return t('admin.tcAudioCopy');
  }
  return s.audio === 'aac' ? 'AAC' : `AAC · ${s.audio.replace('aac-', '')}`;
}

function title(s: LiveTranscode, t: ReturnType<typeof useT>) {
  const name = s.showTitle ?? s.title;
  if (!name) {
    return t('admin.tcUnknownTitle');
  }
  if (s.season == null) {
    return name;
  }
  return `${name} · ${t('admin.episodeShort', { season: s.season, episode: s.episode ?? '' })}`;
}

function producedSpan(s: LiveTranscode, t: ReturnType<typeof useT>, fmt: Format) {
  const fromMs = (s.startSecs ?? s.anchorSecs) * 1000;
  if (s.outTimeMs <= 0 || s.outTimeMs < fromMs) {
    return '-';
  }
  return t('admin.tcProducedSpan', { from: fmt.timecode(fromMs), to: fmt.timecode(s.outTimeMs) });
}

/** The line that says which silicon the host settled on, and why. A device that
 *  is present, listed and unusable looks exactly like no device at all, so the
 *  reason is the half an operator can act on. */
function HardwareLine({ hardware }: Readonly<Pick<Transcodes, 'hardware'>>) {
  const t = useT();
  const tone = hardware.accelerated ? OK : WARN;
  return (
    <Row gap={10} wrap>
      <Pill ink={tone.ink} bg={tone.bg} leading={<Icon name="cpu" size={13} color={tone.ink} />}>
        {encoderName(hardware.accel, t)}
      </Pill>
      <Text variant="meta" color="textDim" lines={2}>
        {hardware.accelerated ? hardware.reason : t('admin.tcSoftwareWarning')}
      </Text>
    </Row>
  );
}

function TranscodeStats({ s }: Readonly<{ s: LiveTranscode }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Row wrap gapX={26} gapY={10}>
      <StatField label={t('admin.tcPipeline')} ink={s.onTheCpu ? 'accent' : 'success'}>
        {encoderName(s.accel, t)}
        {s.onTheCpu ? ` · ${effortName(s.effort, t)}` : ''}
      </StatField>
      <StatField label={t('admin.tcCpu')} style={TABULAR}>
        {s.cpu == null ? '-' : `${fmt.decimal(s.cpu, 1)} %`}
      </StatField>
      <StatField label={t('admin.tcFps')} style={TABULAR}>
        {fmt.decimal(s.fps, 1)}
      </StatField>
      <StatField label={t('admin.tcProduced')} style={TABULAR}>
        {producedSpan(s, t, fmt)}
      </StatField>
      <StatField label={t('admin.tcSegments')} style={TABULAR}>
        {s.segments} · {fmt.bytes(s.bytes)}
      </StatField>
      {s.dropped > 0 ? (
        <StatField label={t('admin.tcDropped')} ink="danger" style={TABULAR}>
          {s.dropped}
        </StatField>
      ) : null}
    </Row>
  );
}

function TranscodeRow({ s }: Readonly<{ s: LiveTranscode }>) {
  const t = useT();
  const fmt = useFormat();
  const tone = speedTone(s.speed);
  const heavy = s.transcodesVideo && s.onTheCpu;
  const name = title(s, t);

  return (
    <Surface elevated pad="none" border="border" px={20} py={16} gap={12}>
      <Box row={{ base: false, md: true }} between gap={16}>
        <Box flex minW={0} gap={4}>
          <Text variant="h2" lines={1}>
            {name}
          </Text>
          <Text variant="meta" color="textDim">
            {pictureLabel(s, t)} · {soundLabel(s, t)}
          </Text>
        </Box>
        <Row gap={8} shrink={0}>
          {heavy ? (
            <Pill ink={WARN.ink} bg={WARN.bg}>
              {t('admin.tcOnTheCpu')}
            </Pill>
          ) : null}
          <Pill ink={tone.ink} bg={tone.bg} leading={<PillDot tone={tone.ink} pulse={s.running} />}>
            {s.speed > 0 ? `${fmt.decimal(s.speed, 2)}×` : t('admin.tcStarting')}
          </Pill>
        </Row>
      </Box>

      {s.speed > 0 && s.speed < FALLING_BEHIND ? (
        <Row gap={8} radius="sm" bg="danger/10" px={12} py={8}>
          <Icon name="alert-triangle" size={14} color="danger" />
          <Text variant="meta" color="danger">
            {t('admin.tcTooSlow')}
          </Text>
        </Row>
      ) : null}

      <Divider />
      <TranscodeStats s={s} />
    </Surface>
  );
}

function Summary({ data }: Readonly<{ data: Transcodes }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Text variant="label" color="textMuted">
      {t('admin.tcSummary', {
        live: data.sessions.length,
        encoding: data.encoding,
        cache: fmt.bytes(data.cacheBytes),
      })}
    </Text>
  );
}

function Transcoding({ data }: Readonly<{ data: Transcodes }>) {
  const t = useT();
  const { sessions, hardware } = data;
  return (
    <Box gap={sessions.length === 0 ? 0 : 14}>
      <HardwareLine hardware={hardware} />
      {sessions.length === 0 ? (
        <EmptyState.Root size="sm" icon="transform">
          <EmptyState.Title>{t('admin.tcNone')}</EmptyState.Title>
        </EmptyState.Root>
      ) : null}
      {sessions.map((s) => (
        <TranscodeRow key={s.id} s={s} />
      ))}
    </Box>
  );
}

export function TranscodingSection({ poll }: Readonly<{ poll: PolledState<Transcodes> }>) {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.transcoding')}</Section.Title>
        <Section.Actions>{poll.data ? <Summary data={poll.data} /> : null}</Section.Actions>
      </Section.Header>
      <Polled poll={firstRead(poll)} rows={2}>
        {(data) => <Transcoding data={data} />}
      </Polled>
    </Section.Root>
  );
}
