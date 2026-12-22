import { Button, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { PublicForm } from '#web/features/accounts/public-form.component';
import { PublicOutcome } from '#web/features/accounts/public-outcome.component';
import { PublicScreen } from '#web/features/accounts/public-screen.component';
import { Spinner } from '#web/features/accounts/spinner.component';
import type { TokenStatus } from '#web/features/accounts/token/use-token-check.hook';

/** The four faces a token-link page shows, already translated by the caller so
 * every key stays literal at its call site. */
interface TokenCopy {
  invalidTitle: string;
  invalidDesc: string;
  doneTitle: string;
  doneDesc: string;
  title: string;
  submit: string;
}

interface TokenFormProps {
  copy: TokenCopy;
  username: string | null;
  error: string | null;
  busy: boolean;
  disabled?: boolean;
  onSubmit: () => void;
  children?: ReactNode;
}

function TokenForm(props: Readonly<TokenFormProps>) {
  const { copy, username, error, busy, disabled, onSubmit, children } = props;
  return (
    <PublicForm
      title={copy.title}
      error={error}
      onSubmit={onSubmit}
      actions={
        <Button block label={copy.submit} onPress={onSubmit} loading={busy} disabled={disabled} />
      }
    >
      {username ? (
        <Text variant="body" color="textMuted" textAlign="center">
          {username}
        </Text>
      ) : null}
      {children}
    </PublicForm>
  );
}

function Face({ status, ...form }: Readonly<TokenFormProps & { status: TokenStatus }>) {
  const { copy } = form;
  switch (status) {
    case 'checking':
      return <Spinner />;
    case 'invalid':
      return <PublicOutcome title={copy.invalidTitle} desc={copy.invalidDesc} />;
    case 'done':
      return <PublicOutcome title={copy.doneTitle} desc={copy.doneDesc} />;
    default:
      return <TokenForm {...form} />;
  }
}

/** The chrome both token-link pages wear. `children` are the fields the flow
 * asks for, if any; a page with nothing to type passes none. */
export function TokenScreen(props: Readonly<TokenFormProps & { status: TokenStatus }>) {
  return (
    <PublicScreen>
      <Face {...props} />
    </PublicScreen>
  );
}
