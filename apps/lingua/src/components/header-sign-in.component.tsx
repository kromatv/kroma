import { Button } from '@kromatv/ui/kit/atoms/button';
import { IconButton } from '@kromatv/ui/kit/atoms/icon-button';
import { RouteLink } from '#site/components/route-link.component';
import { SignInButton } from '#site/components/sign-in-button.component';
import { useSignInUrl } from '#site/lib/use-sign-in-url.hook';
import { useSite } from '#site/lib/use-site.hook';

function SignInIcon() {
  return (
    <IconButton
      variant="glass"
      diameter={44}
      glyph={20}
      icon="brand-github"
      label="Sign in with GitHub"
      href={useSignInUrl()}
      role="link"
    />
  );
}

function SetUpSignIn() {
  return (
    <Button variant="ghost" size="sm" icon="settings" label="Set up sign-in" asChild>
      <RouteLink to="/setup" />
    </Button>
  );
}

/** A visitor's way to sign in, from the header; on a Lingua nobody can sign in to, the way to set that up, left out unless `wide`. */
export function HeaderSignIn({ wide }: Readonly<{ wide: boolean }>) {
  if (useSite()?.signIn === false) {
    return wide ? <SetUpSignIn /> : null;
  }
  return wide ? <SignInButton variant="glass" size="sm" /> : <SignInIcon />;
}
