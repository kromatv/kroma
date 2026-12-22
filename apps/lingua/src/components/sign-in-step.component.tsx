import { Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { CopyValue } from '#site/components/copy-value.component';
import { OutsideLink } from '#site/components/outside-link.component';
import { SetupStep } from '#site/components/setup-step.component';
import { NEW_OAUTH_APP_URL, oauthAppOf } from '#site/lib/oauth-app';

function OAuthValues({ origin }: Readonly<{ origin: string }>) {
  const app = oauthAppOf(origin);
  return (
    <Column gap={12}>
      <Text>Create it by hand, under your account or an organisation, with these values:</Text>
      <CopyValue label="Application name" value={app.name} />
      <CopyValue label="Homepage URL" value={app.homepage} />
      <CopyValue label="Authorization callback URL" value={app.callback} />
      <Row>
        <Button variant="outline" icon="brand-github" label="New OAuth App" asChild>
          <OutsideLink to={NEW_OAUTH_APP_URL} />
        </Button>
      </Row>
      <Text color="textMuted">
        Generate a client secret, then store the client id and the secret as this Worker’s secrets{' '}
        <Text font="mono">GITHUB_OAUTH_CLIENT_ID</Text> and{' '}
        <Text font="mono">GITHUB_OAUTH_CLIENT_SECRET</Text>.
      </Text>
    </Column>
  );
}

/** The sign-in step of the status page: what to create on GitHub for a Lingua at `origin`, until people can sign in. */
export function SignInStep({ origin, signIn }: Readonly<{ origin: string; signIn: boolean }>) {
  return (
    <SetupStep
      title="Sign-in"
      purpose="A GitHub OAuth App signs contributors in, and each send opens their pull request from their own fork, under their name. Its client id and secret also authenticate every read of a repository."
      state={signIn ? 'done' : 'todo'}
    >
      {signIn ? null : <OAuthValues origin={origin} />}
    </SetupStep>
  );
}
