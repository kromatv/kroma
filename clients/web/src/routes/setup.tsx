import { AdminPlatformContext, ImportSession, ImportStep } from '@kromatv/admin';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useWebAdminPlatform } from '#web/features/admin/use-web-admin-platform.hook';
import { Setup } from '#web/features/setup/setup.component';
import { AccountModuleHost } from '#web/modules/account-module-host.component';
import {
  laterStep,
  readSetupStart,
  readSetupStep,
  type SetupStart,
  type SetupStep,
} from '#web/features/setup/setup-steps';

interface SetupSearch {
  step: SetupStep;
  start: SetupStart;
  reached: SetupStep;
}

export const Route = createFileRoute('/setup')({
  validateSearch: (search: Record<string, unknown>): SetupSearch => {
    const step = readSetupStep(search.step);
    return {
      step,
      start: readSetupStart(search.start),
      reached: laterStep(readSetupStep(search.reached), step),
    };
  },
  component: SetupPage,
});

function SetupPage() {
  const { step, start, reached } = Route.useSearch();
  const navigate = useNavigate();
  const platform = useWebAdminPlatform();
  return (
    <AccountModuleHost>
      <AdminPlatformContext value={platform}>
        <ImportSession>
          <Setup
            step={step}
            start={start}
            reached={reached}
            onStep={(next) =>
              void navigate({
                to: '/setup',
                search: { step: next, start, reached: laterStep(reached, next) },
              })
            }
            onStart={(next) =>
              void navigate({ to: '/setup', search: { step, start: next, reached }, replace: true })
            }
            onLeave={() => void navigate({ to: '/' })}
            importStep={ImportStep}
          />
        </ImportSession>
      </AdminPlatformContext>
    </AccountModuleHost>
  );
}
