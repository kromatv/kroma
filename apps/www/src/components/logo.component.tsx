import { L } from '#site/components/localized-link';
import { Lockup } from '#site/components/lockup.component';
import { m } from '#site/paraglide/messages';

/** The name of the product, and the way home. */
export function Logo() {
  return (
    <L to="/" aria-label={m.header_home()} className="site-logo inline-flex">
      <Lockup className="h-[1.15rem]" />
    </L>
  );
}
