import type { AuthConfig, StoredSession } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { ForgotForm } from '#web/features/accounts/gate/forgot-form.component';
import { type GateMode, givenName } from '#web/features/accounts/gate/gate-mode';
import { useGate } from '#web/features/accounts/gate/use-gate.hook';
import { LoginForm } from '#web/features/accounts/login-form.component';
import { offeredMethods } from '#web/features/accounts/offered-methods';
import { PinEntry } from '#web/features/accounts/pin-entry.component';
import { ProfilePicker } from '#web/features/accounts/profile-picker.component';
import { passkeysSupported } from '#web/shared/lib/accounts/webauthn';
import { useAuth } from '#web/shared/lib/providers/auth';

type Gate = ReturnType<typeof useGate>;
type LoginMode = Extract<GateMode, { kind: 'login' }>;

const logPasskeyFailure = (reason: unknown) => console.error('passkey sign-in failed', reason);

function LoginStep({
  gate,
  mode,
  config,
}: Readonly<{ gate: Gate; mode: LoginMode; config: AuthConfig }>) {
  const t = useT();
  const { signIn } = gate;
  return (
    <LoginForm
      profile={mode.user}
      server={givenName(config)}
      busy={signIn.busy}
      error={signIn.error}
      notice={mode.expired ? t('auth.sessionExpiredHint') : null}
      canGoBack={config.publicUserList}
      canUsePasskey={passkeysSupported()}
      methods={offeredMethods(config)}
      onProvider={(provider) => void signIn.withProvider(provider)}
      onBack={gate.backToPick}
      onSubmit={(identifier, password) => void signIn.withPassword(identifier, password)}
      onPasskey={() => void signIn.withPasskey()}
      onForgot={gate.askForReset}
    />
  );
}

function ForgotStep({ gate, identifier }: Readonly<{ gate: Gate; identifier: string }>) {
  const { busy, reset } = gate.signIn;
  return (
    <ForgotForm
      initialIdentifier={identifier}
      busy={busy}
      sent={reset.sent}
      onBack={gate.askWho}
      onSubmit={(asked) => void reset.ask(asked)}
    />
  );
}

function PinStep({ gate, account }: Readonly<{ gate: Gate; account: StoredSession }>) {
  const { activate } = useAuth();
  return (
    <PinEntry
      account={account}
      onBack={gate.backToPick}
      onSubmit={(pin) => activate(account, pin)}
      onExpired={() => gate.show({ kind: 'login', user: account.user, expired: true })}
    />
  );
}

function PickStep({ gate }: Readonly<{ gate: Gate }>) {
  const { forget } = useAuth();
  return (
    <ProfilePicker
      tiles={gate.picker.tiles}
      error={gate.signIn.error ?? gate.picker.error}
      onPick={gate.pick}
      onAddKids={gate.picker.addKids}
      onForget={forget}
      onAdd={gate.askWho}
    />
  );
}

export function GateBody({ config }: Readonly<{ config: AuthConfig }>) {
  const gate = useGate(config, logPasskeyFailure);
  const { mode } = gate;
  switch (mode.kind) {
    case 'login':
      return <LoginStep gate={gate} mode={mode} config={config} />;
    case 'forgot':
      return <ForgotStep gate={gate} identifier={mode.identifier} />;
    case 'pin':
      return <PinStep gate={gate} account={mode.account} />;
    default:
      return <PickStep gate={gate} />;
  }
}
