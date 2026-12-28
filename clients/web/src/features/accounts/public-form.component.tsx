import { classes, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode, SyntheticEvent } from 'react';
import { PublicWayOut } from '#web/features/accounts/public-way-out.component';

const s = styles({
  form: {
    display: 'flex',
    width: '100%',
    maxWidth: 380,
    flexDirection: 'column',
    alignItems: 'center',
    gap: 20,
  },
});

interface PublicFormProps {
  title: string;
  error: string | null;
  onSubmit: () => void;
  actions: ReactNode;
  children?: ReactNode;
}

/** The form of a page a person reaches without a session: its title, its
 * fields, what went wrong, its actions, then the way out of it. */
export function PublicForm({
  title,
  error,
  onSubmit,
  actions,
  children,
}: Readonly<PublicFormProps>) {
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <form onSubmit={submit} className={classes(s.form)}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {children}
      {error ? (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      ) : null}
      {actions}
      <PublicWayOut />
    </form>
  );
}
