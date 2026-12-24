import { useState } from 'react';
import { type RemoteAccessView, useSave } from './api.gen';

interface DirectSwitch {
  enabled: boolean;
  onEnabledChange: (isOn: boolean) => Promise<void>;
}

/** The switch that asks the router for a way in: saved at once, and set by what
 *  the server answers, since a licence turns it on too. */
export function useDirectSwitch({ enabled, url, direct }: RemoteAccessView): DirectSwitch {
  const save = useSave();
  const [asked, setAsked] = useState<boolean>();
  const onEnabledChange: DirectSwitch['onEnabledChange'] = async (isOn) => {
    setAsked(isOn);
    await save.run({ enabled, url, direct: isOn });
    setAsked(undefined);
  };
  return { enabled: asked ?? direct, onEnabledChange };
}
