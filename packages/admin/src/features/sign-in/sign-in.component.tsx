import type { FlowResult, ProviderId } from '@kromatv/client/sso';
import { Denied, SaveBar, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { ListRow, PageHeader, Section, useConfirm } from '@kromatv/ui/kit';
import { type ComponentType, useState } from 'react';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import {
  type SignInDraft,
  type SignInState,
  type TestOutcome,
  useSignInDraft,
} from '#admin/features/sign-in/sign-in-draft.hook';
import type { MethodForm } from '#admin/shared/sign-in/sign-in-form';
import { BuiltInRow, type Place } from '#admin/shared/sign-in/sign-in-methods.component';
import { passwordIsNeeded } from '#admin/features/sign-in/sign-in-offered';
import {
  SignInPreview,
  type SignInPreviewProps,
} from '#admin/features/sign-in/sign-in-preview.component';
import { ProviderDialog } from '#admin/features/sign-in/sign-in-provider-dialog.component';
import { ProviderRow } from '#admin/features/sign-in/sign-in-provider-row.component';

interface PageProps {
  state: SignInState;
  draft: SignInDraft;
}

interface ItemProps extends PageProps {
  method: MethodForm;
  index: number;
}

function MethodItem({ method, index, state, draft }: Readonly<ItemProps>) {
  const place: Place = {
    first: index === 0,
    last: index === state.form.methods.length - 1,
    onMove: (by) => draft.move(index, by),
  };
  if (method.kind === 'oidc') {
    return <ProviderRow provider={method} state={state} draft={draft} place={place} />;
  }
  return (
    <BuiltInRow
      method={method}
      {...place}
      locked={method.kind === 'password' && passwordIsNeeded(state.form)}
      onEnabled={(enabled) => draft.setEnabled(method.key, enabled)}
    />
  );
}

function MethodList({ state, draft }: Readonly<PageProps>) {
  return (
    <ListRow.Group>
      {state.form.methods.map((method, index) => (
        <MethodItem key={method.key} method={method} index={index} state={state} draft={draft} />
      ))}
    </ListRow.Group>
  );
}

type Preview = ComponentType<SignInPreviewProps>;

function MethodsSection({ state, draft }: Readonly<PageProps>) {
  const t = useT();
  return (
    <Section.Root mt={24}>
      <Section.Header>
        <Section.Title>{t('admin.signInMethods')}</Section.Title>
      </Section.Header>
      <MethodList state={state} draft={draft} />
      <Section.Footer>{t('admin.signInMethodsHint')}</Section.Footer>
    </Section.Root>
  );
}

function OpenProvider({ state, draft }: Readonly<PageProps>) {
  const open = state.form.methods.find((method) => method.key === draft.openKey);
  return open?.kind === 'oidc' ? (
    <ProviderDialog key={open.key} provider={open} state={state} draft={draft} />
  ) : null;
}

interface HeaderActionsProps {
  onPreview: () => void;
  onAdd: () => void;
}

function HeaderActions({ onPreview, onAdd }: Readonly<HeaderActionsProps>) {
  const t = useT();
  return (
    <>
      <PageHeader.Action
        variant="glass"
        icon="eye"
        label={t('admin.signInPreview')}
        onPress={onPreview}
      />
      <PageHeader.Action icon="plus" label={t('admin.signInAddProvider')} onPress={onAdd} />
    </>
  );
}

interface HeaderProps extends PageProps {
  Preview: Preview;
}

function SignInHeader({ state, draft, Preview }: Readonly<HeaderProps>) {
  const t = useT();
  const [previewing, setPreviewing] = useState(false);
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.signInTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.signInSub')}</PageHeader.Subtitle>
        <PageHeader.Actions>
          <HeaderActions onPreview={() => setPreviewing(true)} onAdd={draft.addProvider} />
        </PageHeader.Actions>
      </PageHeader.Root>
      {previewing ? (
        <SignInPreview
          form={state.form}
          catalog={state.catalog}
          Preview={Preview}
          onClose={() => setPreviewing(false)}
        />
      ) : null}
    </>
  );
}

function LeaveHold({ unsaved }: Readonly<{ unsaved: boolean }>) {
  const t = useT();
  const confirm = useConfirm();
  const { LeaveGuard } = useAdminPlatform();
  const ask = () =>
    confirm({
      title: t('admin.signInLeaveTitle'),
      message: t('admin.signInLeaveMessage'),
      confirmLabel: t('admin.signInLeaveDiscard'),
      cancelLabel: t('admin.signInLeaveStay'),
      destructive: true,
    });
  return <LeaveGuard unsaved={unsaved} ask={ask} />;
}

/** What a shell gives the sign-in page: how it runs a provider's test
 *  sign-in, resolving with its result or null when the person came back with
 *  none, the result the page was opened with after a test that left it, and
 *  its own sign-in screen to draw in the preview. */
export interface SignInScreenProps {
  testSignIn: (provider: ProviderId) => Promise<FlowResult | null>;
  arrived?: TestOutcome | null;
  Preview: Preview;
}

/** Admin → Sign-in: every way into the server as one ordered list, with the
 *  password form, the passkey button and the OpenID Connect providers people
 *  can sign in through. Backed by `/api/admin/sign-in*`. */
export function SignInScreen({ testSignIn, arrived = null, Preview }: Readonly<SignInScreenProps>) {
  const allowed = useCap('settings.manage');
  const draft = useSignInDraft({ load: allowed, testSignIn, arrived });
  if (!allowed) {
    return <Denied />;
  }
  const { state } = draft;
  return state ? (
    <>
      <SignInHeader state={state} draft={draft} Preview={Preview} />
      <MethodsSection state={state} draft={draft} />
      <SaveBar
        changed={draft.unsaved}
        busy={draft.status === 'saving'}
        saved={draft.status === 'saved'}
        error={draft.status === 'error' ? draft.error : null}
        onSave={() => void draft.save(state.form)}
        onCancel={draft.cancel}
      />
      <OpenProvider state={state} draft={draft} />
      <LeaveHold unsaved={draft.unsaved} />
    </>
  ) : null;
}
