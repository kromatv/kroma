import { Callout } from '@kromatv/ui/kit/molecules/callout';
import { SignInButton } from '#site/components/sign-in-button.component';

/** Asks a signed-out visitor to sign in with GitHub before editing, and brings them back to this page. */
export function SignInPrompt() {
  return (
    <Callout.Root tone="accent" size="sm" icon="lock">
      <Callout.Title>Sign in with GitHub to edit</Callout.Title>
      <Callout.Detail>Your edits reach the repository as a pull request.</Callout.Detail>
      <Callout.Actions>
        <SignInButton size="sm" />
      </Callout.Actions>
    </Callout.Root>
  );
}
