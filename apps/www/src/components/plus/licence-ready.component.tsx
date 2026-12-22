import { CopyButton } from '#site/components/download/copy-button.component';
import { ServerAddressForm } from '#site/components/download/server-address-form.component';
import { activationPage } from '#site/lib/plus-orders';
import { m } from '#site/paraglide/messages';

export interface LicenceReadyProps {
  licenceKey: string;
  /** What to know about the key before leaving the page. */
  hint: string;
}

/** A licence that waits for a server: one press takes it there, and its key is there to type in
 *  by hand. */
export function LicenceReady({ licenceKey, hint }: Readonly<LicenceReadyProps>) {
  return (
    <div className="plus-tile plus-ring w-full max-w-xl p-7 text-start sm:p-9">
      <ServerAddressForm
        action={m.plus_order_turn_on()}
        pageOf={(address) => activationPage(address, licenceKey)}
      />
      <div className="mt-8 border-t border-white/10 pt-7">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-muted">{m.plus_order_key()}</p>
          <CopyButton value={licenceKey} />
        </div>
        <p
          dir="ltr"
          className="mt-2 whitespace-nowrap font-mono text-[clamp(0.75rem,3.4vw,1.125rem)] font-semibold text-text"
        >
          {licenceKey}
        </p>
        <p className="mt-4 text-pretty text-sm leading-relaxed text-dim">{hint}</p>
      </div>
    </div>
  );
}
