import { useT } from '@kromatv/ui';
import { ConfirmDialog } from '@kromatv/ui/kit';
import { useSyncExternalStore } from 'react';
import type { HomeConsent } from '#tv/shared/home-reach/home-consent';
import { useHomeConsent } from '#tv/shared/home-reach/use-home-reach.hook';

function Question({ consent }: Readonly<{ consent: HomeConsent }>) {
  const question = useSyncExternalStore(consent.subscribe, consent.current);
  const t = useT();
  if (!question) {
    return null;
  }
  return (
    <ConfirmDialog
      open
      width="sm"
      title={t('homeReach.title', { module: question.name })}
      description={t('homeReach.message', { module: question.name, host: question.host })}
      confirmLabel={t('homeReach.allow')}
      cancelLabel={t('homeReach.decline')}
      onClose={consent.decline}
      onConfirm={consent.allow}
    />
  );
}

/** Asks the person in front of this television whether a module may reach a
 * device of the home, when one is waiting. Mounted inside the focus scope that
 * holds the remote, so the panel takes it. */
export function HomeConsentPrompt() {
  const consent = useHomeConsent();
  return consent ? <Question consent={consent} /> : null;
}
