import { Button } from '#site/components/button.component';
import { LitTop } from '#site/components/cinema/lit-top.component';
import { TopKromie } from '#site/components/kromies/top-kromie.component';
import { COLOR_OF } from '#site/lib/kromie-parts';
import { m } from '#site/paraglide/messages';

/** What an address that leads nowhere shows, in the reader's language. */
export function NotFound() {
  return (
    <LitTop
      title={m.notfound_code()}
      lead={m.notfound_body()}
      color={COLOR_OF.lost}
      kromie={<TopKromie plays="lost" />}
    >
      <Button to="/" size="lg" className="mt-9">
        {m.notfound_home()}
      </Button>
    </LitTop>
  );
}
