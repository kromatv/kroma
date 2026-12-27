import type { KromaClient } from '@kromatv/client';
import { apiErrorText } from '@kromatv/client';
import { whenAnswered } from '@kromatv/core/react';
import { useEffect, useEffectEvent, useState } from 'react';
import { hostOf, useClientCache } from '#mobile/components/sign-in-hooks';
import { useT } from '#mobile/lib/i18n';
import { type Invitation, readInvitation } from '#mobile/lib/invitation';
import { findServer } from '#mobile/lib/session/find-server';

/** An invitation its server still honours, with the name and the address the
 *  account waits under when an admin prepared it. */
export interface OpenInvitation extends Invitation {
  serverName: string;
  username?: string;
  email?: string;
}

/** The link an invited person pastes, and the invitation it opens. */
export interface InvitationLink {
  link: string;
  opened: OpenInvitation | null;
  busy: boolean;
  error: string | null;
  edit: (link: string) => void;
  open: () => void;
}

type Outcome = { opened: OpenInvitation | null } | { reason: unknown };

async function openInvitation(
  invitation: Invitation,
  clientFor: (url: string) => KromaClient,
): Promise<OpenInvitation | null> {
  const { url, name } = await findServer(invitation.serverUrl, clientFor);
  const { accounts } = clientFor(url);
  const { valid, username, email } = await accounts.checkInvite(invitation.token);
  return valid ? { ...invitation, serverName: name ?? hostOf(url), username, email } : null;
}

function useOutcome(asked: Invitation | null): Outcome | null {
  const clientFor = useClientCache();
  const [answer, setAnswer] = useState<{ asked: Invitation; outcome: Outcome } | null>(null);
  const ask = useEffectEvent((invitation: Invitation) => openInvitation(invitation, clientFor));
  useEffect(() => {
    if (!asked) {
      return undefined;
    }
    const settle = (outcome: Outcome) => setAnswer({ asked, outcome });
    return whenAnswered(
      ask(asked),
      (opened) => settle({ opened }),
      (reason: unknown) => settle({ reason }),
    );
  }, [asked]);
  return answer?.asked === asked ? answer.outcome : null;
}

function useRefusal(outcome: Outcome | null): string | null {
  const t = useT();
  if (outcome === null) {
    return null;
  }
  if ('reason' in outcome) {
    return apiErrorText(outcome.reason, t('connect.serverNotFound'));
  }
  return outcome.opened ? null : t('auth.inviteInvalidDesc');
}

/** The link the screen opens on, `''` for none, and whether the person agreed
 *  to go to its server. */
export interface ArrivingInvitation {
  link: string;
  agreed: boolean;
}

/** Starts from the link that opened the screen, and follows it at once when the
 *  person agreed to its server. */
export function useInvitation(arriving: ArrivingInvitation): InvitationLink {
  const t = useT();
  const [link, setLink] = useState(arriving.link);
  const [asked, setAsked] = useState(() =>
    arriving.agreed ? readInvitation(arriving.link) : null,
  );
  const [wrong, setWrong] = useState(false);
  const outcome = useOutcome(asked);
  const refusal = useRefusal(outcome);

  const open = () => {
    const invitation = readInvitation(link);
    setAsked(invitation);
    setWrong(!invitation);
  };
  const edit = (next: string) => {
    setLink(next);
    setAsked(null);
    setWrong(false);
  };

  return {
    link,
    edit,
    open,
    opened: outcome && 'opened' in outcome ? outcome.opened : null,
    busy: asked !== null && outcome === null,
    error: wrong ? t('auth.inviteLinkWrong') : refusal,
  };
}
