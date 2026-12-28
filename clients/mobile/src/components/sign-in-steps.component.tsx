import { PIN_LENGTH } from '#mobile/lib/profile-lock';
import type { MobileAccount } from '#mobile/lib/storage';
import { CredentialsPhase, PinPhase } from './auth-phases.component';
import type { Identity } from './credentials-choices.component';
import { ProfileGate } from './profile-gate.component';
import { ServerPicker } from './server-picker.component';
import type { SignIn } from './use-sign-in.hook';

type StepProps = Readonly<{ signIn: SignIn }>;

function GateStep({ signIn: { form, gate } }: StepProps) {
  return (
    <ProfileGate
      tiles={gate.tiles}
      disabled={form.busy !== null}
      error={form.error}
      onAdd={() => form.setPhase({ kind: 'server' })}
      onAddKids={gate.addKids}
      onRemove={gate.removeProfile}
    />
  );
}

function ServerStep({ signIn }: StepProps) {
  const { form, servers } = signIn;
  return (
    <ServerPicker
      saved={servers.saved}
      discovered={servers.found}
      busy={form.busy}
      error={form.error}
      onPick={({ url, offline }) => (offline ? signIn.openFound : signIn.openSaved)(url)}
      onRemove={signIn.forgetServer}
      onPickDiscovered={signIn.openFound}
      onAddServer={signIn.addServer}
      onJoin={signIn.join}
    />
  );
}

function PinStep({ signIn, account }: StepProps & Readonly<{ account: MobileAccount }>) {
  const { form } = signIn;
  const { username, avatarUrl } = account.user;
  const type = (pin: string) => {
    form.setPin(pin);
    if (pin.length === PIN_LENGTH) {
      signIn.enter(account, pin);
    }
  };
  return (
    <PinPhase
      identity={{ name: username, avatarUri: signIn.avatarOn(account.serverUrl, avatarUrl) }}
      pin={form.pin}
      disabled={form.busy !== null}
      checking={form.busy === 'pin'}
      error={form.error}
      onChange={type}
    />
  );
}

function identityOf({ form: { phase }, serverUrl, avatarOn }: SignIn): Identity | null {
  if (phase.kind !== 'password') {
    return null;
  }
  return { name: phase.username, avatarUri: avatarOn(serverUrl, phase.avatarUrl) };
}

function CredentialsStep({ signIn }: StepProps) {
  const { form, providers, servers, serverUrl } = signIn;
  const identity = identityOf(signIn);
  return (
    <CredentialsPhase
      identity={identity}
      serverLabel={serverUrl ? servers.nameOf(serverUrl) : null}
      identifier={form.identifier}
      password={form.password}
      busy={form.busy === 'login'}
      providerBusy={form.busy === 'provider'}
      error={form.error}
      notice={providers.notice}
      methods={providers.methods}
      onIdentifier={form.setIdentifier}
      onPassword={form.setPassword}
      onSubmit={() => signIn.submit(identity?.name ?? form.identifier)}
      onProvider={(provider) => void providers.press(provider)}
      onJoin={signIn.join}
    />
  );
}

/** The step the sign-in screen is on. */
export function SignInStep({ signIn }: StepProps) {
  const { phase } = signIn.form;
  if (phase.kind === 'gate') {
    return <GateStep signIn={signIn} />;
  }
  if (phase.kind === 'server') {
    return <ServerStep signIn={signIn} />;
  }
  if (phase.kind === 'pin') {
    return <PinStep signIn={signIn} account={phase.account} />;
  }
  return <CredentialsStep signIn={signIn} />;
}
