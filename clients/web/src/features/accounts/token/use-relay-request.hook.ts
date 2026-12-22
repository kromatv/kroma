import { useT } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** What the relay puts in the link it sends an owner back with: the request it
 * holds, and the public address it saw the server call from. */
export interface RelayLink {
  activate?: string;
  ip?: string;
}

/** What a page asks of the owner, and `send`, which gives the answer. */
export interface OwnerRequest {
  title: string;
  detail: string | null;
  submit: string;
  send: () => void;
}

function postActivation(relayUrl: string, activate: string) {
  const form = document.createElement('form');
  form.method = 'post';
  form.action = `${relayUrl}/confirm/${encodeURIComponent(activate)}`;
  document.body.appendChild(form);
  form.submit();
}

/** The relay's question, whether this server may send email through it, or null
 * when the link carries none or the server knows no relay. The yes is posted to
 * the relay, which sends the browser back to finish the verification. */
export function useRelayRequest({ activate, ip }: RelayLink): OwnerRequest | null {
  const t = useT();
  const { client } = useWebRuntime();
  const { data: config } = useQuery({
    ...client.query.accounts.config(),
    enabled: activate !== undefined,
  });
  const relayUrl = config?.mailRelayUrl;
  if (!activate || !relayUrl) {
    return null;
  }
  const { host } = window.location;
  return {
    title: t('auth.activateTitle', { name: config.serverName ?? 'KROMA' }),
    detail: ip ? t('auth.activateServer', { host, ip }) : t('auth.activateServerNoIp', { host }),
    submit: t('auth.activateSubmit'),
    send: () => postActivation(relayUrl, activate),
  };
}
