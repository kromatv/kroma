import { useId, useState } from 'react';
import { buttonClass } from '#site/components/button.component';
import { PlusNotice } from '#site/components/plus/plus-notice.component';
import { getLocale } from '#site/lib/i18n';
import { askForLink } from '#site/lib/plus-recovery';
import { m } from '#site/paraglide/messages';

type Request = 'idle' | 'sending' | 'sent' | 'failed';

function useLinkRequest(): [Request, (email: string) => void] {
  const [request, setRequest] = useState<Request>('idle');
  const send = (email: string) => {
    setRequest('sending');
    askForLink(email, getLocale()).then(
      () => setRequest('sent'),
      () => setRequest('failed'),
    );
  };
  return [request, send];
}

function EmailField({
  email,
  onChange,
}: Readonly<{ email: string; onChange: (email: string) => void }>) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-xs font-medium text-muted">
        {m.plus_lost_email()}
      </label>
      <input
        id={id}
        type="email"
        autoComplete="email"
        required
        dir="ltr"
        value={email}
        onChange={(event) => onChange(event.target.value)}
        className="w-full min-w-0 rounded-xl border border-border-strong bg-surface-1 px-4 py-3 text-base text-text"
      />
    </div>
  );
}

function SendButton({ isSending }: Readonly<{ isSending: boolean }>) {
  return (
    <button
      type="submit"
      disabled={isSending}
      className={buttonClass({ variant: 'primary', className: 'w-full cursor-pointer' })}
    >
      {isSending ? m.plus_lost_sending() : m.plus_lost_send()}
    </button>
  );
}

/** Asks for the address a licence was paid with, and has the link sent there. */
export function LinkRequest() {
  const [email, setEmail] = useState('');
  const [request, send] = useLinkRequest();
  if (request === 'sent') {
    return <PlusNotice title={m.plus_lost_sent_title()} lead={m.plus_lost_sent_lead()} />;
  }
  return (
    <PlusNotice title={m.plus_lost_title()} lead={m.plus_lost_lead()}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send(email.trim());
        }}
        className="plus-tile plus-ring w-full max-w-xl space-y-4 p-7 text-start sm:p-9"
      >
        <EmailField email={email} onChange={setEmail} />
        <SendButton isSending={request === 'sending'} />
        {request === 'failed' ? (
          <p role="alert" className="text-center text-sm text-accent-text">
            {m.plus_lost_failed()}
          </p>
        ) : null}
      </form>
    </PlusNotice>
  );
}
