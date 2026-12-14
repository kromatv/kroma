import type { SignInPreviewProps } from '@kromatv/admin';
import { signInLayout } from '@kromatv/core';
import { Box } from '@kromatv/ui/kit';
import { useClient } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';
import { CredentialsChoices, type PasswordEntry } from './credentials-choices.component';

const still = () => undefined;

const BLANK: PasswordEntry = {
  identity: null,
  identifier: '',
  password: '',
  busy: false,
  onIdentifier: still,
  onPassword: still,
  onSubmit: still,
};

/** The phone's sign-in buttons and fields for `methods`, drawn by its own
 * sign-in form for the admin's preview, where nothing can be pressed or typed
 * into. A provider's mark loads from the signed-in server. */
export function SignInPreview({ methods }: Readonly<SignInPreviewProps>) {
  const client = useClient();
  return (
    <Box pointerEvents="none" gap={spacing.md}>
      <CredentialsChoices
        methods={methods}
        typing={signInLayout(methods, { passkey: false }).password}
        entry={BLANK}
        providerBusy={false}
        resolveImage={(path) => client.media.artwork.resolve(path)}
        onProvider={still}
        inert
      />
    </Box>
  );
}
