import { type InviteToken, offersSignIn, type SignInMethods } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Text } from '@kromatv/ui/kit';
import { JoinActions } from '#web/features/accounts/join/join-actions.component';
import { RegisterFields } from '#web/features/accounts/join/register-fields.component';
import { useJoin } from '#web/features/accounts/join/use-join.hook';
import { PublicForm } from '#web/features/accounts/public-form.component';

interface JoinFormProps {
  invite: InviteToken;
  methods: SignInMethods;
}

/** The new account of an invited person: its fields where the server takes
 * passwords, and the providers it can be made through instead. */
export function JoinForm({ invite, methods }: Readonly<JoinFormProps>) {
  const t = useT();
  const join = useJoin(invite);
  const create = () => void join.create();
  return (
    <PublicForm
      title={t('auth.joinKroma')}
      error={join.error}
      onSubmit={create}
      actions={
        <JoinActions
          methods={methods}
          busy={join.busy}
          ready={join.ready}
          onCreate={create}
          onProvider={(provider) => void join.through(provider)}
        />
      }
    >
      {offersSignIn(methods, 'password') ? (
        <RegisterFields account={join.account} suggested={join.suggested} onChange={join.change} />
      ) : (
        <Text variant="body" color="textMuted" textAlign="center">
          {t('auth.joinProviderOnly')}
        </Text>
      )}
    </PublicForm>
  );
}
