import type { FlowResult, ProviderId } from '@kromatv/client/sso';
import type { MessageKey } from '@kromatv/i18n';
import { Denied, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  type ColorToken,
  Icon,
  type IconName,
  PageHeader,
  Row,
  Section,
  Text,
  useConfirm,
} from '@kromatv/ui/kit';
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
import { ProviderCard } from '#admin/features/sign-in/sign-in-provider-card.component';

interface Note {
  icon: IconName;
  tint: ColorToken;
  color: ColorToken;
  key: MessageKey;
}

const NOTES: Readonly<Record<'saved' | 'unsaved', Note>> = {
  saved: { icon: 'check', tint: 'success', color: 'success', key: 'admin.saved' },
  unsaved: { icon: 'point-filled', tint: 'accent', color: 'textMuted', key: 'common.unsaved' },
};

interface PageProps {
  state: SignInState;
  draft: SignInDraft;
}

function noteOf({ status, unsaved }: Pick<SignInDraft, 'status' | 'unsaved'>): Note | null {
  if (status === 'saved') {
    return NOTES.saved;
  }
  return unsaved ? NOTES.unsaved : null;
}

function SaveNote({ draft }: Readonly<{ draft: SignInDraft }>) {
  const t = useT();
  if (draft.status === 'error') {
    return (
      <Text variant="meta" color="danger">
        {draft.error}
      </Text>
    );
  }
  const note = noteOf(draft);
  return note ? (
    <Row gap={8} grow={1} shrink={1} minW={0}>
      <Icon name={note.icon} size={16} thickness={2.4} color={note.tint} />
      <Text variant="meta" color={note.color}>
        {t(note.key)}
      </Text>
    </Row>
  ) : null;
}

function SaveRow({ state, draft }: Readonly<PageProps>) {
  const t = useT();
  const saving = draft.status === 'saving';
  const idle = !draft.unsaved || saving;
  return (
    <Row wrap gap={12} mt={24}>
      <Button
        icon="device-floppy"
        label={saving ? t('common.saving') : t('common.save')}
        onPress={() => void draft.save(state.form)}
        loading={saving}
        disabled={idle}
      />
      <Button variant="glass" label={t('common.cancel')} onPress={draft.cancel} disabled={idle} />
      <SaveNote draft={draft} />
    </Row>
  );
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
    return <ProviderCard provider={method} state={state} draft={draft} place={place} />;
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
    <Box gap={12}>
      {state.form.methods.map((method, index) => (
        <MethodItem key={method.key} method={method} index={index} state={state} draft={draft} />
      ))}
    </Box>
  );
}

type Preview = ComponentType<SignInPreviewProps>;

function MethodsHeader({
  onPreview,
  onAdd,
}: Readonly<{ onPreview: () => void; onAdd: () => void }>) {
  const t = useT();
  return (
    <Section.Header>
      <Section.Title>{t('admin.signInMethods')}</Section.Title>
      <Section.Actions>
        <Button
          variant="ghost"
          size="sm"
          icon="eye"
          label={t('admin.signInPreview')}
          onPress={onPreview}
        />
        <Button
          variant="glass"
          size="sm"
          icon="plus"
          label={t('admin.signInAddProvider')}
          onPress={onAdd}
        />
      </Section.Actions>
    </Section.Header>
  );
}

function MethodsSection({ state, draft, Preview }: Readonly<PageProps & { Preview: Preview }>) {
  const t = useT();
  const [previewing, setPreviewing] = useState(false);
  return (
    <Section.Root mt={24}>
      <MethodsHeader onPreview={() => setPreviewing(true)} onAdd={draft.addProvider} />
      <Text variant="meta" color="textDim" mt={-8} mb={16}>
        {t('admin.signInMethodsHint')}
      </Text>
      <MethodList state={state} draft={draft} />
      {previewing ? (
        <SignInPreview
          form={state.form}
          catalog={state.catalog}
          Preview={Preview}
          onClose={() => setPreviewing(false)}
        />
      ) : null}
    </Section.Root>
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
  const t = useT();
  const allowed = useCap('settings.manage');
  const draft = useSignInDraft({ load: allowed, testSignIn, arrived });
  if (!allowed) {
    return <Denied />;
  }
  const { state } = draft;
  return state ? (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.signInTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.signInSub')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <MethodsSection state={state} draft={draft} Preview={Preview} />
      <SaveRow state={state} draft={draft} />
      <LeaveHold unsaved={draft.unsaved} />
    </>
  ) : null;
}
