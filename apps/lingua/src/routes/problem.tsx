import { Button } from '@kromatv/ui/kit/atoms/button';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { EmptyNotice } from '#site/components/empty-notice.component';
import { LinguaPage } from '#site/components/lingua-page.component';
import { RouteLink } from '#site/components/route-link.component';
import { signInUrl } from '#site/lib/api-client';
import { titled } from '#site/lib/page-title';
import { Problem } from '#site/lib/problem';
import { problemNotice, type Way } from '#site/lib/problem-notice';

const ROUTED = {
  setup: { to: '/setup', icon: 'settings', label: 'Open setup' },
  home: { to: '/', icon: 'home', label: 'Go home' },
} as const;

export const Route = createFileRoute('/problem')({
  validateSearch: z.object({ reason: Problem.optional().catch(undefined) }),
  head: () => titled('Sign-in'),
  component: ProblemPage,
});

function WayForward({ way, variant }: Readonly<{ way: Way; variant: 'primary' | 'ghost' }>) {
  if (way === 'sign-in') {
    return (
      <Button
        variant={variant}
        icon="brand-github"
        label="Sign in again"
        href={signInUrl('/')}
        role="link"
      />
    );
  }
  const { to, icon, label } = ROUTED[way];
  return (
    <Button variant={variant} icon={icon} label={label} asChild>
      <RouteLink to={to} />
    </Button>
  );
}

function ProblemPage() {
  const { reason } = Route.useSearch();
  const { icon, title, hint, ways } = problemNotice(reason);
  return (
    <LinguaPage>
      <EmptyNotice icon={icon} title={title} hint={hint}>
        {ways.map((way, at) => (
          <WayForward key={way} way={way} variant={at === 0 ? 'primary' : 'ghost'} />
        ))}
      </EmptyNotice>
    </LinguaPage>
  );
}
