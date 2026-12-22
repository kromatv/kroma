import { useAsyncAction, useT } from '@kromatv/module-sdk';
import { Box, Dialog, Row, Spinner } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { createCallable } from 'react-call';
import type { LimitsView } from './api.gen';
import { useTorrentsApi } from './api.hook';
import { CeilingField } from './ceiling-field.component';
import { CEILINGS, NO_LIMITS } from './engine-limits';
import { FailureNote } from './failure-note.component';

/** How fast the engine may go and how much of it may run at once. Opened with
 *  `LimitsModal.call()`; resolves `true` once saved. */
export const LimitsModal = createCallable<void, boolean>(({ call }) => {
  const t = useT();
  const limits = useEngineLimits();
  const cancel = () => call.end(false);
  return (
    <Dialog.Root open title={t('downloads.limitsTitle')} onClose={cancel} width="sm">
      {limits ? (
        <LimitsForm initial={limits} onSaved={() => call.end(true)} onCancel={cancel} />
      ) : (
        <Row center py={24}>
          <Spinner />
        </Row>
      )}
    </Dialog.Root>
  );
});

function useEngineLimits(): LimitsView | null {
  const torrents = useTorrentsApi();
  const [limits, setLimits] = useState<LimitsView | null>(null);

  useEffect(() => {
    torrents
      .limits()
      .then(setLimits)
      .catch(() => setLimits(NO_LIMITS));
  }, [torrents]);

  return limits;
}

interface LimitsFormProps {
  initial: LimitsView;
  onSaved: () => void;
  onCancel: () => void;
}

function LimitsForm({ initial, onSaved, onCancel }: Readonly<LimitsFormProps>) {
  const t = useT();
  const [limits, setLimits] = useState(initial);
  const { busy, error, save } = useLimitsSave(limits, onSaved);
  return (
    <>
      <Ceilings limits={limits} onChange={setLimits} />
      <FailureNote text={error} />
      <Dialog.Actions
        onCancel={onCancel}
        cancelLabel={t('common.cancel')}
        onConfirm={save}
        confirmLabel={t('common.save')}
        busy={busy}
      />
    </>
  );
}

function useLimitsSave(limits: LimitsView, onSaved: () => void) {
  const t = useT();
  const torrents = useTorrentsApi();
  const { busy, error, run } = useAsyncAction();
  const save = () => {
    void run(
      async () => {
        await torrents.saveLimits(limits);
        onSaved();
      },
      () => t('downloads.limitsFailed'),
    );
  };
  return { busy, error, save };
}

interface CeilingsProps {
  limits: LimitsView;
  onChange: (next: LimitsView) => void;
}

function Ceilings({ limits, onChange }: Readonly<CeilingsProps>) {
  const t = useT();
  return (
    <Box gap={18}>
      {CEILINGS.map(({ field, labelKey, unitKey, whenOn }) => (
        <CeilingField
          key={field}
          label={t(labelKey)}
          unit={t(unitKey)}
          value={limits[field]}
          whenOn={whenOn}
          onValueChange={(next) => onChange({ ...limits, [field]: next })}
        />
      ))}
    </Box>
  );
}
