import { ItemId, type RematchKind, ShowId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, Button, classes, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import {
  FOOTER_RULE,
  MODAL_BODY,
  MODAL_LAYER,
  modalPanel,
} from '#web/features/catalog/rematch/modal-shell';
import { RematchBody } from '#web/features/catalog/rematch/rematch-body.component';
import { RematchHeading } from '#web/features/catalog/rematch/rematch-heading.component';
import { useCandidates } from '#web/features/catalog/rematch/use-candidates.hook';
import { type Match, useMatch } from '#web/features/catalog/rematch/use-match.hook';
import { MODAL_SCRIM } from '#web/shared/ui';
import type { DialogProps } from '#web/shared/ui/dialog/dialog-on-demand';

const WIDTH = 1024;

export type RematchProps = { kind: RematchKind; id: string; title: string };
export type RematchOutcome = 'applied' | 'dismissed' | 'edit';

export function RematchPanel({ call, kind, id, title }: DialogProps<RematchProps, RematchOutcome>) {
  const scope = useStyleScope();
  useThemeVersion();
  const t = useT();
  const subject = { kind, subjectId: kind === 'show' ? ShowId.parse(id) : ItemId.parse(id) };
  const search = useCandidates(subject);
  const match = useMatch(subject, () => call.end('applied'));
  const dismiss = () => call.end('dismissed');

  return (
    <>
      <button
        type="button"
        aria-label={t('common.close')}
        tabIndex={-1}
        onClick={dismiss}
        className={classes(MODAL_SCRIM)}
      />
      <div className={classes(MODAL_LAYER)}>
        <section className={classes(...modalPanel(WIDTH, scope))}>
          <RematchHeading title={title} search={search} onClose={dismiss} />
          <div className={classes(MODAL_BODY)}>
            <RematchBody search={search} match={match} onEdit={() => call.end('edit')} />
          </div>
          {search.found?.pinned ? <Unpin match={match} /> : null}
        </section>
      </div>
    </>
  );
}

function Unpin({ match }: Readonly<{ match: Match }>) {
  const t = useT();
  const { applying, apply } = match;
  return (
    <Box px={28} py={16} style={FOOTER_RULE}>
      <Button
        block
        variant="glass"
        size="sm"
        label={t('rematch.reset')}
        onPress={() => apply(null)}
        loading={applying === 'reset'}
        disabled={applying !== null && applying !== 'reset'}
      />
    </Box>
  );
}
