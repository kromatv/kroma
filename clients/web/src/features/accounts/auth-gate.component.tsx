import type { AuthConfig } from '@kromatv/client/accounts';
import { Box, classes, Logo, styles } from '@kromatv/ui/kit';
import { Navigate } from '@tanstack/react-router';
import { GateBody } from '#web/features/accounts/gate-body.component';
import { LoginSettings } from '#web/features/accounts/login-settings.component';
import { OpenInApp } from '#web/features/accounts/open-in-app.component';
import { wantedPath } from '#web/shared/lib/navigation/safe-redirect';
import { useAuth } from '#web/shared/lib/providers/auth';
import { PAGE_RADIAL } from '#web/shared/ui';
import { ServerBackdrop } from '#web/shared/ui/accounts/server-backdrop.component';

// One viewport tall, which React Native styles cannot spell.
const s = styles({
  gate: {
    position: 'relative',
    display: 'flex',
    width: '100%',
    minHeight: '100vh',
    overflowX: 'hidden',
    backgroundImage: PAGE_RADIAL,
  },
  column: {
    position: 'relative',
    zIndex: 10,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    width: '100%',
    minHeight: '100vh',
    overflowY: 'auto',
    py: 48,
    px: 24,
  },
});

export function LoginGate({ config }: Readonly<{ config: AuthConfig }>) {
  const { ready } = useAuth();

  if (!ready) {
    return null;
  }
  if (!config.hasAccounts) {
    return (
      <Navigate
        to="/setup"
        search={{ step: 'language', start: 'fresh', reached: 'language' }}
        replace
      />
    );
  }
  return (
    <main className={classes(s.gate)}>
      <ServerBackdrop />
      <LoginSettings />
      {/* Auto margins: a centred scroll container clips its overflow above the fold. */}
      <div className={classes(s.column)}>
        <Box my="auto" w="100%" align="center">
          <Brand />
          <Ways config={config} />
        </Box>
      </div>
    </main>
  );
}

function Ways({ config }: Readonly<{ config: AuthConfig }>) {
  return (
    <Box w="100%" align="center" gap={28}>
      <GateBody config={config} />
      <OpenInApp path={wantedPath()} />
    </Box>
  );
}

function Brand() {
  return (
    <Box mb={48}>
      <Logo size={38} />
    </Box>
  );
}
