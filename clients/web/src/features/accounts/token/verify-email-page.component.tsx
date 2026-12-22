import { useT } from '@kromatv/ui';
import { TokenScreen } from '#web/features/accounts/token/token-screen.component';
import {
  type OwnerRequest,
  type RelayLink,
  useRelayRequest,
} from '#web/features/accounts/token/use-relay-request.hook';
import { useTokenLink } from '#web/features/accounts/token/use-token-link.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

interface VerifyEmailPageProps extends RelayLink {
  token?: string;
}

/** Where a person proves an address is theirs. It takes a press, never the bare
 * visit: a mail scanner opens links ahead of their reader. A link that comes
 * back from the relay asks the relay's question first. */
export function VerifyEmailPage({ token, ...relayLink }: Readonly<VerifyEmailPageProps>) {
  const t = useT();
  const { client } = useAuth();
  const link = useTokenLink(token, (asked) => client.accounts.checkEmailVerification(asked));
  const relayRequest = useRelayRequest(relayLink);
  const confirmation: OwnerRequest = {
    title: t('auth.verifyTitle'),
    detail: link.username,
    submit: link.busy ? t('common.saving') : t('auth.verifySubmit'),
    send: () => void link.run(client.accounts.confirmEmailVerification, t('auth.verifyFailed')),
  };
  const { title, detail, submit, send } = relayRequest ?? confirmation;

  return (
    <TokenScreen
      status={link.status}
      username={detail}
      error={link.error}
      busy={link.busy}
      onSubmit={send}
      copy={{
        invalidTitle: t('auth.verifyInvalidTitle'),
        invalidDesc: t('auth.verifyInvalidDesc'),
        doneTitle: t('auth.verifyDoneTitle'),
        doneDesc: t('auth.verifyDoneDesc'),
        title,
        submit,
      }}
    />
  );
}
