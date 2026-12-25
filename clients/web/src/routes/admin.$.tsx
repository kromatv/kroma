import { ModuleRouteOutlet } from '@kromatv/module-sdk';
import { createFileRoute } from '@tanstack/react-router';
import { Fragment } from 'react';
import { NotFound } from '#web/features/errors/error-page.component';

export const Route = createFileRoute('/admin/$')({
  component: AdminModulePage,
});

function AdminModulePage() {
  const { _splat } = Route.useParams();
  return <ModuleRouteOutlet path={_splat ?? ''} notFound={<NotFound />} frame={Fragment} />;
}
