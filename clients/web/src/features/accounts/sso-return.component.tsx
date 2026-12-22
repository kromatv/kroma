import { apiErrorText } from '@kromatv/client';
import {
  type AuthConfig,
  DEFAULT_SIGN_IN_METHODS,
  type SignInMethods,
  signInButtons,
} from '@kromatv/client/accounts';
import type { FlowKeys, FlowResult } from '@kromatv/client/sso';
import { type FlowMessage, flowMessage } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Button, Text } from '@kromatv/ui/kit';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { LoginForm } from '#web/features/accounts/login-form.component';
import { Spinner } from '#web/features/accounts/auth-gate.component';
import { PublicScreen } from '#web/features/accounts/public-screen.component';
import { useAuth } from '#web/shared/lib/providers/auth';
import { safeRedirect } from '#web/shared/lib/navigation/safe-redirect';
import { leaveOutcome, tabFlowStore } from '#web/shared/lib/accounts/sso-flow';
import { useAuthFlows } from '#web/shared/lib/accounts/use-auth-flows.hook';
import { passkeysSupported } from '#web/shared/lib/accounts/webauthn';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

type Waiting = Extract<FlowResult, { status: 'requested' | 'emailTaken' | 'invitationOnly' }>;

type View =
  | { kind: 'collecting' }
  | { kind: 'message'; message: FlowMessage; reason?: string }
  | { kind: 'waiting'; status: Waiting['status']; keys: FlowKeys };

const COLUMN = 380;

/** Where a provider sends a person back to. Collects the flow this tab began
 * with the code the address carries, then signs in, hands the result to the
 * page that asked for it, or says why nobody was signed in. */
export function SsoReturn({ flow, code }: Readonly<{ flow?: string; code?: string }>) {
  const t = useT();
  const { client, enter, login, loginPasskey } = useAuth();
  const flows = useAuthFlows();
  const navigate = useNavigate();
  const began = useRef(false);
  const [beganHere] = useState(() => Boolean(flow && code && tabFlowStore.load(flow)));
  const [view, setView] = useState<View>(
    beganHere ? { kind: 'collecting' } : { kind: 'message', message: 'elsewhere' },
  );
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (began.current || !beganHere || !flow || !code) {
      return;
    }
    began.current = true;
    client.accounts.config().then(setConfig, () => undefined);
    flows.resume({ flow, code }).then(
      (end) => {
        if (!end) {
          setView({ kind: 'message', message: 'elsewhere' });
          return;
        }
        const { result } = end;
        setProviderId(end.provider);
        if (end.purpose !== 'signIn') {
          leaveOutcome({ purpose: end.purpose, provider: end.provider, result });
          void navigate({ href: safeRedirect(end.returnTo) ?? '/', replace: true });
          return;
        }
        if (result.status === 'signedIn') {
          enter(result);
          void navigate({ href: safeRedirect(end.returnTo) ?? '/', replace: true });
          return;
        }
        if (
          result.status === 'requested' ||
          result.status === 'emailTaken' ||
          result.status === 'invitationOnly'
        ) {
          setView({ kind: 'waiting', status: result.status, keys: end.keys });
          return;
        }
        setView({
          kind: 'message',
          message: flowMessage(result),
          reason: result.status === 'failed' ? result.reason : undefined,
        });
      },
      () => setView({ kind: 'message', message: 'expired' }),
    );
  }, [beganHere, client, code, enter, flow, flows, navigate]);

  const offered = config?.signIn ?? DEFAULT_SIGN_IN_METHODS;
  const provider = signInButtons(offered).find((button) => button.id === providerId)?.label;
  const words = {
    provider: provider || t('sso.yourProvider'),
    server: config?.serverName ?? 'KROMA',
  };
  const methods: SignInMethods = {
    methods: [
      { id: 'password', kind: 'password' },
      ...offered.methods.filter((method) => method.kind === 'passkey'),
    ],
  };

  async function claimAfter(signIn: () => Promise<void>, keys: FlowKeys) {
    setBusy(true);
    setError(null);
    try {
      await signIn();
    } catch (e) {
      setError(apiErrorText(e, t('auth.loginFailed')));
      setBusy(false);
      return;
    }
    try {
      await flows.claim(keys);
      void navigate({ to: '/', replace: true });
    } catch (e) {
      tabFlowStore.clear();
      setClaiming(false);
      setView({ kind: 'message', message: 'claimFailed' });
      setError(apiErrorText(e, t('sso.claimFailed.body', words)));
    } finally {
      setBusy(false);
    }
  }

  if (view.kind === 'collecting') {
    return (
      <PublicScreen>
        <Spinner />
        <Text variant="body" color="textMuted" mt={20}>
          {t('sso.collecting')}
        </Text>
      </PublicScreen>
    );
  }

  if (view.kind === 'waiting' && claiming) {
    const keys = view.keys;
    return (
      <PublicScreen>
        <Box w="100%" maxW={COLUMN} align="center" gap={20}>
          <Text variant="body" color="textMuted" textAlign="center">
            {t('sso.claimHint', words)}
          </Text>
          <LoginForm
            profile={null}
            busy={busy}
            error={error}
            canGoBack
            canUsePasskey={passkeysSupported()}
            methods={methods}
            onBack={() => {
              setError(null);
              setClaiming(false);
            }}
            onSubmit={(identifier, password) =>
              void claimAfter(() => login(identifier, password), keys)
            }
            onPasskey={() => void claimAfter(loginPasskey, keys)}
          />
        </Box>
      </PublicScreen>
    );
  }

  const message: FlowMessage = view.kind === 'waiting' ? view.status : view.message;
  const signedInAnyway = message === 'claimFailed';
  return (
    <PublicScreen>
      <Box w="100%" maxW={COLUMN} align="center" gap={16}>
        <Text variant="heading" accessibilityRole="header" textAlign="center">
          {t(`sso.${message}.title`, words)}
        </Text>
        <Text variant="body" color="textMuted" textAlign="center">
          {signedInAnyway && error ? error : t(`sso.${message}.body`, words)}
        </Text>
        {view.kind === 'message' && view.reason ? (
          <Text variant="meta" color="textMuted" textAlign="center">
            {t('sso.reference', { reason: view.reason })}
          </Text>
        ) : null}
        {view.kind === 'waiting' ? (
          <Button
            block
            size="md"
            variant="glass"
            icon="link"
            label={t('sso.haveAccount')}
            onPress={() => setClaiming(true)}
          />
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          label={signedInAnyway ? t('sso.continue') : t('sso.backToSignIn')}
          asChild
        >
          <RouteLink to={signedInAnyway ? '/' : '/login'} replace />
        </Button>
      </Box>
    </PublicScreen>
  );
}
