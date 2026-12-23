import { Button } from '#site/components/button.component';
import { LitTop } from '#site/components/cinema/lit-top.component';
import { m } from '#site/paraglide/messages';

/** What an address that leads nowhere shows, in the reader's language. */
export function NotFound() {
  return (
    <LitTop title={m.notfound_code()} lead={m.notfound_body()} kromie="lost">
      <Button to="/" size="lg" className="mt-9">
        {m.notfound_home()}
      </Button>
    </LitTop>
  );
}
