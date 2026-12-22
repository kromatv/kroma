import { useLocation } from '@tanstack/react-router';
import { signInUrl } from '#site/lib/api-client';

/** Where to sign in with GitHub and come back to this page. */
export function useSignInUrl(): string {
  return signInUrl(useLocation({ select: (location) => location.href }));
}
