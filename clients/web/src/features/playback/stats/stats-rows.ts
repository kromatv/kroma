import type { MessageKey } from '@kromatv/i18n';
import type { PlayerStats } from '@kromatv/ui';
import { formatTimecode as clock, type Language } from '@kromatv/ui/intl';
import { z } from 'zod';
import type { EngineLiveStats } from '#web/features/playback/stats/engine-stats';
import { bitRate, dimensions, weight } from '#web/features/playback/stats/stats-format';
import type { ElementFacts, WebStatsInput } from '#web/features/playback/stats/stats-input';

const READY = ['HAVE_NOTHING', 'HAVE_METADATA', 'HAVE_CURRENT', 'HAVE_FUTURE', 'HAVE_ENOUGH'];
const NETWORK = ['EMPTY', 'IDLE', 'LOADING', 'NO_SOURCE'];

// Only Chromium says how the browser is connected.
const Connected = z.object({
  connection: z.object({ downlink: z.number(), effectiveType: z.string().optional() }),
});

type Row = readonly [label: MessageKey, value: string | undefined];

function mediaRows(s: WebStatsInput, v: ElementFacts): Row[] {
  const { item, useHls } = s;
  const position = clock(s.cur);
  return [
    ['stats.title2', item.title],
    ['stats.container', item.container.toUpperCase()],
    ['stats.position', useHls ? `${position} · rel ${v.currentTime.toFixed(0)}s` : position],
    ['stats.size', weight(s.bytes, s) ?? '…'],
    ['stats.anchor', useHls ? `${clock(s.anchor)} (${s.baseSec.toFixed(0)}s)` : undefined],
  ];
}

function stallCount({ stalls, bufferingSec }: EngineLiveStats): string | undefined {
  if (stalls === undefined) {
    return undefined;
  }
  return bufferingSec ? `${stalls} (${bufferingSec.toFixed(1)}s)` : `${stalls}`;
}

function engineRows(engine: EngineLiveStats, language: Language): Row[] {
  return [
    ['stats.streamBitrate', bitRate(engine.streamBitrateKbps, language)],
    ['stats.bandwidth', bitRate(engine.estBandwidthKbps, language)],
    ['stats.stalls', stallCount(engine)],
    ['stats.downloaded', weight(engine.bytesDownloaded, language)],
    ['stats.codecs', engine.currentCodecs || undefined],
  ];
}

function transportRows(s: WebStatsInput, v: ElementFacts): Row[] {
  return [
    ...(s.engine ? engineRows(s.engine, s) : []),
    ['stats.state', `${READY[v.readyState]} · NET_${NETWORK[v.networkState]}`],
  ];
}

function shownSize(v: ElementFacts): string {
  const pixelRatio = typeof window === 'undefined' ? 1 : window.devicePixelRatio;
  const size = dimensions(
    Math.round(v.clientWidth * pixelRatio),
    Math.round(v.clientHeight * pixelRatio),
  );
  return size ? `${size} @${pixelRatio}x` : '-';
}

function connection(): string {
  const connected = Connected.safeParse(globalThis.navigator);
  if (!connected.success || !connected.data.connection.downlink) {
    return '-';
  }
  const { downlink, effectiveType = '' } = connected.data.connection;
  return `${downlink} Mb/s · ${effectiveType}`;
}

function clientRows(s: WebStatsInput, v: ElementFacts): Row[] {
  const { volume, muted, playbackRate } = v;
  return [
    ['stats.display', shownSize(v)],
    ['stats.volume', `${Math.round(volume * 100)}%${muted ? s.t('stats.volumeMuted') : ''}`],
    ['stats.speed', playbackRate === 1 ? undefined : `${playbackRate.toFixed(2)}×`],
    ['stats.connection', connection()],
  ];
}

/** The figures under the headlines, each `group` a titled column of the panel.
 * One that is not known is left out. */
export function statsRows(s: WebStatsInput, v: ElementFacts): NonNullable<PlayerStats['extra']> {
  const groups: [MessageKey, Row[]][] = [
    ['stats.groupMedia', mediaRows(s, v)],
    ['stats.groupTransport', transportRows(s, v)],
    ['stats.groupClient', clientRows(s, v)],
  ];
  return groups.flatMap(([group, rows]) =>
    rows.flatMap(([label, value]) =>
      value === undefined ? [] : [{ group: s.t(group), label: s.t(label), value }],
    ),
  );
}
