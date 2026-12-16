import type { RequestKind } from '@kromatv/client/requests';
import { useT } from '@kromatv/ui';
import { Pill } from '#admin/shared/pills/pill.component';
import { kindMeta } from '#admin/shared/pills/pipeline-meta';

/** Whether a requested or followed title is a film or a show, as the pill the
 *  pipeline draws for the same kind. */
export function KindPill({ kind }: Readonly<{ kind: RequestKind }>) {
  const t = useT();
  const km = kindMeta(kind === 'show' ? 'series' : 'film');
  return (
    <Pill ink={km.color} bg={km.bg} variant="overline">
      {t(`pipeline.type.${km.typeKey}`)}
    </Pill>
  );
}
