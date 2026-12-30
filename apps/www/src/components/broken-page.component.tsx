import { Button, buttonClass } from '#site/components/button.component';
import { Container } from '#site/components/container.component';
import { HeroTitle, Lead } from '#site/components/title.component';
import { liveKromie } from '#site/lib/pictures';
import { m } from '#site/paraglide/messages';

const SIDE = 704;

/** What stands in for a page that failed, in the reader's language. */
export function BrokenPage() {
  return (
    <Container className="flex flex-col items-center py-16 text-center">
      <img src={liveKromie('lost')} alt="" width={SIDE} height={SIDE} className="w-56 sm:w-72" />
      <HeroTitle>{m.broken_title()}</HeroTitle>
      <Lead className="mt-5 max-w-[36rem]">{m.broken_body()}</Lead>
      <div className="mt-9 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          className={buttonClass({ size: 'lg' })}
          onClick={() => globalThis.location.reload()}
        >
          {m.broken_reload()}
        </button>
        <Button to="/" size="lg" variant="outline">
          {m.notfound_home()}
        </Button>
      </div>
    </Container>
  );
}
