import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Tooltip } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import {
  type AdminModule,
  declaresNothing,
  type ModuleOrigin,
} from '#admin/shared/module-api/module-api';
import { Pill } from '#admin/shared/pills/pill.component';

const SOURCE_KEY = {
  registry: 'admin.modulesSourceRegistry',
  upload: 'admin.modulesSourceUpload',
  url: 'admin.modulesSourceUrl',
  unknown: 'admin.modulesSourceUnknown',
} as const satisfies Record<ModuleOrigin['kind'], MessageKey>;

/** Where an installed module came from, or null where nothing tells. */
export function sourceKey(m: AdminModule): MessageKey | null {
  if (!m.origin) {
    return 'admin.modulesSourceBuiltIn';
  }
  if (m.origin.localBuild || m.origin.kind === 'unknown') {
    return null;
  }
  return SOURCE_KEY[m.origin.kind];
}

const FLAG_TONE = {
  accent: { ink: 'accentText', bg: 'accentSoft' },
  danger: { ink: 'danger', bg: 'danger/13' },
} as const;

interface FlagProps {
  shown: boolean;
  tone: keyof typeof FLAG_TONE;
  hint?: string;
  children: ReactNode;
}

function Flag({ shown, tone, hint, children }: Readonly<FlagProps>) {
  if (!shown) {
    return null;
  }
  const pill = (
    <Pill {...FLAG_TONE[tone]} variant="overline">
      {children}
    </Pill>
  );
  return hint ? <Tooltip label={hint}>{pill}</Tooltip> : pill;
}

/** An installed module, and what the catalog says of it. */
export interface FlagsProps {
  m: AdminModule;
  update: string | undefined;
  withdrawn: boolean;
}

function RegistryFlags({ update, withdrawn }: Readonly<Omit<FlagsProps, 'm'>>) {
  const t = useT();
  return (
    <>
      <Flag shown={withdrawn} tone="danger" hint={t('admin.modulesWithdrawnHint')}>
        {t('admin.modulesWithdrawn')}
      </Flag>
      <Flag shown={update !== undefined} tone="accent">
        {t('admin.modulesUpdateChip', { version: update ?? '' })}
      </Flag>
    </>
  );
}

function OriginFlags({ origin }: Readonly<Pick<AdminModule, 'origin'>>) {
  const t = useT();
  return (
    <>
      <Flag
        shown={origin?.localBuild === true}
        tone="danger"
        hint={t('admin.modulesLocalBuildHint')}
      >
        {t('admin.modulesLocalBuild')}
      </Flag>
      <Flag
        shown={origin?.held === true}
        tone="accent"
        hint={t('admin.moduleStore.versionKeepHint')}
      >
        {t('admin.moduleStore.kept')}
      </Flag>
    </>
  );
}

/** What sets an installed module apart: an update, an access it does not
 *  declare, a build of one's own, a version it is kept at, a missing module. */
export function Flags({ m, ...registry }: Readonly<FlagsProps>) {
  const t = useT();
  const unmet = m.enabled ? (m.unmet ?? []) : [];
  return (
    <>
      <Flag shown={declaresNothing(m)} tone="accent" hint={t('admin.modulesUndeclaredHint')}>
        {t('admin.modulesUndeclared')}
      </Flag>
      <OriginFlags origin={m.origin} />
      <RegistryFlags {...registry} />
      <Flag
        shown={unmet.length > 0}
        tone="danger"
        hint={t('admin.modulesUnmetHint', { needs: unmet.join(', ') })}
      >
        {t('admin.modulesUnmet')}
      </Flag>
    </>
  );
}
