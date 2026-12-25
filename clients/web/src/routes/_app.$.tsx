import { ModuleRouteOutlet } from '@kromatv/module-sdk';
import { createFileRoute } from '@tanstack/react-router';
import { NotFound } from '#web/features/errors/error-page.component';
import { AccountModuleHost } from '#web/modules/account-module-host.component';
import { PageFrame } from '#web/shared/ui';

export const Route = createFileRoute('/_app/$')({
  component: ModulePage,
});

function ModulePage() {
  const { _splat } = Route.useParams();
  return (
    <AccountModuleHost>
      <ModuleRouteOutlet path={_splat ?? ''} notFound={<NotFound />} frame={PageFrame} />
    </AccountModuleHost>
  );
}
