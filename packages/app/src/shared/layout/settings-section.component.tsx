import { Section } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

interface SettingsSectionProps {
  title: string;
  /** What the section is for, said once under it. */
  hint?: string;
  /** What acts on the whole section, on the line of its title. */
  actions?: ReactNode;
  children: ReactNode;
}

/** One section of a page of settings, facts or a form: its name, its content,
 * then what the section is for. */
export function SettingsSection({
  title,
  hint,
  actions,
  children,
}: Readonly<SettingsSectionProps>) {
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{title}</Section.Title>
        {actions ? <Section.Actions>{actions}</Section.Actions> : null}
      </Section.Header>
      {children}
      {hint ? <Section.Footer>{hint}</Section.Footer> : null}
    </Section.Root>
  );
}
