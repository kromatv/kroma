import type { BuildInfo } from 'virtual:build-info';
import type { Health } from '@kromatv/client/media';
import { commitLabel, formatBuildDate } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Divider, Row, StatusDot, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { clientStamp, serverStamp, stampLabel } from '#web/shared/lib/device/version-stamp';

const UNKNOWN = '…';

const sDefinition = styles({
  value: { fontVariant: ['tabular-nums'], fontWeight: '600' },
});

function SectionHead({ title, children }: Readonly<{ title: string; children?: ReactNode }>) {
  return (
    <Row gap={8} pt={12} pb={4}>
      <Text variant="overline" color="text/40">
        {title}
      </Text>
      {children}
    </Row>
  );
}

function InfoRow({ label, value }: Readonly<{ label: string; value: ReactNode }>) {
  const s = useStyles(sDefinition);
  return (
    <Row between gap={16} py={8}>
      <Text variant="meta" color="textMuted" shrink={0}>
        {label}
      </Text>
      <Text variant="meta" lines={1} minW={0} shrink={1} textAlign="end" style={s.value}>
        {value}
      </Text>
    </Row>
  );
}

/** The build this client runs: its version, its commit and when it was made. */
export function ClientReport({ info }: Readonly<{ info: BuildInfo }>) {
  const t = useT();
  const locale = useLocale();
  const commit = (
    <Text variant="meta" font="mono">
      {commitLabel(info.commit, info.dirty)} · {info.branch}
    </Text>
  );
  return (
    <>
      <Divider spacing={6} />
      <SectionHead title={t('nav.versionClient')} />
      <InfoRow label={t('settings.version')} value={stampLabel(clientStamp(info), t)} />
      <InfoRow label={t('settings.commit')} value={commit} />
      <InfoRow label={t('settings.builtAt')} value={formatBuildDate(info.buildDate, locale)} />
    </>
  );
}

function ServerName({ health }: Readonly<{ health: Health }>) {
  return (
    <Row minW={0} gap={6}>
      <StatusDot online={health.status === 'ok'} size={6} />
      <Text variant="meta" color="text/70" lines={1}>
        {health.name}
      </Text>
    </Row>
  );
}

function useContents(health: Health): string {
  const t = useT();
  return [
    t('settings.libraryCount', { count: health.libraries }),
    t('settings.mediaCount', { count: health.items }),
    t('browse.count.series', { count: health.shows }),
  ].join(' · ');
}

function ServerFacts({ health }: Readonly<{ health: Health }>) {
  const t = useT();
  const contents = useContents(health);
  return (
    <>
      <InfoRow label={t('settings.version')} value={stampLabel(serverStamp(health), t)} />
      <InfoRow label={t('settings.content')} value={contents} />
    </>
  );
}

function UnknownFacts() {
  const t = useT();
  return (
    <>
      <InfoRow label={t('settings.version')} value={UNKNOWN} />
      <InfoRow label={t('settings.content')} value={UNKNOWN} />
    </>
  );
}

/** The server this screen talks to, its version and what it holds. `health` is
 * missing until it has answered. */
export function ServerReport({ health }: Readonly<{ health?: Health }>) {
  const t = useT();
  return (
    <>
      <Divider spacing={6} />
      <SectionHead title={t('nav.versionServer')}>
        {health ? <ServerName health={health} /> : null}
      </SectionHead>
      {health ? <ServerFacts health={health} /> : <UnknownFacts />}
    </>
  );
}
