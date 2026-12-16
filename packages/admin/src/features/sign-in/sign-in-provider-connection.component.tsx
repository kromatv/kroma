import type { Discovered, PresetView } from '@kromatv/client/sso';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Disclosure,
  Field,
  Icon,
  Row,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { Linking } from 'react-native';
import type { ProviderForm } from '#admin/shared/sign-in/sign-in-form';
import { reasonText } from '#admin/features/sign-in/sign-in-reasons';
import { RedirectUris } from '#admin/features/sign-in/sign-in-redirect-uris.component';
import { TagsInput } from '#admin/features/sign-in/tags-input.component';

const sDefinition = styles({ mono: { fontFamily: 'monospace' } });

interface EditProps {
  provider: ProviderForm;
  set: (patch: Partial<ProviderForm>) => void;
}

type ConnectionProps = EditProps & { preset: PresetView | undefined };

function useAddressCheck() {
  const { client } = useAdminHost();
  const [checking, setChecking] = useState(false);
  const [found, setFound] = useState<Discovered | null>(null);
  const check = async (issuer: string) => {
    setChecking(true);
    try {
      setFound(await client.sso.discover(issuer));
    } catch {
      setFound({ ok: false, reason: 'discovery.unreachable' });
    } finally {
      setChecking(false);
    }
  };
  return { checking, found, check, forget: () => setFound(null) };
}

function AddressCheck({ found }: Readonly<{ found: Discovered }>) {
  const t = useT();
  const tone = found.ok ? 'success' : 'danger';
  return (
    <Row gap={6} mt={8}>
      <Icon name={found.ok ? 'check' : 'x'} size={15} thickness={2.4} color={tone} />
      <Text variant="meta" color={tone}>
        {found.ok
          ? t('admin.signInAddressFound', { issuer: found.issuer ?? '' })
          : reasonText(found.reason ?? '', t)}
      </Text>
    </Row>
  );
}

function SetupLinks({ preset }: Readonly<{ preset: PresetView }>) {
  const t = useT();
  const { console: site, docs, label: provider } = preset;
  return (
    <Row wrap gap={10} mb={16}>
      {site ? (
        <Button
          variant="glass"
          size="sm"
          icon="external-link"
          label={t('admin.signInConsole', { provider })}
          onPress={() => void Linking.openURL(site)}
        />
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        icon="book"
        label={t('admin.signInDocs', { provider })}
        onPress={() => void Linking.openURL(docs)}
      />
    </Row>
  );
}

function IssuerInput({
  provider: p,
  preset,
  onType,
}: Readonly<Omit<ConnectionProps, 'set'> & { onType: (issuer: string) => void }>) {
  const s = useStyles(sDefinition);
  return (
    <Box flex minW={0}>
      <Field.Input
        icon="world"
        value={p.issuer}
        onValueChange={onType}
        placeholder={preset?.issuer ?? 'https://id.example.com'}
        keyboardType="url"
        textStyle={s.mono}
        readOnly={p.fromEnv}
      />
    </Box>
  );
}

function IssuerField({ provider: p, preset, set }: Readonly<ConnectionProps>) {
  const t = useT();
  const address = useAddressCheck();
  const issuer = p.issuer.trim();
  const type = (next: string) => {
    set({ issuer: next });
    address.forget();
  };
  return (
    <Field.Root label={t('admin.signInIssuer')} maxW={560} mb={16}>
      <Row gap={10}>
        <IssuerInput provider={p} preset={preset} onType={type} />
        <Button
          variant="glass"
          size="sm"
          icon="plug-connected"
          label={address.checking ? t('admin.signInChecking') : t('admin.signInCheck')}
          onPress={() => void address.check(issuer)}
          disabled={address.checking || !issuer}
        />
      </Row>
      {address.found ? <AddressCheck found={address.found} /> : null}
      <Field.Hint>{t(p.fromEnv ? 'admin.signInFromEnvHint' : 'admin.signInIssuerHint')}</Field.Hint>
    </Field.Root>
  );
}

function ClientFields({ provider: p, set }: Readonly<EditProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Row wrap gap={16} mb={16} align="flex-start">
      <Field.Root label={t('admin.signInClientId')} flex minW={220} maxW={320}>
        <Field.Input
          icon="id"
          value={p.clientId}
          onValueChange={(clientId) => set({ clientId })}
          textStyle={s.mono}
          readOnly={p.fromEnv}
        />
      </Field.Root>
      {p.fromEnv ? null : (
        <Field.Root label={t('admin.signInClientSecret')} flex minW={220} maxW={320}>
          <Field.Input
            type="password"
            icon="key"
            value={p.clientSecret}
            onValueChange={(clientSecret) => set({ clientSecret })}
            placeholder={p.hasSecret ? t('admin.signInSecretKeep') : ''}
            textStyle={s.mono}
          />
          <Field.Hint>{t('admin.signInClientSecretHint')}</Field.Hint>
        </Field.Root>
      )}
    </Row>
  );
}

function AdvancedFields({ provider: p, set }: Readonly<EditProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <>
      <Field.Root label={t('admin.signInScopes')} maxW={560} mb={16}>
        <TagsInput
          label={t('admin.signInScopes')}
          value={p.scopes}
          onValueChange={(scopes) => set({ scopes })}
          placeholder="offline_access"
          separators={' ,\n'}
          textStyle={s.mono}
        />
        <Field.Hint>{t('admin.signInScopesHint')}</Field.Hint>
      </Field.Root>
      <Field.Root label={t('admin.signInGroupClaim')} maxW={320} mb={16}>
        <Field.Input
          value={p.groupClaim}
          onValueChange={(groupClaim) => set({ groupClaim })}
          placeholder="groups"
          textStyle={s.mono}
        />
        <Field.Hint>{t('admin.signInGroupClaimHint')}</Field.Hint>
      </Field.Root>
    </>
  );
}

/** How the server reaches a provider: the address to register there, where
 * the provider has its application made and explains how, the provider's own
 * address, and this server's registration. A provider from the environment
 * shows its address and client without letting them be edited. */
export function ConnectionFields({
  redirectUris,
  ...edit
}: Readonly<ConnectionProps & { redirectUris: readonly string[] }>) {
  const t = useT();
  const { preset } = edit;
  return (
    <>
      <Text variant="overline" color="textDim" mb={12}>
        {t('admin.signInSectionConnection')}
      </Text>
      <Box maxW={560} mb={preset ? 12 : 16}>
        <RedirectUris named={redirectUris} />
      </Box>
      {preset ? <SetupLinks preset={preset} /> : null}
      <IssuerField {...edit} />
      <ClientFields {...edit} />
      <Disclosure.Root>
        <Disclosure.Trigger>{t('admin.signInAdvanced')}</Disclosure.Trigger>
        <Disclosure.Panel>
          <AdvancedFields {...edit} />
        </Disclosure.Panel>
      </Disclosure.Root>
    </>
  );
}
