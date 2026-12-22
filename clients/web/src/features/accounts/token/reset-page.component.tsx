import { useT } from '@kromatv/ui';
import { PublicField } from '#web/features/accounts/public-field.component';
import { TokenScreen } from '#web/features/accounts/token/token-screen.component';
import { type ResetLink, useReset } from '#web/features/accounts/token/use-reset.hook';

interface ResetFieldsProps {
  reset: ReturnType<typeof useReset>;
  codeGiven: boolean;
}

function ResetFields({ reset, codeGiven }: Readonly<ResetFieldsProps>) {
  const t = useT();
  return (
    <>
      <PublicField
        label={t('auth.resetCode')}
        icon="key"
        value={reset.code}
        onValueChange={reset.setCode}
        autoComplete="one-time-code"
      />
      <PublicField
        label={t('auth.newPassword')}
        type="password"
        icon="lock"
        value={reset.password}
        onValueChange={reset.setPassword}
        autoComplete="new-password"
        autoFocus={codeGiven}
      />
    </>
  );
}

/** Where a locked-out person sets a new password. The emailed link carries the
 * token alone and the one-time code is typed, so a stolen email gives nothing. */
export function ResetPage(resetLink: Readonly<ResetLink>) {
  const t = useT();
  const reset = useReset(resetLink);
  const { status, username, error, busy } = reset.link;
  return (
    <TokenScreen
      status={status}
      username={username}
      error={error}
      busy={busy}
      disabled={!reset.ready}
      onSubmit={reset.submit}
      copy={{
        invalidTitle: t('auth.resetInvalidTitle'),
        invalidDesc: t('auth.resetInvalidDesc'),
        doneTitle: t('auth.resetDoneTitle'),
        doneDesc: t('auth.resetDoneDesc'),
        title: t('auth.resetTitle'),
        submit: busy ? t('common.saving') : t('auth.resetSubmit'),
      }}
    >
      <ResetFields reset={reset} codeGiven={Boolean(resetLink.code)} />
    </TokenScreen>
  );
}
