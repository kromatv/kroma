import { JoinActions } from '@kromatv/app';
import { type InviteToken, offersSignIn, type SignInMethods } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Text } from '@kromatv/ui/kit';
import { RegisterFields } from '#web/features/accounts/join/register-fields.component';
import { useJoin } from '#web/features/accounts/join/use-join.hook';
import { OpenInApp } from '#web/features/accounts/open-in-app.component';
import { PublicForm } from '#web/features/accounts/public-form.component';

interface JoinFormProps {
  invite: InviteToken;
  methods: SignInMethods;
}

function JoinDoors({
  invite,
  methods,
  join: { busy, ready, create, through },
}: Readonly<JoinFormProps & { join: ReturnType<typeof useJoin> }>) {
  return (
    <>
      <JoinActions
        methods={methods}
        busy={busy}
        ready={ready}
        onCreate={() => void create()}
        onProvider={(provider) => void through(provider)}
      />
      <OpenInApp path={`/join?invite=${invite}`} />
    </>
  );
}

/** The new account of an invited person: its fields where the server takes
 * passwords, and the providers it can be made through instead. */
export function JoinForm({ invite, methods }: Readonly<JoinFormProps>) {
  const t = useT();
  const join = useJoin(invite);
  return (
    <PublicForm
      title={t('auth.joinKroma')}
      error={join.error}
      onSubmit={() => void join.create()}
      actions={<JoinDoors invite={invite} methods={methods} join={join} />}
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
