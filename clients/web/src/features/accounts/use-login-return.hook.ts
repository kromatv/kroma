import { kidsProfileAsked } from '@kromatv/core';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { isAuthed } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';

type Session = Pick<ReturnType<typeof useAuth>, 'user' | 'ready' | 'switchProfile'>;

function useDroppedSession({ user, ready, switchProfile }: Session): boolean {
  const [dropped, setDropped] = useState(false);
  if (ready && !dropped && !user) {
    setDropped(true);
  }

  const asked = useRef(false);
  useEffect(() => {
    if (!asked.current) {
      asked.current = true;
      if (isAuthed()) {
        switchProfile();
      }
    }
  }, [switchProfile]);

  return dropped;
}

/** Opens a visit to the sign-in page as "change profile" does: the session is
 *  dropped so the profiles show, and whoever signs in next goes on to
 *  `redirect`, home, or the members page when they asked for a Kids profile. */
export function useLoginReturn(redirect: string | undefined): void {
  const session = useAuth();
  const { user, ready } = session;
  const navigate = useNavigate();
  const dropped = useDroppedSession(session);

  useEffect(() => {
    if (!dropped || !ready || !user) {
      return;
    }
    const href = kidsProfileAsked(user.id) ? '/admin/users' : (redirect ?? '/');
    void navigate({ href, replace: true });
  }, [dropped, ready, user, redirect, navigate]);
}
