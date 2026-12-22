import { Button, type ButtonProps } from '@kromatv/ui/kit/atoms/button';
import { useSignInUrl } from '#site/lib/use-sign-in-url.hook';

/** A visitor's way to sign in with GitHub, which brings them back to this page. */
export function SignInButton({
  label = 'Sign in with GitHub',
  size,
  variant,
}: Readonly<Pick<ButtonProps, 'size' | 'variant'> & { label?: string }>) {
  return (
    <Button
      variant={variant}
      size={size}
      icon="brand-github"
      label={label}
      href={useSignInUrl()}
      role="link"
    />
  );
}
