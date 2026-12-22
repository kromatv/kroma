import { createFileRoute } from '@tanstack/react-router';
import { SetupPage } from '#web/app/setup-page.component';
import { readSetupSearch } from '#web/features/setup/setup-search';

export const Route = createFileRoute('/setup')({
  validateSearch: readSetupSearch,
  component: SetupRoute,
});

function SetupRoute() {
  return <SetupPage {...Route.useSearch()} />;
}
