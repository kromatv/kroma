import { SSO_CALLBACK_PATH } from '@kromatv/client/sso';
import { useT } from '@kromatv/ui';
import { Box, Callout, CopyButton, Row, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';

const sDefinition = styles({ mono: { fontFamily: 'monospace' } });

function UriRow({ uri }: Readonly<{ uri: string }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Row gap={10}>
      <Box shrink={1} minW={0}>
        <Text variant="meta" style={s.mono} selectable>
          {uri}
        </Text>
      </Box>
      <CopyButton
        value={uri}
        size="sm"
        variant="ghost"
        iconOnly
        label={t('common.copy')}
        copiedLabel={t('common.copied')}
      />
    </Row>
  );
}

/** The address to register at a provider as this server's redirect URI: each
 * one the operator named, else the one under the address people reach this
 * server at. */
export function RedirectUris({ named }: Readonly<{ named: readonly string[] }>) {
  const t = useT();
  const { origin } = useAdminPlatform();
  const uris = named.length > 0 ? named : [`${origin}${SSO_CALLBACK_PATH}`];
  return (
    <Callout.Root tone="accent" icon="arrow-back-up">
      <Callout.Title>{t('admin.signInRedirect')}</Callout.Title>
      <Callout.Detail>{t('admin.signInRedirectHint')}</Callout.Detail>
      <Box gap={8} mt={10}>
        {uris.map((uri) => (
          <UriRow key={uri} uri={uri} />
        ))}
      </Box>
    </Callout.Root>
  );
}
