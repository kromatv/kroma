// Under 1.0x the player runs dry; `-readrate` caps a healthy session at 2.0x.

import type { LiveTranscode, Transcodes } from '@kromatv/client/admin';
import { TABULAR } from '@kromatv/module-sdk';
import { type Format, useFormat, useT } from '@kromatv/ui';
import {
  Box,
  type ColorValue,
  Divider,
  Icon,
  ListRow,
  Row,
  Section,
  Surface,
  Text,
  styles,
} from '@kromatv/ui/kit';
import {
  effortName,
  encoderName,
  engineName,
  KV1,
} from '#admin/features/dashboard/dashboard-encoder-name';
import { RestingGroup } from '#admin/features/dashboard/dashboard-resting.component';
import { transcodeName } from '#admin/features/dashboard/dashboard-transcode-name';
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

const SOUNDS: Partial<Record<string, string>> = { ac3: 'Dolby 5.1', aac6: 'AAC 5.1' };

function soundLabel(s: LiveTranscode, t: ReturnType<typeof useT>) {
  if (!s.transcodesAudio) {
    return t('admin.tcAudioCopy');
  }
  const [codec, levels] = s.audio.split('-');
  const name = SOUNDS[codec ?? ''] ?? 'AAC';
  return levels ? `${name} · ${levels}` : name;
}

function producedSpan(s: LiveTranscode, t: ReturnType<typeof useT>, fmt: Format) {
  const fromMs = (s.startSecs ?? s.anchorSecs) * 1000;
  if (s.outTimeMs <= 0 || s.outTimeMs < fromMs) {
    return '-';
  }
  return t('admin.tcProducedSpan', { from: fmt.timecode(fromMs), to: fmt.timecode(s.outTimeMs) });
}

/** A device that is listed and unusable looks like none at all, so the reason is said. */
function HardwareLine({ hardware }: Readonly<Pick<Transcodes, 'hardware'>>) {
  const t = useT();
  return (
    <ListRow.Root icon="cpu">
      <ListRow.Label>{encoderName(hardware.accel, t)}</ListRow.Label>
      <ListRow.Hint>
        {hardware.accelerated ? hardware.reason : t('admin.tcSoftwareWarning')}
      </ListRow.Hint>
    </ListRow.Root>
  );
}

function MadeBy({ s }: Readonly<{ s: LiveTranscode }>) {
  const t = useT();
  return (
    <>
      {s.engine ? (
        <StatField label={t('admin.tcEngine')} ink={s.engine === KV1 ? 'success' : undefined}>
          {engineName(s.engine)}
        </StatField>
      ) : null}
      {s.transcodesVideo ? (
        <StatField label={t('admin.tcPipeline')} ink={s.onTheCpu ? 'accent' : 'success'}>
          {encoderName(s.accel, t)}
          {s.onTheCpu ? ` · ${effortName(s.effort, t)}` : ''}
        </StatField>
      ) : null}
    </>
  );
}

function ProcessStats({ s }: Readonly<{ s: LiveTranscode }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <>
      <StatField label={t('admin.tcCpu')} style={TABULAR}>
        {s.cpu == null ? '-' : `${fmt.decimal(s.cpu, 1)} %`}
      </StatField>
      <StatField label={t('admin.tcFps')} style={TABULAR}>
        {fmt.decimal(s.fps, 1)}
      </StatField>
    </>
  );
}

function TranscodeStats({ s }: Readonly<{ s: LiveTranscode }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Row wrap gapX={26} gapY={10}>
      <MadeBy s={s} />
      {s.engine === KV1 ? null : <ProcessStats s={s} />}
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

const row = styles({ engine: { between: true, gap: 16, '@md': { row: true } } });

function TranscodeRow({ s }: Readonly<{ s: LiveTranscode }>) {
  const t = useT();
  const fmt = useFormat();
  const tone = speedTone(s.speed);
  const heavy = s.transcodesVideo && s.onTheCpu;
  const name = transcodeName(s, t);

  return (
    <Surface elevated pad="none" border="border" px={20} py={16} gap={12}>
      <Box style={row.engine}>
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

const isAtWork = (s: LiveTranscode) => !s.resting;

function Transcoding({ data }: Readonly<{ data: Transcodes }>) {
  const t = useT();
  const { sessions, hardware } = data;
  const atWork = sessions.filter(isAtWork);
  return (
    <Box gap={14}>
      <ListRow.Group>
        <HardwareLine hardware={hardware} />
        {atWork.length === 0 ? (
          <ListRow.Root icon="transform">
            <ListRow.Label>{t('admin.tcNone')}</ListRow.Label>
          </ListRow.Root>
        ) : null}
      </ListRow.Group>
      {atWork.map((s) => (
        <TranscodeRow key={s.id} s={s} />
      ))}
      <RestingGroup sessions={sessions} />
    </Box>
  );
}

export function TranscodingSection({ poll }: Readonly<{ poll: PolledState<Transcodes> }>) {
  const t = useT();
  const fmt = useFormat();
  const { data } = poll;
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.transcoding')}</Section.Title>
      </Section.Header>
      <Polled poll={firstRead(poll)} rows={2}>
        {(shown) => <Transcoding data={shown} />}
      </Polled>
      {data ? (
        <Section.Footer>
          {t('admin.tcSummary', {
            live: data.sessions.filter(isAtWork).length,
            encoding: data.encoding,
            cache: fmt.bytes(data.cacheBytes),
          })}
        </Section.Footer>
      ) : null}
    </Section.Root>
  );
}
