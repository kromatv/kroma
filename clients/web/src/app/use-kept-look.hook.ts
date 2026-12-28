import { useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { keepLook } from '#web/shared/lib/look/keep-look';

const SETTLED_MS = 1500;

function keepOnceSettled(): () => void {
  const timer = setTimeout(() => {
    keepLook().catch(() => undefined);
  }, SETTLED_MS);
  return () => clearTimeout(timer);
}

/** Keeps what each page looks like once it has settled, for the next visit to
 * open on. */
export function useKeptLook(): void {
  const router = useRouter();
  useEffect(() => {
    let leave = keepOnceSettled();
    const stop = router.subscribe('onResolved', () => {
      leave();
      leave = keepOnceSettled();
    });
    return () => {
      stop();
      leave();
    };
  }, [router]);
}
