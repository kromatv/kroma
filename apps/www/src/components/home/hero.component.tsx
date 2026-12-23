import { site } from '@kromatv/site-meta';
import { Button } from '#site/components/button.component';
import { Container } from '#site/components/container.component';
import { SignScene } from '#site/components/sign/sign-scene.component';
import { m } from '#site/paraglide/messages';

/** The name of KROMA, and what it is in one line. */
export function Hero() {
  return (
    <section className="stage-top sign isolate overflow-hidden bg-bg">
      <SignScene />
      <Container>
        <h1 className="sign-title">{m.home_hero_title()}</h1>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button to="/download" size="lg">
            {m.home_hero_install()}
          </Button>
          <Button href={site.tvUrl} size="lg" variant="ghost">
            {m.home_hero_demo()}
          </Button>
        </div>
      </Container>
    </section>
  );
}
