import { useT } from '@kromatv/ui';
import { Callout } from '@kromatv/ui/kit';
import { useNewestText, useRefusalText } from '#admin/features/modules/module-refusal';
import type { KnownModule } from '#admin/features/modules/module-relations';

interface ProblemProps {
  text: string | null | undefined;
  tone: 'danger' | 'neutral';
}

function Problem({ text, tone }: Readonly<ProblemProps>) {
  return text ? (
    <Callout.Root tone={tone} size="sm">
      <Callout.Title>{text}</Callout.Title>
    </Callout.Root>
  ) : null;
}

interface ProblemsProps {
  failure: string | null | undefined;
  module: KnownModule;
  unmet: readonly string[];
  withdrawn: boolean;
}

function waitingVersion({ installed, entry }: KnownModule): string | null {
  return entry?.compatible && entry.version !== installed?.version ? entry.version : null;
}

function useKeptText(module: KnownModule): string | null {
  const t = useT();
  const { installed } = module;
  const newest = waitingVersion(module);
  return newest && installed?.origin?.held
    ? t('admin.moduleStore.versionKept', { version: installed.version, newest })
    : null;
}

/** What went wrong with the last change, what keeps this server from the
 *  catalog's version or a newer one, the version that waits while the operator
 *  keeps this one, what the module needs and nothing gives, and that no
 *  registry lists it any more. */
export function Problems({ failure, module, unmet, withdrawn }: Readonly<ProblemsProps>) {
  const t = useT();
  const { entry } = module;
  const refusal = useRefusalText(entry);
  const newest = useNewestText(entry);
  const inert = t('admin.modulesUnmetHint', { needs: unmet.join(', ') });
  return (
    <>
      <Problem text={failure} tone="danger" />
      <Problem text={refusal} tone={entry?.updateBlocked ? 'neutral' : 'danger'} />
      <Problem text={newest} tone="neutral" />
      <Problem text={useKeptText(module)} tone="neutral" />
      <Problem text={unmet.length > 0 ? inert : null} tone="danger" />
      <Problem text={withdrawn ? t('admin.modulesWithdrawnHint') : null} tone="danger" />
    </>
  );
}
