import type { PublicUser } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Box, classes, styles, Text, useStyles } from '@kromatv/ui/kit';
import { LoginLinks } from '#web/features/accounts/login/login-links.component';
import { LoginNotices } from '#web/features/accounts/login/login-notices.component';
import { PasswordFields } from '#web/features/accounts/login/password-fields.component';
import { SignInGroups } from '#web/features/accounts/login/sign-in-groups.component';
import {
  type LoginFormOptions,
  useLoginForm,
} from '#web/features/accounts/login/use-login-form.hook';
import { UserAvatar } from '#web/shared/ui/accounts/user-avatar.component';

const sDefinition = styles({ form: { width: '100%' } });

const COLUMN = 380;

function ProfileHeading({ profile }: Readonly<{ profile: PublicUser }>) {
  return (
    <Box align="center" gap={16}>
      <UserAvatar
        name={profile.username}
        avatarUrl={profile.avatarUrl}
        seed={profile.id}
        size={96}
      />
      <Text variant="subheading" accessibilityRole="header">
        {profile.username}
      </Text>
    </Box>
  );
}

function ServerHeading({ server }: Readonly<{ server: string | null }>) {
  const t = useT();
  return (
    <Box align="center" gap={6}>
      <Text variant="subheading" accessibilityRole="header">
        {t('auth.signinTitle')}
      </Text>
      {server ? (
        <Text variant="body" color="textMuted" textAlign="center">
          {t('auth.signinOn', { server })}
        </Text>
      ) : null}
    </Box>
  );
}

interface LoginFormProps extends LoginFormOptions {
  server?: string | null;
  busy: boolean;
  error: string | null;
  notice?: string | null;
  canGoBack: boolean;
  onBack: () => void;
  onForgot?: (identifier: string) => void;
}

/** The sign-in form. The ways in that take one press form one group and the
 * password form another, in the order the server lists them, and the group
 * that comes first carries the main action. A server with passwords off shows
 * no form, and a link opens it for an admin. */
export function LoginForm(props: Readonly<LoginFormProps>) {
  const { profile, server = null, notice = null, busy, error, canGoBack, onBack, onForgot } = props;
  const s = useStyles(sDefinition);
  const form = useLoginForm(props);
  const fields = form.typing ? (
    <PasswordFields form={form} named={profile !== null} busy={busy} onForgot={onForgot} />
  ) : null;
  return (
    <form onSubmit={form.send} className={classes(s.form)}>
      <Box w="100%" maxW={COLUMN} mx="auto" align="center" gap={28}>
        {profile ? <ProfileHeading profile={profile} /> : <ServerHeading server={server} />}
        <LoginNotices notice={notice} error={error} />
        <input type="submit" hidden />
        <SignInGroups layout={form.layout} form={fields} disabled={busy} onPress={form.press} />
        <LoginLinks
          typing={form.typing}
          canGoBack={canGoBack}
          busy={busy}
          onType={form.open}
          onBack={onBack}
        />
      </Box>
    </form>
  );
}
