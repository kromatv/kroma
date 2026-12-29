import { crewJobLabels } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Combobox, Field } from '@kromatv/ui/kit';
import {
  CreditsField,
  type RoleEntry,
} from '#web/features/catalog/title-info/title-credit-rows.component';
import type { ReadyInfo } from '#web/features/catalog/title-info/title-info-fields.component';

function JobHeld({ n, value, onChange }: RoleEntry) {
  const t = useT();
  return (
    <Field.Root flex={1} hideLabel label={t('titleInfo.crewJob', { n })}>
      <Combobox.Root
        value={value}
        onValueChange={onChange}
        placeholder={t('titleInfo.crewJobPlaceholder')}
      >
        {crewJobLabels(t).map((job) => (
          <Combobox.Item key={job} value={job} />
        ))}
      </Combobox.Root>
    </Field.Root>
  );
}

/** The crew a person writes for a film or a show, its directors aside: each
 * person and their job, one of the usual ones or any other. */
export function CrewField({ info }: Readonly<{ info: ReadyInfo }>) {
  return <CreditsField credits="crew" held={info.crew} role={JobHeld} />;
}
