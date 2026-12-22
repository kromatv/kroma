import { AdminPlatformContext, ImportSession, ImportStep } from '@kromatv/admin';
import { useNavigate } from '@tanstack/react-router';
import { useWebAdminPlatform } from '#web/features/admin/use-web-admin-platform.hook';
import type { SetupSearch } from '#web/features/setup/setup-search';
import { laterStep } from '#web/features/setup/setup-steps';
import { Setup } from '#web/features/setup/setup.component';
import { AccountModuleHost } from '#web/modules/account-module-host.component';

/** The guided setup, with what its import step borrows from the console. Where
 * it stands is in the address, so Back goes to the step before. */
export function SetupPage(search: Readonly<SetupSearch>) {
  const navigate = useNavigate();
  const platform = useWebAdminPlatform();
  const at = (moved: Partial<SetupSearch>) =>
    ({ to: '/setup', search: { ...search, ...moved } }) as const;
  return (
    <AccountModuleHost>
      <AdminPlatformContext value={platform}>
        <ImportSession>
          <Setup
            {...search}
            onStep={(step) => void navigate(at({ step, reached: laterStep(search.reached, step) }))}
            onStart={(start) => void navigate({ ...at({ start }), replace: true })}
            onLeave={() => void navigate({ to: '/' })}
            importStep={ImportStep}
          />
        </ImportSession>
      </AdminPlatformContext>
    </AccountModuleHost>
  );
}
