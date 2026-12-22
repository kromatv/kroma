import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Section } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { MissingGroupCard } from '#web/features/requests/missing/missing-group.component';
import { type MissingGroup, titleKey } from '#web/features/requests/missing/missing-model';
import type { MissingActions } from '#web/features/requests/missing/use-missing-actions.hook';

interface MissingSectionProps {
  title: MessageKey;
  mt: number;
  groups: readonly MissingGroup[];
  actions: MissingActions;
  children?: ReactNode;
}

/** The titles of one part of the list, `children` beside its heading. Nothing at all
 * when the part holds none. */
export function MissingSection({
  title,
  mt,
  groups,
  actions,
  children,
}: Readonly<MissingSectionProps>) {
  const t = useT();
  if (groups.length === 0) {
    return null;
  }
  return (
    <Section.Root mt={mt}>
      <Section.Header>
        <Section.Title>{t(title)}</Section.Title>
        {children ? <Section.Actions>{children}</Section.Actions> : null}
      </Section.Header>
      <Box gap={12}>
        {groups.map((group) => (
          <MissingGroupCard key={titleKey(group)} group={group} actions={actions} />
        ))}
      </Box>
    </Section.Root>
  );
}
