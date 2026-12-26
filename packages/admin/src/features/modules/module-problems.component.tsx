import type { StoreModule } from '@kromatv/client/modules';
import { useT } from '@kromatv/ui';
import { Callout } from '@kromatv/ui/kit';
import { useNewestText, useRefusalText } from '#admin/features/modules/module-refusal';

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
  entry: StoreModule | undefined;
  unmet: readonly string[];
  withdrawn: boolean;
}

/** What went wrong with the last change, what keeps this server from the
 *  catalog's version, what the module needs and nothing gives, and that no
 *  registry lists it any more. */
export function Problems({ failure, entry, unmet, withdrawn }: Readonly<ProblemsProps>) {
  const t = useT();
  const refusal = useRefusalText(entry);
  const newest = useNewestText(entry);
  const inert = t('admin.modulesUnmetHint', { needs: unmet.join(', ') });
  return (
    <>
      <Problem text={failure} tone="danger" />
      <Problem text={refusal} tone={entry?.updateBlocked ? 'neutral' : 'danger'} />
      <Problem text={newest} tone="neutral" />
      <Problem text={unmet.length > 0 ? inert : null} tone="danger" />
      <Problem text={withdrawn ? t('admin.modulesWithdrawnHint') : null} tone="danger" />
    </>
  );
}
