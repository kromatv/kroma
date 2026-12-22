import { Box, Button, classes, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { SyntheticEvent, ReactNode } from 'react';
import { PublicScreen } from '#web/features/accounts/public-screen.component';
import { Spinner } from '#web/features/accounts/spinner.component';
import type { TokenStatus } from '#web/features/accounts/token/use-token-check.hook';

const sDefinition = styles({
  form: {
    display: 'flex',
    width: '100%',
    maxWidth: 380,
    flexDirection: 'column',
    alignItems: 'center',
    gap: 20,
  },
});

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

function Outcome({ title, desc }: Readonly<{ title: string; desc: string }>) {
  return (
    <Box>
      <Text variant="heading" accessibilityRole="header" textAlign="center" mb={8}>
        {title}
      </Text>
      <Text variant="body" color="textMuted" textAlign="center">
        {desc}
      </Text>
    </Box>
  );
}

function TokenForm(props: Readonly<TokenFormProps>) {
  const { copy, username, error, busy, disabled, onSubmit, children } = props;
  const s = useStyles(sDefinition);
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <form onSubmit={submit} className={classes(s.form)}>
      <Text variant="heading" accessibilityRole="header">
        {copy.title}
      </Text>
      {username ? (
        <Text variant="body" color="textMuted" textAlign="center">
          {username}
        </Text>
      ) : null}
      {children}
      {error ? (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      ) : null}
      <Button block label={copy.submit} onPress={onSubmit} loading={busy} disabled={disabled} />
    </form>
  );
}

function Face({ status, ...form }: Readonly<TokenFormProps & { status: TokenStatus }>) {
  const { copy } = form;
  switch (status) {
    case 'checking':
      return <Spinner />;
    case 'invalid':
      return <Outcome title={copy.invalidTitle} desc={copy.invalidDesc} />;
    case 'done':
      return <Outcome title={copy.doneTitle} desc={copy.doneDesc} />;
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
