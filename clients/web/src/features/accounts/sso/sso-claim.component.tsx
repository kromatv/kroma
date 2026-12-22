import type { SignInMethods } from '@kromatv/client/accounts';
import type { FlowKeys } from '@kromatv/client/sso';
import { useT } from '@kromatv/ui';
import { Text } from '@kromatv/ui/kit';
import { LoginForm } from '#web/features/accounts/login-form.component';
import type { SsoWords } from '#web/features/accounts/sso/sso-ending';
import type { useSsoClaim } from '#web/features/accounts/sso/use-sso-claim.hook';
import { passkeysSupported } from '#web/shared/lib/accounts/webauthn';
import { useAuth } from '#web/shared/lib/providers/auth';

interface SsoClaimProps {
  claim: ReturnType<typeof useSsoClaim>;
  keys: FlowKeys;
  words: SsoWords;
  methods: SignInMethods;
}

/** Asks for the account an identity is to be linked to. */
export function SsoClaim({ claim, keys, words, methods }: Readonly<SsoClaimProps>) {
  const t = useT();
  const { login, loginPasskey } = useAuth();
  return (
    <>
      <Text variant="body" color="textMuted" textAlign="center">
        {t('sso.claimHint', words)}
      </Text>
      <LoginForm
        profile={null}
        busy={claim.busy}
        error={claim.error}
        canGoBack
        canUsePasskey={passkeysSupported()}
        methods={methods}
        onBack={claim.close}
        onSubmit={(identifier, password) =>
          void claim.linkAfter(() => login(identifier, password), keys)
        }
        onPasskey={() => void claim.linkAfter(loginPasskey, keys)}
      />
    </>
  );
}
