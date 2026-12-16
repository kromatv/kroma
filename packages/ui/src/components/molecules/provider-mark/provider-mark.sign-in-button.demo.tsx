import { Button } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import { ProviderMark } from './provider-mark.component';
import { LOGO } from './provider-mark.fixtures';

/**
 * A provider's "Continue with" button: the mark leads the label inside the
 * screen's own button, so the provider's colours never decide the button's.
 *
 * @name Sign-in button
 */
export default function SignInButton() {
  return (
    <Button block size="md" variant="glass">
      <ProviderMark icon="building" src={LOGO} size={24} />
      <Text variant="label">Continue with Home</Text>
    </Button>
  );
}
