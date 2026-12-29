import { useT } from '@kromatv/ui';
import { Field } from '@kromatv/ui/kit';
import {
  CreditsField,
  type RoleEntry,
} from '#web/features/catalog/title-info/title-credit-rows.component';
import type { ReadyInfo } from '#web/features/catalog/title-info/title-info-fields.component';

function PartPlayed({ n, value, onChange }: RoleEntry) {
  const t = useT();
  const label = t('titleInfo.actorRole', { n });
  return (
    <Field.Root flex={1} hideLabel label={label} value={value} onValueChange={onChange}>
      <Field.Input placeholder={t('titleInfo.actorRolePlaceholder')} />
    </Field.Root>
  );
}

/** The cast a person writes for a film or a show: each actor and the part they
 * play, in credit order. */
export function CastField({ info }: Readonly<{ info: ReadyInfo }>) {
  return <CreditsField credits="cast" held={info.cast} role={PartPlayed} />;
}
