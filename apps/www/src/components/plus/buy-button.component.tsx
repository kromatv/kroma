import { useState } from 'react';
import { buttonClass } from '#site/components/button.component';
import { orderPage } from '#site/lib/plus-orders';
import { m } from '#site/paraglide/messages';

type Purchase = 'idle' | 'opening' | 'failed';

function usePurchase(plan: string): [Purchase, () => void] {
  const [state, setState] = useState<Purchase>('idle');
  const buy = () => {
    setState('opening');
    orderPage(plan).then(
      (url) => globalThis.location.assign(url),
      () => setState('failed'),
    );
  };
  return [state, buy];
}

export interface BuyButtonProps {
  plan: string;
  /** The element that names the plan. */
  describedBy: string;
  isFeatured: boolean;
}

/** Opens the page where a year of a plan is paid. */
export function BuyButton({ plan, describedBy, isFeatured }: Readonly<BuyButtonProps>) {
  const [state, buy] = usePurchase(plan);
  return (
    <div className="mt-7">
      <button
        type="button"
        onClick={buy}
        disabled={state === 'opening'}
        aria-describedby={describedBy}
        className={buttonClass({
          variant: isFeatured ? 'primary' : 'outline',
          className: 'w-full cursor-pointer',
        })}
      >
        {state === 'opening' ? m.plus_buy_opening() : m.plus_buy()}
      </button>
      {state === 'failed' ? (
        <p role="alert" className="mt-3 text-center text-sm text-accent-text">
          {m.plus_buy_failed()}
        </p>
      ) : null}
    </div>
  );
}
