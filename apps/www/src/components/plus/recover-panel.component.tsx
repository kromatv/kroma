import { useState, useSyncExternalStore } from 'react';
import { buttonClass } from '#site/components/button.component';
import { LicenceReady } from '#site/components/plus/licence-ready.component';
import { LinkRequest } from '#site/components/plus/link-request.component';
import { PlusNotice } from '#site/components/plus/plus-notice.component';
import { linkToken, makeKey } from '#site/lib/plus-recovery';
import { m } from '#site/paraglide/messages';

type Making = { state: 'idle' | 'making' | 'failed' } | { state: 'made'; key: string };

function onHash(changed: () => void) {
  addEventListener('hashchange', changed);
  return () => removeEventListener('hashchange', changed);
}

const noToken = () => null;

const askAgain = () => {
  globalThis.location.hash = '';
};

function useNewKey(token: string): [Making, () => void] {
  const [making, setMaking] = useState<Making>({ state: 'idle' });
  const make = () => {
    setMaking({ state: 'making' });
    makeKey(token).then(
      (key) => setMaking({ state: 'made', key }),
      () => setMaking({ state: 'failed' }),
    );
  };
  return [making, make];
}

const PRIMARY = buttonClass({ variant: 'primary', className: 'cursor-pointer' });

function KeyMaker({ isBusy, onMake }: Readonly<{ isBusy: boolean; onMake: () => void }>) {
  return (
    <PlusNotice title={m.plus_lost_make_title()} lead={m.plus_lost_make_lead()}>
      <button type="button" onClick={onMake} disabled={isBusy} className={PRIMARY}>
        {isBusy ? m.plus_lost_making() : m.plus_lost_make()}
      </button>
    </PlusNotice>
  );
}

function SpentLink() {
  return (
    <PlusNotice title={m.plus_lost_make_title()} lead={m.plus_lost_spent()}>
      <button type="button" onClick={askAgain} className={PRIMARY}>
        {m.plus_lost_again()}
      </button>
    </PlusNotice>
  );
}

function NewKey({ token }: Readonly<{ token: string }>) {
  const [making, make] = useNewKey(token);
  if (making.state === 'failed') {
    return <SpentLink />;
  }
  if (making.state !== 'made') {
    return <KeyMaker isBusy={making.state === 'making'} onMake={make} />;
  }
  return (
    <PlusNotice title={m.plus_lost_made_title()} lead={m.plus_order_ready_lead()}>
      <LicenceReady licenceKey={making.key} hint={m.plus_lost_made_hint()} />
    </PlusNotice>
  );
}

/** Where a buyer who lost their licence key asks for a link by email, and where that link makes
 *  a new key. A press makes it and never the visit: mail services open links to look at them. */
export function RecoverPanel() {
  const token = useSyncExternalStore(onHash, linkToken, noToken);
  return token ? <NewKey key={token} token={token} /> : <LinkRequest />;
}
