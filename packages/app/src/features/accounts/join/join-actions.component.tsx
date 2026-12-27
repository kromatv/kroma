import { ProviderButton } from '#app/features/accounts/provider-button.component';
import {
  offersSignIn,
  type SignInButton,
  signInButtons,
  type SignInMethods,
} from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Button, Text } from '@kromatv/ui/kit';

interface JoinActionsProps {
  methods: SignInMethods;
  busy: boolean;
  ready: boolean;
  onCreate: () => void;
  onProvider: (provider: SignInButton) => void;
}

function CreateButton({
  busy,
  ready,
  onCreate,
}: Readonly<Pick<JoinActionsProps, 'busy' | 'ready' | 'onCreate'>>) {
  const t = useT();
  return (
    <Button
      block
      size="md"
      label={busy ? t('auth.creating') : t('auth.createMyAccount')}
      onPress={onCreate}
      loading={busy}
      disabled={!ready}
    />
  );
}

/** Every way to finish joining. A provider carries the main action only where
 * the server takes no password. */
export function JoinActions({ methods, onProvider, ...create }: Readonly<JoinActionsProps>) {
  const t = useT();
  const password = offersSignIn(methods, 'password');
  const providers = signInButtons(methods);
  return (
    <>
      {password ? <CreateButton {...create} /> : null}
      {password && providers.length > 0 ? (
        <Text variant="meta" color="textMuted" textAlign="center">
          {t('auth.joinWithProvider')}
        </Text>
      ) : null}
      {providers.map((provider, index) => (
        <ProviderButton
          key={provider.id}
          provider={provider}
          primary={!password && index === 0}
          disabled={create.busy}
          onPress={() => onProvider(provider)}
        />
      ))}
    </>
  );
}
