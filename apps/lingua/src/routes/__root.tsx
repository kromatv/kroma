import { SiteDocument, siteHead } from '@kromatv/site-kit/site-document';
import appCss from '@kromatv/ui/css?url';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { ConfirmHost } from '@kromatv/ui/kit/organisms/dialog';
import { Toaster } from '@kromatv/ui/kit/organisms/toast';
import {
  createRootRoute,
  type ErrorComponentProps,
  Outlet,
  useRouter,
} from '@tanstack/react-router';
import { CommandMenuProvider } from '#site/components/command-menu.component';
import { EmptyNotice } from '#site/components/empty-notice.component';
import { LinguaPage } from '#site/components/lingua-page.component';
import { RouteLink } from '#site/components/route-link.component';
import { getSite } from '#site/lib/loaders';

function GoHome({ variant }: Readonly<{ variant?: 'primary' | 'ghost' }>) {
  return (
    <Button variant={variant} icon="home" label="Go to projects" asChild>
      <RouteLink to="/" />
    </Button>
  );
}

function NotFound() {
  return (
    <LinguaPage>
      <EmptyNotice
        icon="error-404"
        title="Page not found"
        hint="Lingua has no page at this address."
      >
        <GoHome />
      </EmptyNotice>
    </LinguaPage>
  );
}

function Failed({ reset }: Readonly<ErrorComponentProps>) {
  const router = useRouter();
  const retry = async () => {
    reset();
    await router.invalidate();
  };
  return (
    <LinguaPage>
      <EmptyNotice
        icon="alert-triangle"
        title="This page could not load"
        hint="Something went wrong on the way. Try again in a moment."
      >
        <Button icon="refresh" label="Try again" onPress={() => void retry()} />
        <GoHome variant="ghost" />
      </EmptyNotice>
    </LinguaPage>
  );
}

function Shell() {
  return (
    <ConfirmHost>
      <CommandMenuProvider>
        <Outlet />
        <Toaster position="bottom-end" />
      </CommandMenuProvider>
    </ConfirmHost>
  );
}

export const Route = createRootRoute({
  head: () =>
    siteHead({
      appCss,
      card: 'lingua',
      title: 'Lingua',
      description:
        'Translate a project in the browser: sign in with GitHub, fix or add a language, and your edits reach the repository as a pull request.',
    }),
  loader: () => getSite(),
  staleTime: Number.POSITIVE_INFINITY,
  shellComponent: SiteDocument,
  component: Shell,
  notFoundComponent: NotFound,
  errorComponent: Failed,
});
