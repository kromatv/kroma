import { Section } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

interface SettingsSectionProps {
  title: string;
  /** What the group is for, said once under it. */
  note?: string;
  children: ReactNode;
}

/** A titled group of an account page: its settings, or the fields of a form. */
export function SettingsSection({ title, note, children }: Readonly<SettingsSectionProps>) {
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{title}</Section.Title>
      </Section.Header>
      {children}
      {note ? <Section.Footer>{note}</Section.Footer> : null}
    </Section.Root>
  );
}
